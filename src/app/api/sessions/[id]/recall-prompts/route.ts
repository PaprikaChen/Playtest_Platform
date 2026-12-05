import { json, route, testerToken, readJson } from "@/lib/http";
import { isProcessing, processSession } from "@/lib/processing";
import { configuredRecallProvider } from "@/lib/ai/recall";
import { configuredTranscriber } from "@/lib/ai/transcribe";
import { estimateReminders, PLACEHOLDER_RECALL_MS } from "@/lib/estimate";
import { getQuestionnaire, listAnswers, listOtherMoments, listPrompts, listUtterances, measuredSpeeds, requireTesterSession, revealSummary, setPromptState } from "@/lib/repo";
import { joinQuotes } from "@/lib/format";
import { REPLAY_AFTER_MS, REPLAY_BEFORE_MS, type Utterance } from "@/lib/types";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const s = requireTesterSession(id, testerToken(req));
  // Recovery: processing runs in-process, so a server restart can orphan it. Resume on read.
  if (s.status !== "recording" && !["done", "failed"].includes(s.prompts_status) && !isProcessing(id)) void processSession(id);
  const utterances = new Map(listUtterances(id).map((u) => [u.id, u]));
  // The quote always comes from the stored utterance, never from model output.
  const prompts = listPrompts(id).map((p) => {
    const u = utterances.get(p.utterance_id)!;
    return { ...p, also: JSON.parse(p.also_json) as string[], quote: u.text, source: u.source, start_ms: u.start_ms };
  });
  // Once matching has finished (or failed), comments no card picked up are offered at the end, so nothing is lost:
  // the ones worth it first (issue #48), the rest behind "Show all comments".
  const settled = ["done", "failed"].includes(s.prompts_status);
  const others = settled ? listOtherMoments(id) : { kept: [], hidden: [], byModel: false };
  // Stage and estimated time left while reminders are pending (issue #45), from this server's measured speed.
  let estimate = null;
  if (s.status !== "recording" && !settled) {
    const speed = measuredSpeeds();
    estimate = estimateReminders({
      transcript: s.transcript_status, prompts: s.prompts_status,
      transcribes: Boolean(s.recording_bytes) && configuredTranscriber() !== "none",
      durationMs: s.duration_ms ?? 0, transcriptStartedAt: s.transcript_started_at, promptsStartedAt: s.prompts_started_at, now: Date.now(),
      transcribeRatio: speed.transcribeRatio,
      recallMs: ["mock", "fixture"].includes(configuredRecallProvider()) ? PLACEHOLDER_RECALL_MS : speed.recallMs,
    });
  }
  return json({
    status: { session: s.status, transcript: s.transcript_status, prompts: s.prompts_status, provider: s.ai_provider, error: s.processing_error, estimate },
    questionnaire: getQuestionnaire(s.questionnaire_id),
    prompts,
    otherMoments: others.kept.map(toMoment),
    hiddenMoments: others.hidden.map((u) => toMoment([u])),
    // Whether a model chose the list (otherwise only the length rule ran), so the survey words its empty state truthfully.
    othersByModel: others.byModel,
    hasRecording: Boolean(s.recording_bytes),
    // Saved drafts, so a reload restores the tester's answers.
    answers: listAnswers(id).map((a) => ({ questionId: a.question_id, text: a.text, rating: a.rating, promptIds: JSON.parse(a.prompt_ids_json) })),
  });
});

export const PATCH = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  requireTesterSession(id, testerToken(req));
  const body = await readJson(req);
  // { reveal: true }: the tester opened the AI wording; it does not change the card's state.
  if (body.reveal === true) revealSummary(id, String(body.promptId));
  else setPromptState(id, String(body.promptId), String(body.state), body.insertedAs == null ? null : String(body.insertedAs));
  return json({ ok: true });
});

/**
 * One row of "Other things you mentioned": a single comment, or a sentence the transcriber split, joined in spoken
 * order from the stored texts (never model output). Replay covers the whole group.
 */
function toMoment(group: Utterance[]) {
  const first = group[0], last = group[group.length - 1];
  const quote = joinQuotes(group.map((u) => u.text));
  return {
    id: first.id, ids: group.map((u) => u.id), quote, source: group.every((u) => u.source === "typed") ? "typed" : "voice",
    start_ms: first.start_ms, replay_start_ms: Math.max(0, first.start_ms - REPLAY_BEFORE_MS), replay_end_ms: last.end_ms + REPLAY_AFTER_MS,
  };
}
