import { SPOKEN_LANGUAGES, type Question } from "../types";

/** "zh-CN" -> "zh"; unknown or empty -> null. */
const normalizePrimary = (lang?: string | null) => lang?.toLowerCase().split(/[-_]/)[0] ?? null;

export interface RecallInputUtterance { id: string; text: string; start_ms: number }
/** One card per comment: `question_id` is its best-fit question, `also` the other questions it relates to. */
export interface RecallMatch { question_id: string; utterance_id: string; hint: string; summary: string; also: string[] }
/**
 * `others`: comments no card picked up that still carry feedback, as groups of utterance ids (a sentence the
 * transcriber split is one group, in spoken order). `null` means no model decided (mock / fixture): callers then
 * fall back to the length rule so nothing silently disappears (issue #48).
 */
export interface RecallResult { provider: string; model: string | null; placeholder: boolean; matches: RecallMatch[]; others: string[][] | null }

export const MAX_PROMPTS_PER_QUESTION = 3;
/** A split sentence rarely spans more than a few transcript lines; longer groups are cut. */
export const MAX_OTHER_GROUP = 4;

const fmt = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// One compact prompt per session: all questions + all utterances, JSON out.
// This keeps token use to a single call regardless of question count.
// `language` is the language the tester declared on the consent page (issue #40):
// hints and summaries follow it, never the browser locale or the model's guess.
export function buildRecallPrompt(questions: Question[], utterances: RecallInputUtterance[], language?: string | null): string {
  const qs = questions.map((q) => `${q.id}: ${q.prompt}`).join("\n");
  const us = utterances.map((u) => `${u.id} [${fmt(u.start_ms)}]: ${u.text}`).join("\n");
  const name = SPOKEN_LANGUAGES.find((l) => l.code === normalizePrimary(language))?.whisper;
  return `You help a game playtester recall what they said while playing, so they can answer a questionnaire.
Match each tester comment to the questionnaire question it is most relevant to.

Rules:
- Only match when the comment is genuinely relevant to the question. Skip unrelated comments.
- Put each comment under at most ONE question: the one it fits best. If it is also clearly relevant to other
  questions, list their ids in "also_question_ids" (otherwise an empty list).
- At most ${MAX_PROMPTS_PER_QUESTION} comments per question.
- For each match write "hint": ONE short, neutral sentence (max 20 words) inviting the tester to expand.
  Do not judge, do not add sentiment the tester did not express, do not suggest an answer.
  Good: "You mentioned the jump here. Want to say more about it?"
- For each match also write "summary": 1-2 sentences in the tester's FIRST PERSON ("I ..."), phrasing what they
  expressed in that comment as a possible written answer, including any suggestion they themselves voiced.
  Ground it ONLY in the tester's comments: no sentiment they did not express, no advice of your own,
  no judgement of the game. Do not strengthen or soften what they said: keep their intensity and
  hedges ("a bit hard" stays "a bit hard", never "very hard").
  Good: "I found the second level very hard and didn't understand why failing sent me back to level one."
- ${name ? `Write every hint and summary in ${name}: the tester chose that language.` : "Write every hint and summary in the same language as the comments."}
- Refer to comments only by their id. Do not quote or rewrite them.
- Finally, list in "other_comment_groups" the comments you did NOT match that still carry feedback about the game:
  an opinion, a problem, an expectation, a suggestion, or a feeling. Leave out narration of what they are doing or
  what the game is ("I'm at level two", "this is a simple jumping game"), filler and greetings ("okay", "thank you"),
  repeats, fragments that say nothing on their own, and fragments that continue a comment you matched above.
  The transcript sometimes cuts one sentence into consecutive comments: put the ids of such a sentence together in
  one group, in order. A group only ever joins comments that are next to each other in the list; otherwise each
  group has one id.

QUESTIONS
${qs}

COMMENTS
${us}

Respond with JSON only: {"matches":[{"question_id":"...","utterance_id":"...","also_question_ids":[],"hint":"...","summary":"..."}],"other_comment_groups":[["..."],["...","..."]]}`;
}

/**
 * Keep only matches that reference real IDs, give each comment ONE card (the first listing wins, later
 * listings of the same comment become `also`), and cap cards per question.
 */
