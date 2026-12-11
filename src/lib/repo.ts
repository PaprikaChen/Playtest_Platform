import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { groupFeedback } from "./ai/insights";
import { all, get, run, tx } from "./db";
import { buildDir, safeJoin, sessionDir } from "./paths";
import type { FramePin, InsightDecision, InsightQuote, InsightsView, InsightTopic, Question, RecallPrompt, SessionRow, Utterance } from "./types";
import { REPLAY_AFTER_MS, REPLAY_BEFORE_MS, RETENTION_MS } from "./types";
import { DEFAULT_RECALL_MS, DEFAULT_TRANSCRIBE_RATIO, MAX_TRANSCRIBE_RATIO, median } from "./estimate";
import { readEntryCapped, validateBuildZip, ZIP_LIMITS, ZipLimitError } from "./zip";

export const newId = (prefix: string) => `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
const now = () => Date.now();

// ---------- projects ----------
export interface Project { id: string; name: string; description: string; created_at: number }

export function createProject(name: string, description = ""): Project {
  const p = { id: newId("prj"), name: name.trim(), description: description.trim(), created_at: now() };
  if (!p.name) throw new HttpError(400, "Project name is required.");
  run("INSERT INTO projects (id,name,description,created_at) VALUES (?,?,?,?)", p.id, p.name, p.description, p.created_at);
  return p;
}
export const listProjects = () =>
  all<Project & { sessions: number; builds: number }>(
    `SELECT p.*, (SELECT COUNT(*) FROM sessions s WHERE s.project_id=p.id) AS sessions,
            (SELECT COUNT(*) FROM builds b WHERE b.project_id=p.id) AS builds
     FROM projects p ORDER BY created_at DESC`,
  );
export const getProject = (id: string) => get<Project>("SELECT * FROM projects WHERE id=?", id);
export function requireProject(id: string) {
  const p = getProject(id);
  if (!p) throw new HttpError(404, "Project not found.");
  return p;
}

// ---------- builds ----------
export interface Build {
  id: string; project_id: string; label: string; original_name: string;
  entry_path: string; file_count: number; total_bytes: number; created_at: number;
}

export async function createBuild(projectId: string, label: string, originalName: string, data: Uint8Array): Promise<Build> {
  requireProject(projectId);
  const v = await validateBuildZip(data);
  if (!v.ok) throw new HttpError(422, v.error);

  const id = newId("bld");
  const root = buildDir(id);
  fs.mkdirSync(root, { recursive: true });
  let written = 0;
  try {
    for (const e of v.entries) {
      const target = safeJoin(root, e.path);
      if (!target) throw new HttpError(422, `Unsafe path in ZIP: ${e.path}`);
      // Declared sizes can lie; enforce the real limit while inflating, not after.
      const buf = await readEntryCapped(e.file, ZIP_LIMITS.maxUncompressedBytes - written).catch((err) => {
        throw err instanceof ZipLimitError ? new HttpError(422, err.message) : new HttpError(422, `This ZIP is damaged and can't be unpacked (${e.path}). Re-export the build and try again.`);
      });
      written += buf.byteLength;
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, buf);
      } catch (err) {
        // A file and a folder with the same name (e.g. "a" and "a/b.txt"); disk errors stay 500s.
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "EEXIST" || code === "ENOTDIR" || code === "EISDIR") throw new HttpError(422, `This ZIP has a file and a folder with the same name: ${e.path}`);
        throw err;
      }
    }
  } catch (err) {
    fs.rmSync(root, { recursive: true, force: true });
    throw err;
  }

  const count = (get<{ n: number }>("SELECT COUNT(*) n FROM builds WHERE project_id=?", projectId)?.n ?? 0) + 1;
  const b: Build = {
    id, project_id: projectId, label: label.trim() || `Build ${count}`, original_name: originalName,
    entry_path: v.entryPath, file_count: v.entries.length, total_bytes: written, created_at: now(),
  };
  run(
    "INSERT INTO builds (id,project_id,label,original_name,entry_path,file_count,total_bytes,created_at) VALUES (?,?,?,?,?,?,?,?)",
    b.id, b.project_id, b.label, b.original_name, b.entry_path, b.file_count, b.total_bytes, b.created_at,
  );
  return b;
}
export const listBuilds = (projectId: string) =>
  all<Build>("SELECT * FROM builds WHERE project_id=? ORDER BY created_at DESC", projectId);
