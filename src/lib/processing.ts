import fs from "node:fs";
import path from "node:path";
import { all, run, tx } from "./db";
import { chunkPath, recordingPath, sessionDir } from "./paths";
import { addUtterances, getQuestionnaire, getSession, listUtterances, newId, updateSession } from "./repo";
import { transcribeRecording } from "./ai/transcribe";
import { generateRecall } from "./ai/recall";
import { makeSeekable, remuxSeekable } from "./webm";
import { REPLAY_AFTER_MS, REPLAY_BEFORE_MS, STALE_RECORDING_MS, type SessionRow } from "./types";

/** Concatenate uploaded chunks in sequence order into one recording file. */
export async function assembleRecording(sessionId: string, expectedChunks: number, durationMs = 0): Promise<{ bytes: number; missing: number[] }> {
  const seqs = all<{ seq: number }>("SELECT seq FROM chunks WHERE session_id=? ORDER BY seq", sessionId).map((r) => r.seq);
  const have = new Set(seqs);
  const missing: number[] = [];
  for (let i = 0; i < expectedChunks; i++) if (!have.has(i)) missing.push(i);
  if (seqs.length === 0) return { bytes: 0, missing };

  const out = recordingPath(sessionId);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const parts = seqs.map((s) => fs.readFileSync(chunkPath(sessionId, s)));
  let buf: Buffer = Buffer.concat(parts);
  try {
    buf = await remuxSeekable(buf, sessionDir(sessionId));
  } catch (e) {
    console.warn(`[processing] ffmpeg remux failed for ${sessionId}, falling back to header rewrite:`, e);
    try {
      buf = makeSeekable(buf, durationMs);
    } catch (e2) {
      console.warn(`[processing] could not add webm cues for ${sessionId}:`, e2);
    }
  }
  fs.writeFileSync(out, buf);
  fs.rmSync(path.join(sessionDir(sessionId), "chunks"), { recursive: true, force: true });
  return { bytes: buf.byteLength, missing };
}

// On globalThis so a dev hot reload doesn't forget a run that is still going (see the restart check in processSession).
const globalForProcessing = globalThis as unknown as { __playtestInflight?: Set<string> };
const inflight = (globalForProcessing.__playtestInflight ??= new Set<string>());

/** After processing: keep "submitted" / "abandoned", otherwise the tester can now answer ("ready"). */
function settledStatus(sessionId: string): SessionRow["status"] {
  const st = getSession(sessionId)?.status;
  return st === "submitted" || st === "abandoned" ? st : "ready";
}

/**
 * Close sessions whose tester left mid-play (tab closed, crash): no upload or
 * comment for STALE_RECORDING_MS. Whatever was recorded is assembled and
 * processed so the developer still gets it. Called lazily on reads.
 */
export async function finalizeStaleSessions(now = Date.now()) {
  const cutoff = now - STALE_RECORDING_MS;
  const stale = all<{ id: string }>(
    `SELECT s.id FROM sessions s WHERE s.status='recording'
       AND MAX(s.consent_at, COALESCE(s.last_activity_at, 0), COALESCE((SELECT MAX(c.created_at) FROM chunks c WHERE c.session_id=s.id), 0)) < ?`,
    cutoff,
  );
  for (const { id } of stale) {
    const seqs = all<{ seq: number }>("SELECT seq FROM chunks WHERE session_id=? ORDER BY seq", id);
    const { bytes } = await assembleRecording(id, seqs.length ? seqs[seqs.length - 1].seq + 1 : 0);
    updateSession(id, {
      status: "abandoned",
      ended_at: now,
      recording_bytes: bytes || null,
      recording_mime: bytes ? "video/webm" : null,
      processing_error: "Tester left before finishing; the session was closed automatically.",
    });
    void processSession(id);
  }
  return stale.length;
}
export const isProcessing = (sessionId: string) => inflight.has(sessionId);

