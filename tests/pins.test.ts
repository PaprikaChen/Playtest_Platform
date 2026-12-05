import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";

// Isolated data dir per test run; must be set before the db module loads.
process.env.PLAYTEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "playtest-pins-"));
delete process.env.GEMINI_API_KEY;
delete process.env.RECALL_PROVIDER;

type Repo = typeof import("@/lib/repo");
type Proc = typeof import("@/lib/processing");
type PinsRoute = typeof import("@/app/api/sessions/[id]/pins/route");
let repo: Repo;
let proc: Proc;
let api: PinsRoute;

beforeAll(async () => {
  repo = await import("@/lib/repo");
  proc = await import("@/lib/processing");
  api = await import("@/app/api/sessions/[id]/pins/route");
});

async function sampleZip() {
  const z = new JSZip();
  z.file("index.html", "<html></html>");
  return z.generateAsync({ type: "uint8array" });
}

/** A finished session with one recall card for "this jump is too hard" at 12 s (replay 7 s → 17 s). */
async function sessionWithCard() {
  const p = repo.createProject("Pins");
  const b = await repo.createBuild(p.id, "v1", "game.zip", await sampleZip());
  const q = repo.saveQuestionnaire(p.id, "", [{ type: "text", prompt: "Which part felt too difficult?" }]);
  const inv = repo.createInvite(p.id, b.id, q.id);
  const s = repo.createSession(inv.token, "Sam", "comments-only", null);
  repo.addUtterances(s.id, [{ source: "typed", text: "this jump is too hard", start_ms: 12_000, end_ms: 12_000 }]);
  repo.updateSession(s.id, { status: "processing" });
  await proc.processSession(s.id);
  const [card] = repo.listPrompts(s.id);
  return { s, inv, q, card };
}

