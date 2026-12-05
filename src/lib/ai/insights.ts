import { SPOKEN_LANGUAGES } from "../types";
import { callProvider, configuredRecallProvider, extractJson } from "./recall";

/**
 * Cross-session topics for the Insights tab (issue #27): ONE model call per build groups every tester comment
 * into topics. The model sees comments by short ref (c1, c2…) only, with no tester names, and returns refs plus
 * a short neutral label. `sanitizeTopics` maps refs back to real utterance ids and drops everything else, so
 * quotes on the page always come from the `utterances` table (invariant 1).
 */
export interface InsightInput { id: string; session_id: string; text: string }
export interface Topic { label: string; utterance_ids: string[] }
export interface GroupingResult { provider: string; model: string | null; topics: Topic[]; error: string | null }

export const MAX_TOPICS = 12;
export const MAX_LABEL = 60;

const ref = (i: number) => `c${i + 1}`;

export function buildInsightsPrompt(items: InsightInput[], language?: string | null): string {
  const primary = language?.toLowerCase().split(/[-_]/)[0];
  const name = SPOKEN_LANGUAGES.find((l) => l.code === primary)?.whisper;
  const lang = name ? `${name[0].toUpperCase()}${name.slice(1)}` : null;
  const list = items.map((u, i) => `${ref(i)}: ${u.text.replace(/\s+/g, " ").trim()}`).join("\n");
  return `Several playtesters played the same build of a game and commented while playing. Group their comments
into topics so the developer can see what many testers brought up.

Rules:
- A topic is one aspect of the game the comments talk about (a mechanic, a level part, the controls, the sound…).
- Give each topic a "label": 2 to 5 words naming WHAT the comments are about, in neutral words.
  No sentiment, no judgement, no verdict, no advice: "Jump timing", "Finding the door", "Music volume".
  Not "Frustrating jumps", not "Door is too hidden".
- ${lang ? `Write the labels in ${lang}.` : "Write the labels in the language most comments use."}
- Put each comment in at most ONE topic. Leave out comments that carry no feedback: narration of what the tester
  is doing, filler and greetings ("okay", "thank you"), fragments that say nothing on their own.
- A topic may hold comments from one tester only, but prefer topics that several testers share.
- At most ${MAX_TOPICS} topics, most-mentioned first.
- Refer to comments only by their id (c1, c2…). Do not quote, rewrite or summarise them.

COMMENTS
${list}

Respond with JSON only: {"topics":[{"label":"...","comment_ids":["c1","c4"]}]}`;
}