export function sanitizeMatches(raw: unknown, questions: Question[], utterances: RecallInputUtterance[]): RecallMatch[] {
  const qids = new Set(questions.map((q) => q.id));
  const uids = new Set(utterances.map((u) => u.id));
  const list = (raw as { matches?: unknown })?.matches;
  if (!Array.isArray(list)) return [];
  const byUtterance = new Map<string, RecallMatch>();
  const perQ = new Map<string, number>();
  const out: RecallMatch[] = [];
  const addAlso = (m: RecallMatch, q: string) => { if (qids.has(q) && q !== m.question_id && !m.also.includes(q)) m.also.push(q); };
  for (const m of list) {
    const q = String(m?.question_id ?? "");
    const u = String(m?.utterance_id ?? "");
    if (!qids.has(q) || !uids.has(u)) continue;
    const existing = byUtterance.get(u);
    if (existing) { addAlso(existing, q); continue; }
    if ((perQ.get(q) ?? 0) >= MAX_PROMPTS_PER_QUESTION) continue;
    const hint = String(m?.hint ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
    // The summary is AI-generated display text: whitespace-normalised and capped, never trusted as-is.
    const summary = String(m?.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 400);
    const match: RecallMatch = { question_id: q, utterance_id: u, hint: hint || "You commented on this while playing. Want to say more?", summary, also: [] };
    if (Array.isArray(m?.also_question_ids)) for (const a of m.also_question_ids) addAlso(match, String(a));
    byUtterance.set(u, match);
    perQ.set(q, (perQ.get(q) ?? 0) + 1);
    out.push(match);
  }
  return out;
}

/**
 * Keep only real, uncarded utterance ids from `other_comment_groups`; each id once (first group wins), groups in
 * spoken order, at most MAX_OTHER_GROUP lines per row. Comments the model matched but no card kept are added.
 * A missing or malformed field means the model kept nothing.
 */
export function sanitizeOthers(raw: unknown, utterances: RecallInputUtterance[], matches: RecallMatch[]): string[][] {
  const order = new Map(utterances.map((u, i) => [u.id, i]));
  const used = new Set(matches.map((m) => m.utterance_id));
  const list = (raw as { other_comment_groups?: unknown })?.other_comment_groups;
  if (!Array.isArray(list)) return [];
  const groups: string[][] = [];
  for (const g of list) {
    const ids = [...new Set((Array.isArray(g) ? g : [g]).map(String).filter((id) => order.has(id) && !used.has(id)))]
      .sort((a, b) => order.get(a)! - order.get(b)!);
    // A joined row must read as one sentence: only neighbouring comments are joined; a gap starts a new row.
    // A run longer than MAX_OTHER_GROUP becomes consecutive rows, so no part of the sentence is hidden.
    let run: string[] = [];
    const flush = () => { for (let i = 0; i < run.length; i += MAX_OTHER_GROUP) groups.push(run.slice(i, i + MAX_OTHER_GROUP)); run = []; };
    for (const id of ids) {
      if (run.length && order.get(id)! !== order.get(run[run.length - 1])! + 1) flush();
      run.push(id);
      used.add(id);
    }
    flush();
  }
  // Comments the model matched to a question but sanitizeMatches dropped (card cap, unknown question) were feedback
  // in the model's eyes, and the model leaves matched comments out of the groups: keep them, or they would be hidden.
  const matched = (raw as { matches?: unknown })?.matches;
  for (const m of Array.isArray(matched) ? matched : []) {
    const id = String(m?.utterance_id ?? "");
    if (order.has(id) && !used.has(id)) { groups.push([id]); used.add(id); }
  }
  return groups.sort((a, b) => order.get(a[0])! - order.get(b[0])!);
}

// ---------- mock provider: keyword overlap, no network, no tokens ----------
const STOP = new Set(
  "a an the and or but if to of in on at for with is are was were be been it this that these those i you we they he she my your our their me us them do did does done have has had not no yes so very really just about what which who how when where why there here can could would should will any some more most much many than then too also from by as into out up down over again like feel felt think".split(" "),
);
const SYNONYMS: Record<string, string[]> = {
  difficult: ["hard", "difficulty", "tough", "challenging", "impossible", "frustrating", "die", "died", "dying", "death"],
  confusing: ["confused", "confuse", "unclear", "lost", "stuck", "understand", "where", "know", "tutorial", "explain"],
  control: ["controls", "jump", "move", "movement", "key", "keys", "button", "input", "responsive"],
  enjoy: ["fun", "like", "liked", "love", "enjoyed", "cool", "nice", "great", "boring"],
  visual: ["art", "graphics", "look", "looks", "color", "colors", "see", "visible", "ui"],
  sound: ["audio", "music", "sfx", "sounds"],
};
function tokens(s: string): Set<string> {
  const words = s.toLowerCase().match(/[a-z']+/g) ?? [];
  const out = new Set<string>();
  for (const w0 of words) {
    const w = w0.replace(/'s$/, "").replace(/(ing|ed|s)$/, "") || w0;
    // Synonym groups first: words like "where"/"know" signal confusion even though they're stopwords.
    for (const [k, vs] of Object.entries(SYNONYMS)) if (k === w0 || k === w || vs.includes(w0)) out.add(`#${k}`);
    if (STOP.has(w0) || w0.length < 3) continue;
    out.add(w0);
    out.add(w);
  }
  return out;
}

export function mockRecall(questions: Question[], utterances: RecallInputUtterance[]): RecallResult {
  const qTokens = questions.map((q) => ({ q, t: tokens(q.prompt) }));
  // Score every comment against every question; it goes under its best question (ties: earlier question).
  const cards = utterances.flatMap((u) => {
    const ut = [...tokens(u.text)];
    const scores = qTokens.map(({ q, t }) => ({ q, score: ut.filter((x) => t.has(x)).length })).filter((s) => s.score > 0);
    if (!scores.length) return [];
    const best = scores.reduce((a, b) => (b.score > a.score ? b : a));
    return [{ u, q: best.q, score: best.score, also: scores.filter((s) => s.q !== best.q).map((s) => s.q.id) }];
  });
  const matches: RecallMatch[] = [];
  for (const { q } of qTokens) {
    for (const c of cards.filter((x) => x.q === q).sort((a, b) => b.score - a.score).slice(0, MAX_PROMPTS_PER_QUESTION)) {
      // No summary from the keyword matcher: a summary that just echoes the quote adds noise, not recall.
      matches.push({ question_id: q.id, utterance_id: c.u.id, hint: `You commented on this around ${fmt(c.u.start_ms)}. Want to say more about it?`, summary: "", also: c.also });
    }
  }
  return { provider: "mock", model: null, placeholder: true, matches, others: null };
}

// ---------- real providers (selected by RECALL_PROVIDER) ----------
export function extractJson(text: string): unknown {
  const m = text.match(/\{[\s\S]*\}/);
  return m ? JSON.parse(m[0]) : {};
}

export async function callProvider(provider: string, prompt: string): Promise<{ model: string; text: string }> {
  if (provider === "gemini") {
    const model = process.env.RECALL_MODEL ?? "gemini-2.5-flash-lite";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
      }),
    });
    if (!res.ok) throw new Error(`Gemini error ${res.status}: ${await res.text()}`);
    const body = await res.json();
    return { model, text: body.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}" };
  }
  if (provider === "openai") {
    const model = process.env.RECALL_MODEL ?? "gpt-4.1-mini";
    const res = await fetch(`${process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1"}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ""}` },
      body: JSON.stringify({ model, temperature: 0.2, response_format: { type: "json_object" }, messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) throw new Error(`OpenAI error ${res.status}: ${await res.text()}`);
    const body = await res.json();
    return { model, text: body.choices?.[0]?.message?.content ?? "{}" };
  }
  if (provider === "anthropic") {
    const model = process.env.RECALL_MODEL ?? "claude-haiku-5-5";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY ?? "", "anthropic-version": "2023-06-01" },
      // Summaries made the output grow with match count: 2000 tokens truncated an
      // 11-match Chinese session mid-JSON and the whole prompts stage failed.
      body: JSON.stringify({ model, max_tokens: 16000, messages: [{ role: "user", content: prompt }] }),
    });
    if (!res.ok) throw new Error(`Anthropic error ${res.status}: ${await res.text()}`);
    const body = await res.json();
    return { model, text: body.content?.find((c: { type: string }) => c.type === "text")?.text ?? "{}" };
  }
  throw new Error(`Unknown RECALL_PROVIDER: ${provider}`);
}