const call = (fn: (req: Request, ctx: { params: Promise<{ id: string }> }) => Promise<Response> | Response, id: string, method: string, token: string | null, body?: unknown) =>
  fn(new Request(`http://x/api/sessions/${id}/pins`, {
    method, headers: { "content-type": "application/json", ...(token ? { "x-invite-token": token } : {}) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  }), { params: Promise.resolve({ id }) });

describe("frame pins (repo)", () => {
  it("stores time, x/y and the card's question and utterance, taken from the server-side card", async () => {
    const { s, card } = await sessionWithCard();
    const pin = repo.setPin(s.id, card.id, { atMs: 11_400, x: 62.5, y: 30 });
    expect(pin).toMatchObject({ prompt_id: card.id, question_id: card.question_id, utterance_id: card.utterance_id, at_ms: 11_400, x_pct: 62.5, y_pct: 30 });
    expect(repo.listPins(s.id)).toHaveLength(1);
  });

  it("one pin per card: pointing again moves it", async () => {
    const { s, card } = await sessionWithCard();
    const first = repo.setPin(s.id, card.id, { atMs: 9_000, x: 10, y: 10 });
    const moved = repo.setPin(s.id, card.id, { atMs: 14_000, x: 80, y: 70 });
    expect(moved.id).toBe(first.id);
    expect(repo.listPins(s.id)).toEqual([expect.objectContaining({ at_ms: 14_000, x_pct: 80, y_pct: 70 })]);
  });

  it("clamps x/y to the frame and the time to the card's replay window", async () => {
    const { s, card } = await sessionWithCard();
    expect(repo.setPin(s.id, card.id, { atMs: 1_000, x: -5, y: 140 })).toMatchObject({ at_ms: 7_000, x_pct: 0, y_pct: 100 });
    expect(repo.setPin(s.id, card.id, { atMs: 99_000, x: 50, y: 50 })).toMatchObject({ at_ms: 17_000 });
  });

  it("rejects malformed values and cards from another session", async () => {
    const a = await sessionWithCard();
    const b = await sessionWithCard();
    expect(() => repo.setPin(a.s.id, a.card.id, { atMs: Number.NaN, x: 1, y: 1 })).toThrow(/Invalid/);
    expect(() => repo.setPin(a.s.id, a.card.id, { atMs: 9_000, x: "left" as unknown as number, y: 1 })).toThrow(/Invalid/);
    expect(() => repo.setPin(a.s.id, b.card.id, { atMs: 9_000, x: 1, y: 1 })).toThrow(/not found/i);
    expect(() => repo.setPin(a.s.id, "rcp_fake", { atMs: 9_000, x: 1, y: 1 })).toThrow(/not found/i);
    expect(repo.listPins(b.s.id)).toHaveLength(0);
  });

  it("removing is idempotent and only touches this session", async () => {
    const { s, card } = await sessionWithCard();
    repo.setPin(s.id, card.id, { atMs: 9_000, x: 1, y: 1 });
    repo.removePin("ses_other", card.id);
    expect(repo.listPins(s.id)).toHaveLength(1);
    repo.removePin(s.id, card.id);
    repo.removePin(s.id, card.id);
    expect(repo.listPins(s.id)).toHaveLength(0);
  });

  it("refuses changes after the questionnaire was submitted", async () => {
    const { s, card } = await sessionWithCard();
    repo.setPin(s.id, card.id, { atMs: 9_000, x: 1, y: 1 });
    repo.updateSession(s.id, { submitted_at: Date.now(), status: "submitted" });
    expect(() => repo.setPin(s.id, card.id, { atMs: 9_000, x: 2, y: 2 })).toThrow(/submitted/);
    expect(() => repo.removePin(s.id, card.id)).toThrow(/submitted/);
  });

  it("review list carries the tester's verbatim quote from utterances", async () => {
    const { s, card } = await sessionWithCard();
    repo.setPin(s.id, card.id, { atMs: 12_000, x: 40, y: 60 });
    expect(repo.listPinsForReview(s.id)).toEqual([expect.objectContaining({ prompt_id: card.id, quote: "this jump is too hard", at_ms: 12_000 })]);
  });

  it("pins are deleted with the session: on request and by the 7-day purge", async () => {
    const a = await sessionWithCard();
    repo.setPin(a.s.id, a.card.id, { atMs: 9_000, x: 1, y: 1 });
    repo.deleteSession(a.s.id);
    expect(repo.listPins(a.s.id)).toHaveLength(0);

    const b = await sessionWithCard();
    repo.setPin(b.s.id, b.card.id, { atMs: 9_000, x: 1, y: 1 });
    repo.updateSession(b.s.id, { created_at: Date.now() - 8 * 86400000 });
    repo.purgeExpired();
    expect(repo.listPins(b.s.id)).toHaveLength(0);
  });

  it("submitting never depends on pins", async () => {
    const { s, q, card } = await sessionWithCard();
    repo.setPin(s.id, card.id, { atMs: 9_000, x: 1, y: 1 });
    repo.saveAnswer(s.id, q.questions[0].id, "the jump", null, []);
    repo.updateSession(s.id, { submitted_at: Date.now(), status: "submitted" });
    expect(repo.getSession(s.id)!.status).toBe("submitted");
    expect(repo.listPins(s.id)).toHaveLength(1);
  });
});

describe("frame pins (tester API)", () => {
  it("requires the invite token bound to the session", async () => {
    const { s, inv, card } = await sessionWithCard();
    const other = await sessionWithCard();
    const body = { promptId: card.id, atMs: 9_000, x: 50, y: 50 };
    expect((await call(api.PUT, s.id, "PUT", null, body)).status).toBe(403);
    expect((await call(api.PUT, s.id, "PUT", other.inv.token, body)).status).toBe(403);
    expect((await call(api.GET, s.id, "GET", null)).status).toBe(403);
    expect((await call(api.DELETE, s.id, "DELETE", other.inv.token, { promptId: card.id })).status).toBe(403);

    const ok = await call(api.PUT, s.id, "PUT", inv.token, body);
    expect(ok.status).toBe(200);
    expect((await ok.json()).pin).toMatchObject({ prompt_id: card.id, x_pct: 50 });
    const list = await (await call(api.GET, s.id, "GET", inv.token)).json();
    expect(list.pins).toHaveLength(1);

    expect((await call(api.DELETE, s.id, "DELETE", inv.token, { promptId: card.id })).status).toBe(200);
    expect(repo.listPins(s.id)).toHaveLength(0);
  });

  it("a turned-off invite locks pin changes", async () => {
    const { s, inv, card } = await sessionWithCard();
    repo.setInviteActive(inv.id, false);
    expect((await call(api.PUT, s.id, "PUT", inv.token, { promptId: card.id, atMs: 9_000, x: 1, y: 1 })).status).toBe(403);
  });

  it("malformed JSON and bad values are 400, not 500", async () => {
    const { s, inv, card } = await sessionWithCard();
    expect((await call(api.PUT, s.id, "PUT", inv.token, "{nope")).status).toBe(400);
    expect((await call(api.PUT, s.id, "PUT", inv.token, { promptId: card.id, atMs: "soon", x: 1, y: 1 })).status).toBe(400);
    expect((await call(api.PUT, s.id, "PUT", inv.token, { promptId: "rcp_nope", atMs: 9_000, x: 1, y: 1 })).status).toBe(404);
  });

  it("can't pin while still recording", async () => {
    const p = repo.createProject("Rec");
    const b = await repo.createBuild(p.id, "v1", "game.zip", await sampleZip());
    const q = repo.saveQuestionnaire(p.id, "", [{ type: "text", prompt: "hi" }]);
    const inv = repo.createInvite(p.id, b.id, q.id);
    const s = repo.createSession(inv.token, "R", "comments-only", null);
    expect((await call(api.PUT, s.id, "PUT", inv.token, { promptId: "rcp_x", atMs: 1, x: 1, y: 1 })).status).toBe(409);
  });
});
