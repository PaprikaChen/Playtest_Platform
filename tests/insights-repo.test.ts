import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// Isolated data dir per test run; must be set before the db module loads.
process.env.PLAYTEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "playtest-insights-"));
for (const k of ["GEMINI_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "RECALL_PROVIDER", "RECALL_MODEL"]) delete process.env[k];

type Repo = typeof import("@/lib/repo");
let repo: Repo;
beforeAll(async () => { repo = await import("@/lib/repo"); });
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.RECALL_PROVIDER;
  delete process.env.ANTHROPIC_API_KEY;
});

async function zip() {
  const z = new JSZip();
  z.file("index.html", "<html></html>");
  return z.generateAsync({ type: "uint8array" });
}

/** A project with one build and an invite; `play` adds a tester session with typed comments. */
async function setup() {
  const p = repo.createProject(`Game ${Math.random()}`);
  const b = await repo.createBuild(p.id, "v1", "game.zip", await zip());
  const q = repo.saveQuestionnaire(p.id, "Q", [{ type: "text", prompt: "Anything else?" }]);
  const inv = repo.createInvite(p.id, b.id, q.id);
  const play = (name: string, comments: [string, number][]) => {
    const s = repo.createSession(inv.token, name, "comments-only", null);
    repo.addUtterances(s.id, comments.map(([text, ms]) => ({ source: "typed", text, start_ms: ms, end_ms: ms + 1000 })));
    return s;
  };
  return { p, b, play };
}

/** A stubbed Anthropic reply; records the prompt it was sent. */
function stubModel(reply: unknown, sent: string[] = [], status = 200) {
  process.env.RECALL_PROVIDER = "anthropic";
  process.env.ANTHROPIC_API_KEY = "test-key";
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body).messages[0].content);
    return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(reply) }] }), { status });
  }));
  return sent;
}

describe("insights: empty build", () => {
  it("has no run, no topics, and regrouping makes no model call", async () => {
    const { p, b } = await setup();
    const sent = stubModel({ topics: [] });
    const v0 = repo.getInsights(p.id, b.id);
    expect(v0).toMatchObject({ run: null, topics: [], ungrouped: [], testers: 0, comments: 0, newComments: 0 });
    const v1 = await repo.regroupInsights(p.id, b.id);
    expect(v1.topics).toEqual([]);
    expect(sent).toHaveLength(0);
  });

  it("only serves builds of the given project", async () => {
    const a = await setup();
    const other = await setup();
    expect(() => repo.getInsights(a.p.id, other.b.id)).toThrow(/not found/i);
  });
});

describe("insights: one session, keyword fallback", () => {
  it("groups by keywords and quotes come from the utterances table with a 10 s replay", async () => {
    const { p, b, play } = await setup();
    const s = play("Mina", [["this jump is too hard", 12_000], ["the music is great", 30_000], ["ok", 31_000]]);
    const v = await repo.regroupInsights(p.id, b.id);
    expect(v.run).toMatchObject({ provider: "keywords", model: null });
    expect(v.testers).toBe(1);
    expect(v.comments).toBe(3);
    const hard = v.topics.find((t) => t.label === "Difficulty")!;
    expect(hard.testers).toBe(1);
    expect(hard.quotes).toEqual([expect.objectContaining({
      session_id: s.id, tester_name: "Mina", text: "this jump is too hard", source: "typed",
      start_ms: 12_000, replay_start_ms: 7_000, replay_end_ms: 18_000,
    })]);
    expect(v.ungrouped.map((q) => q.text)).toEqual(["ok"]);
  });
});