export const getBuild = (id: string) => get<Build>("SELECT * FROM builds WHERE id=?", id);

// ---------- questionnaires ----------
export interface Questionnaire {
  id: string; project_id: string; version: number; title: string; questions: Question[]; created_at: number;
}
type QRow = Omit<Questionnaire, "questions"> & { questions_json: string };
const toQ = (r: QRow): Questionnaire => {
  const { questions_json, ...rest } = r;
  return { ...rest, questions: JSON.parse(questions_json) };
};

export function saveQuestionnaire(projectId: string, title: string, questions: Partial<Question>[]): Questionnaire {
  requireProject(projectId);
  const clean: Question[] = questions
    .filter((q): q is Partial<Question> => typeof q === "object" && q !== null) // a null item is skipped, not a 500
    .map((q) => ({
      id: q.id && /^q_[a-z0-9]+$/.test(q.id) ? q.id : newId("q"),
      type: q.type === "rating" ? ("rating" as const) : ("text" as const),
      prompt: String(q.prompt ?? "").trim(),
    }))
    .filter((q) => q.prompt);
  if (clean.length === 0) throw new HttpError(400, "Add at least one question.");
  if (clean.length > 30) throw new HttpError(400, "At most 30 questions.");
  // Every save is a new immutable version so existing invites keep their questions.
  const version = (get<{ v: number }>("SELECT MAX(version) v FROM questionnaires WHERE project_id=?", projectId)?.v ?? 0) + 1;
  const q = { id: newId("qnr"), project_id: projectId, version, title: title.trim() || "Playtest questionnaire", questions: clean, created_at: now() };
  run(
    "INSERT INTO questionnaires (id,project_id,version,title,questions_json,created_at) VALUES (?,?,?,?,?,?)",
    q.id, q.project_id, q.version, q.title, JSON.stringify(q.questions), q.created_at,
  );
  return q;
}
export function latestQuestionnaire(projectId: string): Questionnaire | undefined {
  const r = get<QRow>("SELECT * FROM questionnaires WHERE project_id=? ORDER BY version DESC LIMIT 1", projectId);
  return r && toQ(r);
}
export function getQuestionnaire(id: string): Questionnaire | undefined {
  const r = get<QRow>("SELECT * FROM questionnaires WHERE id=?", id);
  return r && toQ(r);
}

// ---------- invites ----------
export interface Invite {
  id: string; project_id: string; build_id: string; questionnaire_id: string; token: string; active: number; created_at: number;
}
export function createInvite(projectId: string, buildId: string, questionnaireId: string): Invite {
  const b = getBuild(buildId);
  const q = getQuestionnaire(questionnaireId);
  if (!b || b.project_id !== projectId) throw new HttpError(400, "Build does not belong to this project.");
  if (!q || q.project_id !== projectId) throw new HttpError(400, "Questionnaire does not belong to this project.");
  const inv = { id: newId("inv"), project_id: projectId, build_id: buildId, questionnaire_id: questionnaireId, token: crypto.randomBytes(18).toString("base64url"), active: 1, created_at: now() };
  run("INSERT INTO invites (id,project_id,build_id,questionnaire_id,token,active,created_at) VALUES (?,?,?,?,?,?,?)",
    inv.id, inv.project_id, inv.build_id, inv.questionnaire_id, inv.token, inv.active, inv.created_at);
  return inv;
}
export const listInvites = (projectId: string) =>
  all<Invite & { build_label: string; q_version: number; sessions: number }>(
    `SELECT i.*, b.label build_label, q.version q_version,
       (SELECT COUNT(*) FROM sessions s WHERE s.invite_id=i.id) sessions
     FROM invites i JOIN builds b ON b.id=i.build_id JOIN questionnaires q ON q.id=i.questionnaire_id
     WHERE i.project_id=? ORDER BY i.created_at DESC`, projectId);