const cleanLabel = (s: unknown) =>
  (typeof s === "string" ? s : "").replace(/\s+/g, " ").replace(/^["'“”‘’\s]+|["'“”‘’\s]+$/g, "").trim().slice(0, MAX_LABEL).trim();

/**
 * Keep only topics that name real comments by ref. Each comment lands in one topic (the first listing wins);
 * unknown refs, raw ids and any extra fields (quotes, summaries) are dropped; empty labels are dropped;
 * topics with the same label (ignoring case) are merged; at most MAX_TOPICS.
 */
export function sanitizeTopics(raw: unknown, items: InsightInput[]): Topic[] {
  const list = (raw as { topics?: unknown })?.topics;
  if (!Array.isArray(list)) return [];
  const byRef = new Map(items.map((u, i) => [ref(i), u.id]));
  const used = new Set<string>();
  const byLabel = new Map<string, Topic>();
  const out: Topic[] = [];
  for (const t of list) {
    if (!t || typeof t !== "object") continue;
    const label = cleanLabel((t as { label?: unknown }).label);
    const refs = (t as { comment_ids?: unknown }).comment_ids;
    if (!label || !Array.isArray(refs)) continue;
    const ids: string[] = [];
    for (const r of refs) {
      const id = byRef.get(String(r).trim());
      if (id && !used.has(id)) { used.add(id); ids.push(id); }
    }
    if (!ids.length) continue;
    const same = byLabel.get(label.toLowerCase());
    if (same) { same.utterance_ids.push(...ids); continue; }
    if (out.length >= MAX_TOPICS) { for (const id of ids) used.delete(id); continue; }
    const topic = { label, utterance_ids: ids };
    byLabel.set(label.toLowerCase(), topic);
    out.push(topic);
  }
  return out;
}

// ---------- keyword fallback: deterministic, no network, no tokens ----------
// Themes in tie-break order: the first theme wins when a comment scores the same on two.
// "Enjoyment" is last because "love the music" is about the music.
const THEMES: [string, string[]][] = [
  ["Difficulty", ["hard", "harder", "hardest", "difficult", "difficulty", "tough", "challenging", "impossible", "die", "died", "dying", "death", "dead", "frustrating", "frustrated", "easy", "easier"]],
  ["Knowing where to go", ["where", "lost", "confused", "confusing", "unclear", "know", "understand", "stuck", "tutorial", "explain", "door", "exit", "direction", "find"]],
  ["Controls and movement", ["control", "controls", "jump", "jumps", "jumping", "move", "moving", "movement", "key", "keys", "button", "input", "responsive", "floaty", "slow", "fast", "speed"]],
  ["Sound and music", ["sound", "sounds", "audio", "music", "sfx", "loud", "quiet", "volume"]],
  ["Visuals and readability", ["art", "graphics", "look", "looks", "colour", "color", "colors", "colours", "see", "visible", "dark", "bright", "ui", "text", "read"]],
  ["Bugs and glitches", ["bug", "bugs", "glitch", "glitchy", "broken", "crash", "crashed", "freeze", "froze", "frozen", "lag", "laggy"]],
  ["Enjoyment", ["fun", "like", "liked", "love", "loved", "enjoy", "enjoyed", "cool", "nice", "great", "boring", "bored", "awesome"]],
];
const STOP = new Set(
  "a an the and or but if to of in on at for with is are was were be been it its this that these those i im you we they he she my your our their me us them do did does done doing have has had not no yes so very really just about what which who how when where why there here can could would should will any some more most much many than then too also from by as into out up down over again like feel felt think okay yeah well still even only get got going thing things kind sort".split(" "),
);
const words = (s: string) => (s.toLowerCase().match(/[a-z']+/g) ?? []).map((w) => w.replace(/'s$/, "").replace(/'/g, ""));

export function keywordTopics(items: InsightInput[]): Topic[] {
  const groups = new Map<string, string[]>();
  const rest: InsightInput[] = [];
  for (const u of items) {
    const ws = words(u.text);
    let best: string | null = null;
    let bestScore = 0;
    for (const [label, keys] of THEMES) {
      const score = ws.filter((w) => keys.includes(w)).length;
      if (score > bestScore) { best = label; bestScore = score; }
    }
    if (best) groups.set(best, [...(groups.get(best) ?? []), u.id]);
    else rest.push(u);
  }
  const out: Topic[] = THEMES.filter(([l]) => groups.has(l)).map(([label]) => ({ label, utterance_ids: groups.get(label)! }));

  // A word no theme covers still makes a topic when two or more testers use it ("lantern").
  let left = rest;
  while (out.length < MAX_TOPICS && left.length) {
    const stats = new Map<string, { sessions: Set<string>; n: number }>();
    for (const u of left) {
      for (const w of new Set(words(u.text))) {
        if (w.length < 4 || STOP.has(w)) continue;
        const s = stats.get(w) ?? { sessions: new Set(), n: 0 };
        s.sessions.add(u.session_id);
        s.n++;
        stats.set(w, s);
      }
    }
    const pick = [...stats].filter(([, s]) => s.sessions.size >= 2)
      .sort(([a, x], [b, y]) => y.sessions.size - x.sessions.size || y.n - x.n || a.localeCompare(b))[0];
    if (!pick) break;
    const word = pick[0];
    const has = (u: InsightInput) => words(u.text).includes(word);
    out.push({ label: `Mentions of “${word}”`, utterance_ids: left.filter(has).map((u) => u.id) });
    left = left.filter((u) => !has(u));
  }
  return out.slice(0, MAX_TOPICS);
}

/**
 * Group comments with the configured model, or keywords when none is configured (decision 0005) or the call
 * fails: the page must work without AI, and a failure is reported, not hidden.
 */
export async function groupFeedback(items: InsightInput[], language?: string | null): Promise<GroupingResult> {
  const provider = configuredRecallProvider();
  const keywords = (error: string | null = null): GroupingResult => ({ provider: "keywords", model: null, topics: keywordTopics(items), error });
  if (!items.length) return { provider: "keywords", model: null, topics: [], error: null };
  // The E2E fixture provider is the keyword grouper too, so the browser suite is deterministic and free.
  if (provider === "mock" || provider === "fixture") return keywords();
  try {
    const { model, text } = await callProvider(provider, buildInsightsPrompt(items, language));
    return { provider, model, topics: sanitizeTopics(extractJson(text), items), error: null };
  } catch (e) {
    return keywords(String((e as Error)?.message ?? e).slice(0, 300));
  }
}