/**
 * Async pipeline after a session ends: transcript -> recall prompts.
 * Failures are recorded on the session; the questionnaire never blocks on this.
 */
export async function processSession(sessionId: string) {
  if (inflight.has(sessionId)) return;
  inflight.add(sessionId);
  try {
    const s = getSession(sessionId);
    if (!s) return;
    const q = getQuestionnaire(s.questionnaire_id)!;

    // "running" but not in flight in this process: the server died during transcription. On the first cloud test that
    // was the memory limit, and resuming on every poll crashed it again and again. Give up on the transcript (typed
    // comments still get matched) instead of retrying.
    if (s.transcript_status === "running") {
      updateSession(sessionId, {
        transcript_status: "failed",
        processing_error: "Transcription stopped because the server restarted (possibly out of memory); it was not retried.",
      });
    }
    // Resumable: a stage that already finished is not repeated (avoids duplicate transcript rows).
    else if (!["done", "skipped", "failed"].includes(s.transcript_status)) {
      const t0 = Date.now();
      updateSession(sessionId, { transcript_status: "running", transcript_started_at: t0 });
      try {
        const file = fs.existsSync(recordingPath(sessionId)) ? recordingPath(sessionId) : null;
        const t = await transcribeRecording(file, s.language);
        tx(() => {
          // Replace, don't append: a retried run must not duplicate transcript rows.
          run("DELETE FROM utterances WHERE session_id=? AND source='voice'", sessionId);
          if (t.segments.length) {
            // A full transcript supersedes the rough live captions.
            run("DELETE FROM utterances WHERE session_id=? AND source='voice-live'", sessionId);
          }
        });
        if (t.segments.length) addUtterances(sessionId, t.segments.map((seg) => ({ source: "voice" as const, ...seg })));
        // Only a real transcription is a speed sample; a skipped one (no recording) took no time.
        // Loading the model (after a deploy or restart) is a one-off, not transcription speed: leave it out of the sample.
        updateSession(sessionId, { transcript_status: t.placeholder ? "skipped" : "done", transcript_ms: t.placeholder ? null : Math.max(0, Date.now() - t0 - (t.setupMs ?? 0)) });
      } catch (e) {
        updateSession(sessionId, { transcript_status: "failed", processing_error: String((e as Error).message ?? e) });
      }
    }

    const p0 = Date.now();
    updateSession(sessionId, { prompts_status: "running", prompts_started_at: p0 });
    try {
      const utterances = listUtterances(sessionId);
      const result = await generateRecall(q.questions, utterances, s.language);
      const byId = new Map(utterances.map((u) => [u.id, u]));
      tx(() => {
        run("DELETE FROM recall_prompts WHERE session_id=?", sessionId);
        for (const m of result.matches) {
          const u = byId.get(m.utterance_id)!;
          run(
            "INSERT INTO recall_prompts (id,session_id,question_id,utterance_id,hint,summary,also_json,replay_start_ms,replay_end_ms) VALUES (?,?,?,?,?,?,?,?,?)",
            newId("rcp"), sessionId, m.question_id, m.utterance_id, m.hint, m.summary, JSON.stringify(m.also),
            Math.max(0, u.start_ms - REPLAY_BEFORE_MS), u.end_ms + REPLAY_AFTER_MS,
          );
        }
      });
      updateSession(sessionId, {
        prompts_status: "done",
        prompts_ms: Date.now() - p0,
        other_groups_json: result.others ? JSON.stringify(result.others) : null,
        ai_provider: result.placeholder ? `${result.provider} (placeholder)` : `${result.provider}:${result.model}`,
        prompts_ready_at: Date.now(),
        status: settledStatus(sessionId),
      });
    } catch (e) {
      updateSession(sessionId, { prompts_status: "failed", processing_error: String((e as Error).message ?? e), status: settledStatus(sessionId) });
    }
  } finally {
    inflight.delete(sessionId);
  }
}