export function setInviteActive(id: string, active: boolean) {
  const r = run("UPDATE invites SET active=? WHERE id=?", active ? 1 : 0, id);
  if (!r.changes) throw new HttpError(404, "Invite link not found.");
}
export function inviteByToken(token: string) {
  const inv = get<Invite>("SELECT * FROM invites WHERE token=?", token);
  if (!inv || !inv.active) return undefined;
  return inv;
}

// ---------- sessions ----------
export function createSession(token: string, testerName: string, captureMode: string, idempotencyKey: string | null, language: string | null = null): SessionRow {
  const inv = inviteByToken(token);
  if (!inv) throw new HttpError(403, "This invite link is invalid or has been turned off.");
  if (idempotencyKey) {
    const existing = get<SessionRow>("SELECT * FROM sessions WHERE idempotency_key=?", idempotencyKey);
    if (existing) {
      if (existing.invite_id !== inv.id) throw new HttpError(409, "Idempotency key reused for a different invite.");
      return existing;
    }
  }
  const id = newId("ses");
  const t = now();
  run(
    `INSERT INTO sessions (id,invite_id,project_id,build_id,questionnaire_id,tester_name,idempotency_key,capture_mode,language,status,consent_at,created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, inv.id, inv.project_id, inv.build_id, inv.questionnaire_id, testerName.trim().slice(0, 60) || "Anonymous tester",
    idempotencyKey, captureMode, language && /^[A-Za-z]{2,3}([-_][A-Za-z0-9]{2,8})*$/.test(language) ? language : null, "recording", t, t,
  );
  return getSession(id)!;
}
export const getSession = (id: string) => get<SessionRow>("SELECT * FROM sessions WHERE id=?", id);
export function updateSession(id: string, fields: Partial<SessionRow>) {
  const keys = Object.keys(fields);
  if (!keys.length) return;
  run(`UPDATE sessions SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`,
    ...keys.map((k) => (fields as Record<string, string | number | null>)[k]), id);
}
export const listSessions = (projectId: string) =>
  all<SessionRow & { build_label: string; comment_count: number; answer_count: number }>(
    `SELECT s.*, b.label build_label,
       (SELECT COUNT(*) FROM utterances u WHERE u.session_id=s.id) comment_count,
       (SELECT COUNT(*) FROM answers a WHERE a.session_id=s.id) answer_count
     FROM sessions s JOIN builds b ON b.id=s.build_id WHERE s.project_id=? ORDER BY s.created_at DESC`, projectId);

/** Tester-side access check: the session must belong to the invite token presented. */
export function requireTesterSession(sessionId: string, token: string | null): SessionRow {
  const s = getSession(sessionId);
  const inv = token ? get<Invite>("SELECT * FROM invites WHERE token=?", token) : undefined;
  if (!s || !inv || s.invite_id !== inv.id) throw new HttpError(403, "Not allowed for this session.");
  // A link the developer turned off locks its sessions too, not only new ones.
  if (!inv.active) throw new HttpError(403, "This playtest link was turned off by the developer.");
  return s;
}

export function addUtterances(sessionId: string, items: Omit<Utterance, "id" | "session_id">[]) {
  tx(() => {
    for (const u of items) {
      const text = String(u.text ?? "").trim().slice(0, 2000);
      if (!text) continue;
      const start = Math.max(0, Math.round(Number(u.start_ms) || 0));
      const end = Math.max(start, Math.round(Number(u.end_ms) || start));
      run("INSERT INTO utterances (id,session_id,source,text,start_ms,end_ms) VALUES (?,?,?,?,?,?)",
        newId("utt"), sessionId, u.source, text, start, end);
    }
  });
}
export const listUtterances = (sessionId: string) =>
  all<Utterance>("SELECT * FROM utterances WHERE session_id=? ORDER BY start_ms, id", sessionId);
export const listPrompts = (sessionId: string) =>
  all<RecallPrompt>("SELECT * FROM recall_prompts WHERE session_id=? ORDER BY replay_start_ms", sessionId);

const PROMPT_STATES = ["shown", "inserted", "dismissed"];
const INSERTED_AS = ["quote", "summary"];
/** Card state from the tester. `insertedAs` is sticky: once AI wording went into an answer, the developer must see it. */
export function setPromptState(sessionId: string, promptId: string, state: string, insertedAs?: string | null) {
  if (!PROMPT_STATES.includes(state)) throw new HttpError(400, "Invalid state.");
  if (insertedAs != null && (state !== "inserted" || !INSERTED_AS.includes(insertedAs))) throw new HttpError(400, "Invalid insertedAs.");
  run("UPDATE recall_prompts SET state=?, inserted_as=COALESCE(?, inserted_as) WHERE id=? AND session_id=?", state, insertedAs ?? null, promptId, sessionId);
}

/** The tester asked to see the AI wording on a card (it is hidden until they do). */
export function revealSummary(sessionId: string, promptId: string) {
  run("UPDATE recall_prompts SET summary_revealed=1 WHERE id=? AND session_id=?", promptId, sessionId);
}

/** Comments no recall card picked up, offered at the end of the questionnaire. One-word filler is skipped. */
export function listUnmatchedUtterances(sessionId: string): Utterance[] {
  const used = new Set(listPrompts(sessionId).map((p) => p.utterance_id));
  const substantial = (t: string) => t.trim().length >= 6 || /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]{2,}/.test(t);
  return listUtterances(sessionId).filter((u) => !used.has(u.id) && substantial(u.text));
}


/**
 * "Other things you mentioned" (issue #48). `kept`: groups of uncarded utterances worth offering, a sentence the
 * transcriber split being one group. Chosen by the recall model when it ran; otherwise the length rule above.
 * Typed notes past the length rule are always kept. `hidden`: every other uncarded utterance, so the tester can still
 * reveal and add them. `byModel`: whether a model chose `kept`. Texts always come from
 * the stored utterances, never from model output.
 */
export function listOtherMoments(sessionId: string): { kept: Utterance[][]; hidden: Utterance[]; byModel: boolean } {
  const s = getSession(sessionId)!;
  const used = new Set(listPrompts(sessionId).map((p) => p.utterance_id));
  const free = listUtterances(sessionId).filter((u) => !used.has(u.id) && u.text.trim());
  let kept: Utterance[][];
  if (s.other_groups_json == null) {
    kept = listUnmatchedUtterances(sessionId).map((u) => [u]);
  } else {
    const byId = new Map(free.map((u) => [u.id, u]));
    const seen = new Set<string>();
    kept = (JSON.parse(s.other_groups_json) as string[][])
      .map((g) => g.filter((id) => byId.has(id) && !seen.has(id)).map((id) => (seen.add(id), byId.get(id)!)))
      .filter((g) => g.length);
    // A typed note was written on purpose: the model can't tell it from a transcript fragment, so it is always offered
    // (unless it is one-word filler by the length rule).
    const substantialTyped = new Set(listUnmatchedUtterances(sessionId).filter((u) => u.source === "typed").map((u) => u.id));
    for (const u of free) if (substantialTyped.has(u.id) && !seen.has(u.id)) kept.push([u]);
    kept.sort((a, b) => a[0].start_ms - b[0].start_ms);
  }
  const inKept = new Set(kept.flat().map((u) => u.id));
  return { kept, hidden: free.filter((u) => !inKept.has(u.id)), byModel: s.other_groups_json != null };
}
/**
 * Processing speed measured on this server (issue #45): the median over the last 10 sessions of transcription time /
 * recording time, and of one real recall call. Until there is history, the defaults measured for #44/#48 apply.
 */
export function measuredSpeeds(): { transcribeRatio: number; recallMs: number; samples: { transcribe: number; recall: number } } {
  const t = all<{ r: number }>(
    `SELECT CAST(transcript_ms AS REAL) / duration_ms AS r FROM sessions
      WHERE transcript_ms IS NOT NULL AND duration_ms >= 30000
        -- Slower than real time is a cold start or a struggling server, not the normal speed: the first cloud sample
        -- (crash, restart, model download) read ~1.5 and made a 30 s transcription show "about 4 min".
        AND CAST(transcript_ms AS REAL) / duration_ms <= ${MAX_TRANSCRIBE_RATIO}
      ORDER BY transcript_started_at DESC LIMIT 10`,
  ).map((x) => x.r);
  const r = all<{ ms: number }>(
    `SELECT prompts_ms AS ms FROM sessions
      WHERE prompts_ms IS NOT NULL AND ai_provider IS NOT NULL AND ai_provider NOT LIKE '%placeholder%'
      ORDER BY prompts_started_at DESC LIMIT 10`,
  ).map((x) => x.ms);
  return {
    transcribeRatio: median(t) ?? DEFAULT_TRANSCRIBE_RATIO,
    recallMs: median(r) ?? DEFAULT_RECALL_MS,
    samples: { transcribe: t.length, recall: r.length },
  };
}

// ---------- frame pins ("point at the frame", #57) ----------
function requirePinsEditable(sessionId: string) {
  const s = getSession(sessionId);
  if (!s) throw new HttpError(404, "Session not found.");
  if (s.status === "recording") throw new HttpError(409, "Finish the play session first.");
  if (s.submitted_at) throw new HttpError(409, "Questionnaire already submitted.");
}
const finite = (v: unknown) => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new HttpError(400, "Invalid pin position or time.");
  return v;
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Place or move the tester's one pin on a recall card. The question and utterance come from the stored card, never
 * from the client; x/y are clamped to the picture and the time to the card's replay window.
 */
export function setPin(sessionId: string, promptId: string, v: { atMs: unknown; x: unknown; y: unknown }): FramePin {
  requirePinsEditable(sessionId);
  const atMs = finite(v.atMs), x = finite(v.x), y = finite(v.y);
  const card = get<RecallPrompt>("SELECT * FROM recall_prompts WHERE id=? AND session_id=?", promptId, sessionId);
  if (!card) throw new HttpError(404, "Reminder card not found.");
  const t = now();
  const round2 = (n: number) => Math.round(n * 100) / 100;
  run(
    `INSERT INTO frame_pins (id,session_id,prompt_id,question_id,utterance_id,at_ms,x_pct,y_pct,created_at,updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(prompt_id) DO UPDATE SET at_ms=excluded.at_ms, x_pct=excluded.x_pct, y_pct=excluded.y_pct, updated_at=excluded.updated_at`,
    newId("pin"), sessionId, card.id, card.question_id, card.utterance_id,
    Math.round(clamp(atMs, card.replay_start_ms, card.replay_end_ms)), round2(clamp(x, 0, 100)), round2(clamp(y, 0, 100)), t, t,
  );
  return get<FramePin>("SELECT * FROM frame_pins WHERE prompt_id=?", card.id)!;
}
export function removePin(sessionId: string, promptId: string) {
  if (!getSession(sessionId)) return;
  requirePinsEditable(sessionId);
  run("DELETE FROM frame_pins WHERE session_id=? AND prompt_id=?", sessionId, promptId);
}
export const listPins = (sessionId: string) =>
  all<FramePin>("SELECT * FROM frame_pins WHERE session_id=? ORDER BY at_ms, id", sessionId);
/** For the developer: each pin with the tester's own words, always from `utterances` (invariant 1). */
export const listPinsForReview = (sessionId: string) =>
  all<FramePin & { quote: string; source: string }>(
    `SELECT f.*, u.text quote, u.source source FROM frame_pins f JOIN utterances u ON u.id=f.utterance_id
     WHERE f.session_id=? ORDER BY f.at_ms, f.id`, sessionId);

export interface Answer { id: string; session_id: string; question_id: string; text: string; rating: number | null; prompt_ids_json: string; updated_at: number }
export const listAnswers = (sessionId: string) => all<Answer>("SELECT * FROM answers WHERE session_id=?", sessionId);

export function saveAnswer(sessionId: string, questionId: string, text: string, rating: number | null, promptIds: string[]) {
  const s = getSession(sessionId)!;
  const q = getQuestionnaire(s.questionnaire_id)!;
  if (!q.questions.some((x) => x.id === questionId)) throw new HttpError(400, "Unknown question.");
  const r = rating == null ? null : Math.min(5, Math.max(1, Math.round(rating)));
  const valid = new Set(listPrompts(sessionId).map((p) => p.id));
  const ids = promptIds.filter((id) => valid.has(id));
  run(
    `INSERT INTO answers (id,session_id,question_id,text,rating,prompt_ids_json,updated_at) VALUES (?,?,?,?,?,?,?)
     ON CONFLICT(session_id,question_id) DO UPDATE SET text=excluded.text, rating=excluded.rating,
       prompt_ids_json=excluded.prompt_ids_json, updated_at=excluded.updated_at`,
    newId("ans"), sessionId, questionId, text.slice(0, 10000), r, JSON.stringify(ids), now(),
  );
}

export function deleteSession(id: string) {
  run("DELETE FROM sessions WHERE id=?", id);
  fs.rmSync(sessionDir(id), { recursive: true, force: true });
}

/** Delete sessions older than the 7-day retention window. Called lazily on reads. */
export function purgeExpired() {
  const cutoff = now() - RETENTION_MS;
  for (const s of all<{ id: string }>("SELECT id FROM sessions WHERE created_at < ?", cutoff)) deleteSession(s.id);
}

// ---------- insights: topics across every session of a build (issue #27) ----------
type InsightRunRow = { id: string; build_id: string; provider: string; model: string | null; topics_json: string; input_ids_json: string; error: string | null; created_at: number };
type DecisionRow = { id: string; build_id: string; label: string; utterance_ids_json: string; text: string; created_at: number; updated_at: number };
type StoredTopic = { label: string; utterance_ids: string[] };

function requireProjectBuild(projectId: string, buildId: string): Build {
  const b = getBuild(buildId);
  if (!b || b.project_id !== projectId) throw new HttpError(404, "Build not found.");
  return b;
}

/** Every comment of every session on this build, in play order. Quotes come from here only (invariant 1). */
function buildQuotes(buildId: string): (InsightQuote & { language: string | null })[] {
  return all<Omit<InsightQuote, "replay_start_ms" | "replay_end_ms" | "has_recording" | "audio_only"> & { language: string | null; recording_bytes: number | null; capture_mode: string }>(
    `SELECT u.id utterance_id, u.session_id, s.tester_name, s.status session_status, s.language, s.recording_bytes, s.capture_mode,
            u.source, u.text, u.start_ms, u.end_ms
       FROM utterances u JOIN sessions s ON s.id=u.session_id
      WHERE s.build_id=? AND TRIM(u.text)<>''
      ORDER BY s.created_at, s.rowid, u.start_ms, u.id`, buildId,
  ).map(({ recording_bytes, capture_mode, ...q }) => ({
    ...q, has_recording: Boolean(recording_bytes), audio_only: capture_mode === "mic",
    replay_start_ms: Math.max(0, q.start_ms - REPLAY_BEFORE_MS), replay_end_ms: q.end_ms + REPLAY_AFTER_MS,
  }));
}

/** Alternate testers (A1 B1 C1 A2…) so a topic's first quotes, and its shuffling deck, show different people. */
function interleave(quotes: InsightQuote[]): InsightQuote[] {
  const bySession = new Map<string, InsightQuote[]>();
  for (const q of quotes) bySession.set(q.session_id, [...(bySession.get(q.session_id) ?? []), q]);
  const lanes = [...bySession.values()];
  const out: InsightQuote[] = [];
  for (let i = 0; out.length < quotes.length; i++) for (const l of lanes) if (l[i]) out.push(l[i]);
  return out;
}

/**
 * Attach each decision (oldest first) to the free topic sharing most comments with it, else the free topic with
 * the same label. Used by both read and save, so a save always updates the decision the page showed.
 */
function matchDecisions(decisions: DecisionRow[], topics: StoredTopic[]) {
  const byTopic = new Map<number, DecisionRow>();
  const earlier: DecisionRow[] = [];
  for (const d of decisions) {
    const ids = new Set(JSON.parse(d.utterance_ids_json) as string[]);
    let best = -1;
    let bestOverlap = 0;
    topics.forEach((t, i) => {
      if (byTopic.has(i)) return;
      const overlap = t.utterance_ids.filter((id) => ids.has(id)).length;
      if (overlap > bestOverlap) { best = i; bestOverlap = overlap; }
    });
    if (best < 0) best = topics.findIndex((t, i) => !byTopic.has(i) && t.label.toLowerCase() === d.label.toLowerCase());
    if (best < 0) earlier.push(d);
    else byTopic.set(best, d);
  }
  return { byTopic, earlier };
}
const listDecisions = (buildId: string) => all<DecisionRow>("SELECT * FROM insight_decisions WHERE build_id=? ORDER BY created_at, id", buildId);
const toDecision = (d: DecisionRow): InsightDecision => ({ id: d.id, label: d.label, text: d.text, updated_at: d.updated_at });

export function getInsights(projectId: string, buildId: string): InsightsView {
  requireProjectBuild(projectId, buildId);
  const quotes = buildQuotes(buildId).map(({ language: _language, ...q }) => q); // eslint-disable-line @typescript-eslint/no-unused-vars
  const byId = new Map(quotes.map((q) => [q.utterance_id, q]));
  const r = get<InsightRunRow>("SELECT * FROM insight_runs WHERE build_id=?", buildId);
  const stored: StoredTopic[] = r ? JSON.parse(r.topics_json) : [];
  const grouped = new Set<string>(r ? JSON.parse(r.input_ids_json) : []);
  const { byTopic, earlier } = matchDecisions(listDecisions(buildId), stored);

  const topics: InsightTopic[] = stored
    .map((t, index) => {
      // Sessions deleted since (7-day retention, or on request) simply drop out of the topic.
      const qs = t.utterance_ids.map((id) => byId.get(id)).filter((q): q is InsightQuote => Boolean(q));
      const d = byTopic.get(index);
      return { index, label: t.label, testers: new Set(qs.map((q) => q.session_id)).size, quotes: interleave(qs), decision: d ? toDecision(d) : null };
    })
    .filter((t) => t.quotes.length || t.decision)
    .sort((a, b) => b.testers - a.testers || b.quotes.length - a.quotes.length || a.index - b.index);
  const inTopic = new Set(topics.flatMap((t) => t.quotes.map((q) => q.utterance_id)));
  const fresh = quotes.filter((q) => !grouped.has(q.utterance_id));
  const groupedSessions = new Set(quotes.filter((q) => grouped.has(q.utterance_id)).map((q) => q.session_id));
  return {
    buildId,
    run: r ? { id: r.id, provider: r.provider, model: r.model, error: r.error, created_at: r.created_at } : null,
    testers: new Set(quotes.map((q) => q.session_id)).size,
    comments: quotes.length,
    newComments: r ? fresh.length : 0,
    newTesters: r ? new Set(fresh.filter((q) => !groupedSessions.has(q.session_id)).map((q) => q.session_id)).size : 0,
    topics,
    ungrouped: quotes.filter((q) => !inTopic.has(q.utterance_id)),
    earlierDecisions: earlier.map(toDecision),
  };
}

const insightLocks = (globalThis as unknown as { __insightLocks?: Map<string, Promise<void>> }).__insightLocks ??= new Map();

/**
 * Regroup a build's comments: ONE model call (or the keyword fallback), replacing the previous grouping.
 * Concurrent calls for the same build share one run (double click, two tabs). Decisions follow their topic.
 */
export async function regroupInsights(projectId: string, buildId: string): Promise<InsightsView> {
  requireProjectBuild(projectId, buildId);
  let job = insightLocks.get(buildId);
  if (!job) {
    job = (async () => {
      const quotes = buildQuotes(buildId);
      if (!quotes.length) { run("DELETE FROM insight_runs WHERE build_id=?", buildId); return; }
      // Labels follow the language most testers declared (issue #40); unknown -> the comments' language.
      const langs = new Map<string, number>();
      for (const sid of new Set(quotes.map((q) => q.session_id))) {
        const l = quotes.find((q) => q.session_id === sid)?.language;
        if (l) langs.set(l, (langs.get(l) ?? 0) + 1);
      }
      const language = [...langs].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
      const g = await groupFeedback(quotes.map((q) => ({ id: q.utterance_id, session_id: q.session_id, text: q.text })), language);
      tx(() => {
        const decisions = listDecisions(buildId);
        run(
          `INSERT INTO insight_runs (id,build_id,provider,model,topics_json,input_ids_json,error,created_at) VALUES (?,?,?,?,?,?,?,?)
           ON CONFLICT(build_id) DO UPDATE SET id=excluded.id, provider=excluded.provider, model=excluded.model,
             topics_json=excluded.topics_json, input_ids_json=excluded.input_ids_json, error=excluded.error, created_at=excluded.created_at`,
          newId("ins"), buildId, g.provider, g.model, JSON.stringify(g.topics), JSON.stringify(quotes.map((q) => q.utterance_id)), g.error, now(),
        );
        // Re-anchor each decision on its new topic so it keeps following it through later regroups.
        for (const [i, d] of matchDecisions(decisions, g.topics).byTopic) {
          run("UPDATE insight_decisions SET label=?, utterance_ids_json=? WHERE id=?", g.topics[i].label, JSON.stringify(g.topics[i].utterance_ids), d.id);
        }
      });
    })().finally(() => insightLocks.delete(buildId));
    insightLocks.set(buildId, job);
  }
  await job;
  return getInsights(projectId, buildId);
}

export const MAX_DECISION = 2000;
/** Save the developer's "what we'll change" for one topic of the current grouping. Empty text removes it. */
export function saveInsightDecision(projectId: string, buildId: string, runId: string, topicIndex: number, text: string): InsightDecision | null {
  requireProjectBuild(projectId, buildId);
  const r = get<InsightRunRow>("SELECT * FROM insight_runs WHERE build_id=?", buildId);
  if (!r || r.id !== runId) throw new HttpError(409, "The feedback was regrouped since this page loaded. Reload to see the new topics.");
  const topics: StoredTopic[] = JSON.parse(r.topics_json);
  const t = Number.isInteger(topicIndex) ? topics[topicIndex] : undefined;
  if (!t) throw new HttpError(400, "Unknown topic.");
  const clean = String(text ?? "").trim().slice(0, MAX_DECISION);
  const existing = matchDecisions(listDecisions(buildId), topics).byTopic.get(topicIndex);
  if (!clean) {
    if (existing) run("DELETE FROM insight_decisions WHERE id=?", existing.id);
    return null;
  }
  const t0 = now();
  if (existing) {
    run("UPDATE insight_decisions SET text=?, label=?, utterance_ids_json=?, updated_at=? WHERE id=?", clean, t.label, JSON.stringify(t.utterance_ids), t0, existing.id);
    return { id: existing.id, label: t.label, text: clean, updated_at: t0 };
  }
  const id = newId("dec");
  run("INSERT INTO insight_decisions (id,build_id,label,utterance_ids_json,text,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
    id, buildId, t.label, JSON.stringify(t.utterance_ids), clean, t0, t0);
  return { id, label: t.label, text: clean, updated_at: t0 };
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