describe("insights: many sessions with a model", () => {
  it("sanitises model output, ranks by testers, and never shows model text as a quote", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["the door blends into the wall", 5_000], ["door again", 6_000], ["door door", 7_000]]);
    play("Ben", [["couldn't find the exit", 9_000]]);
    play("Cai", [["where is the way out", 4_000], ["jump feels floaty", 8_000]]);
    const sent = stubModel({
      topics: [
        { label: "Jump feel", comment_ids: ["c6"] },
        // Ana's three comments come first in the list, but only one tester raised them.
        { label: "Door visibility", comment_ids: ["c1", "c2", "c3", "c77"], quote: "THE DOOR IS AWFUL" },
        { label: "Finding the exit", comment_ids: ["c4", "c5", "c1"] },
      ],
    });
    const v = await repo.regroupInsights(p.id, b.id);
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toMatch(/Ana|Ben|Cai|utt_|ses_/);
    expect(v.run).toMatchObject({ provider: "anthropic", model: "claude-haiku-5-5", error: null });
    expect(v.testers).toBe(3);
    expect(v.topics.map((t) => [t.label, t.testers])).toEqual([["Finding the exit", 2], ["Door visibility", 1], ["Jump feel", 1]]);
    // Ties on testers: more quotes first.
    expect(v.topics[1].quotes.map((q) => q.text)).toEqual(["the door blends into the wall", "door again", "door door"]);
    expect(JSON.stringify(v)).not.toContain("AWFUL");
    // Quotes alternate testers, so a shuffling deck shows different people.
    expect(v.topics[0].quotes.map((q) => q.tester_name)).toEqual(["Ben", "Cai"]);
  });

  it("falls back to keywords when the model call fails, and says so", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["this is too hard", 1_000]]);
    stubModel({}, [], 500);
    const v = await repo.regroupInsights(p.id, b.id);
    expect(v.run).toMatchObject({ provider: "keywords", error: expect.stringMatching(/500/) });
    expect(v.topics[0].label).toBe("Difficulty");
  });

  it("counts comments added since the last grouping and leaves other builds out", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["too hard", 1_000]]);
    await repo.regroupInsights(p.id, b.id);
    expect(repo.getInsights(p.id, b.id).newComments).toBe(0);
    play("Ben", [["way too hard", 2_000], ["the music", 3_000]]);
    const v = repo.getInsights(p.id, b.id);
    expect(v).toMatchObject({ newComments: 2, newTesters: 1, testers: 2 });
    // New comments are not hidden while waiting for a regroup.
    expect(v.ungrouped.map((q) => q.text)).toEqual(["way too hard", "the music"]);
  });
});

describe("insights: decisions", () => {
  it("persist, follow their topic across a regroup, and clear when emptied", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["this jump is too hard", 1_000], ["love the music", 2_000]]);
    const v1 = await repo.regroupInsights(p.id, b.id);
    const i = v1.topics.findIndex((t) => t.label === "Difficulty");
    const d = repo.saveInsightDecision(p.id, b.id, v1.run!.id, i, "  Lower the second gap by 20 px.  ");
    expect(d!.text).toBe("Lower the second gap by 20 px.");
    expect(repo.getInsights(p.id, b.id).topics[i].decision?.text).toBe("Lower the second gap by 20 px.");

    play("Ben", [["the jumps are hard", 3_000]]);
    const v2 = await repo.regroupInsights(p.id, b.id);
    expect(v2.topics.find((t) => t.label === "Difficulty")!.decision?.text).toBe("Lower the second gap by 20 px.");
    expect(v2.earlierDecisions).toEqual([]);

    // Saving against an old grouping is refused rather than landing on the wrong topic.
    expect(() => repo.saveInsightDecision(p.id, b.id, v1.run!.id, i, "x")).toThrow(/regrouped/i);
    expect(() => repo.saveInsightDecision(p.id, b.id, v2.run!.id, 99, "x")).toThrow(/topic/i);

    const j = v2.topics.findIndex((t) => t.label === "Difficulty");
    expect(repo.saveInsightDecision(p.id, b.id, v2.run!.id, j, "   ")).toBeNull();
    expect(repo.getInsights(p.id, b.id).topics[j].decision).toBeNull();
  });

  it("keeps a decision whose topic disappeared as an earlier decision", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["the music is loud", 1_000]]);
    const v1 = await repo.regroupInsights(p.id, b.id);
    repo.saveInsightDecision(p.id, b.id, v1.run!.id, 0, "Turn music down");
    stubModel({ topics: [] });
    const v2 = await repo.regroupInsights(p.id, b.id);
    expect(v2.topics).toEqual([]);
    expect(v2.earlierDecisions.map((d) => [d.label, d.text])).toEqual([["Sound and music", "Turn music down"]]);
  });

  it("caps decision length", async () => {
    const { p, b, play } = await setup();
    play("Ana", [["too hard", 1_000]]);
    const v = await repo.regroupInsights(p.id, b.id);
    expect(repo.saveInsightDecision(p.id, b.id, v.run!.id, 0, "x".repeat(5000))!.text).toHaveLength(2000);
  });
});
