import { describe, expect, it } from "vitest";
import { buildInsightsPrompt, keywordTopics, MAX_LABEL, MAX_TOPICS, sanitizeTopics, type InsightInput } from "@/lib/ai/insights";

const items: InsightInput[] = [
  { id: "utt_a1", session_id: "ses_a", text: "this jump is way too hard, I keep dying" },
  { id: "utt_a2", session_id: "ses_a", text: "where am I supposed to go after the first platform" },
  { id: "utt_b1", session_id: "ses_b", text: "the second jump is really hard" },
  { id: "utt_b2", session_id: "ses_b", text: "I love the music" },
  { id: "utt_c1", session_id: "ses_c", text: "I didn't know where the door was" },
  { id: "utt_c2", session_id: "ses_c", text: "okay" },
];

describe("buildInsightsPrompt", () => {
  it("lists comments by short ref only: no utterance ids, no tester names", () => {
    const p = buildInsightsPrompt(items);
    expect(p).toContain("c1: this jump is way too hard, I keep dying");
    expect(p).toContain("c6: okay");
    expect(p).not.toContain("utt_");
    expect(p).not.toContain("ses_");
    expect(p).toMatch(/neutral/i);
  });
  it("asks for labels in the tester's language when one is given", () => {
    expect(buildInsightsPrompt(items, "zh-CN")).toMatch(/Chinese/);
  });
});

describe("sanitizeTopics", () => {
  it("maps refs back to real utterance ids and keeps the label", () => {
    const out = sanitizeTopics({ topics: [{ label: "Jump difficulty", comment_ids: ["c1", "c3"] }] }, items);
    expect(out).toEqual([{ label: "Jump difficulty", utterance_ids: ["utt_a1", "utt_b1"] }]);
  });

  it("drops unknown refs, raw ids and hallucinated quotes; a comment joins one topic only", () => {
    const out = sanitizeTopics({
      topics: [
        { label: "Jumps", comment_ids: ["c1", "c99", "utt_b1", "c1"], quote: "the jump is terrible" },
        { label: "Finding the way", comment_ids: ["c1", "c2", "c5"] },
        { label: "Ghost", comment_ids: ["c42"] },
      ],
    }, items);
    expect(out).toEqual([
      { label: "Jumps", utterance_ids: ["utt_a1"] },
      { label: "Finding the way", utterance_ids: ["utt_a2", "utt_c1"] },
    ]);
    expect(JSON.stringify(out)).not.toContain("terrible");
  });

  it("normalises and caps labels, drops empty ones, merges same-label topics", () => {
    const long = "A".repeat(200);
    const out = sanitizeTopics({
      topics: [
        { label: `  "Music\n and sound"  `, comment_ids: ["c4"] },
        { label: "", comment_ids: ["c2"] },
        { label: long, comment_ids: ["c1"] },
        { label: "music and sound", comment_ids: ["c6"] },
      ],
    }, items);
    expect(out[0]).toEqual({ label: "Music and sound", utterance_ids: ["utt_b2", "utt_c2"] });
    expect(out[1].label.length).toBeLessThanOrEqual(MAX_LABEL);
    expect(out.flatMap((t) => t.utterance_ids)).not.toContain("utt_a2");
  });

  it("returns [] for malformed output", () => {
    for (const raw of [null, undefined, "x", 3, {}, { topics: "no" }, { topics: [null, 1, "c1", { label: 5 }] }]) {
      expect(sanitizeTopics(raw, items)).toEqual([]);
    }
  });

  it("caps the number of topics", () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `u${i}`, session_id: "s", text: `comment ${i}` }));
    const raw = { topics: many.map((_, i) => ({ label: `Topic ${i}`, comment_ids: [`c${i + 1}`] })) };
    expect(sanitizeTopics(raw, many)).toHaveLength(MAX_TOPICS);
  });
});

describe("keywordTopics (no model)", () => {
  it("is deterministic and groups by theme", () => {
    const a = keywordTopics(items);
    expect(keywordTopics([...items])).toEqual(a);
    const byLabel = Object.fromEntries(a.map((t) => [t.label, t.utterance_ids]));
    expect(byLabel["Difficulty"]).toEqual(["utt_a1", "utt_b1"]);
    expect(byLabel["Knowing where to go"]).toEqual(["utt_a2", "utt_c1"]);
    expect(byLabel["Sound and music"]).toEqual(["utt_b2"]);
    // Filler stays out of every topic.
    expect(a.flatMap((t) => t.utterance_ids)).not.toContain("utt_c2");
  });

  it("groups a repeated word that no theme covers when two testers use it", () => {
    const out = keywordTopics([
      { id: "x1", session_id: "s1", text: "the lantern flickers a lot" },
      { id: "x2", session_id: "s2", text: "why does the lantern go out" },
      { id: "x3", session_id: "s2", text: "the lantern again" },
    ]);
    expect(out).toEqual([{ label: "Mentions of “lantern”", utterance_ids: ["x1", "x2", "x3"] }]);
  });

  it("handles empty input", () => {
    expect(keywordTopics([])).toEqual([]);
  });
});