export function configuredRecallProvider(): string {
  if (process.env.RECALL_PROVIDER) return process.env.RECALL_PROVIDER;
  if (process.env.GEMINI_API_KEY) return "gemini";
  if (process.env.OPENAI_API_KEY) return "openai";
  if (process.env.ANTHROPIC_API_KEY) return "anthropic";
  return "mock";
}

/**
 * E2E-only provider (RECALL_PROVIDER=fixture, set by playwright.config.ts): the keyword mock plus a fixed
 * summary for comments containing FIXTURE_SUMMARY_TAG, so the browser suite can test the summary buttons
 * deterministically and for free, while untagged comments keep the no-summary layout covered.
 */
export const FIXTURE_SUMMARY_TAG = "#summary";
export function fixtureRecall(questions: Question[], utterances: RecallInputUtterance[]): RecallResult {
  const text = new Map(utterances.map((u) => [u.id, u.text]));
  const r = mockRecall(questions, utterances);
  return {
    ...r,
    provider: "fixture",
    matches: r.matches.map((m) => {
      const t = text.get(m.utterance_id) ?? "";
      return t.includes(FIXTURE_SUMMARY_TAG) ? { ...m, summary: `In my words: ${t.replace(FIXTURE_SUMMARY_TAG, "").trim()}.` } : m;
    }),
  };
}

export async function generateRecall(questions: Question[], utterances: RecallInputUtterance[], language?: string | null): Promise<RecallResult> {
  const provider = configuredRecallProvider();
  if (provider === "mock" || utterances.length === 0) return mockRecall(questions, utterances);
  if (provider === "fixture") {
    if (process.env.NODE_ENV === "production") throw new Error("RECALL_PROVIDER=fixture is for tests only.");
    return fixtureRecall(questions, utterances);
  }
  const { model, text } = await callProvider(provider, buildRecallPrompt(questions, utterances, language));
  const raw = extractJson(text);
  const matches = sanitizeMatches(raw, questions, utterances);
  return { provider, model, placeholder: false, matches, others: sanitizeOthers(raw, utterances, matches) };
}
