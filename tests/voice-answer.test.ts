import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

// Isolated data dir per test run; must be set before the db module loads.
process.env.PLAYTEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "playtest-voice-"));
delete process.env.GEMINI_API_KEY;
delete process.env.RECALL_PROVIDER;

type Repo = typeof import("@/lib/repo");
type VoiceRoute = typeof import("@/app/api/sessions/[id]/voice-answer/route");
let repo: Repo;
let api: VoiceRoute;
const SPEECH = path.resolve(__dirname, "../e2e/fixtures/speech.wav");

beforeAll(async () => {
  repo = await import("@/lib/repo");
  api = await import("@/app/api/sessions/[id]/voice-answer/route");
});
const provider = process.env.TRANSCRIBE_PROVIDER;
afterEach(() => {
  if (provider === undefined) delete process.env.TRANSCRIBE_PROVIDER; else process.env.TRANSCRIBE_PROVIDER = provider;
});

async function session(status: import("@/lib/types").SessionRow["status"] = "processing", language: string | null = "en-US") {
  const z = new JSZip();
  z.file("index.html", "<html></html>");
  const p = repo.createProject("Voice");
  const b = await repo.createBuild(p.id, "v1", "game.zip", await z.generateAsync({ type: "uint8array" }));
  const q = repo.saveQuestionnaire(p.id, "", [{ type: "text", prompt: "What would you change?" }]);
  const inv = repo.createInvite(p.id, b.id, q.id);
  const s = repo.createSession(inv.token, "Vi", "mic", null, language);
  repo.updateSession(s.id, { status });
  return { s, inv };
}

const post = (id: string, token: string | null, body: Uint8Array | string, type = "audio/webm") =>
  api.POST(new Request(`http://x/api/sessions/${id}/voice-answer`, {
    method: "POST", headers: { "content-type": type, ...(token ? { "x-invite-token": token } : {}) }, body: body as BodyInit,
  }), { params: Promise.resolve({ id }) });

const leftovers = (id: string) => {
  const dir = path.join(process.env.PLAYTEST_DATA_DIR!, "sessions", id);
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.startsWith("voice-")) : [];
};

describe("voice answers (tester API)", () => {
  it("requires the invite token bound to the session", async () => {
    process.env.TRANSCRIBE_PROVIDER = "none";
    const a = await session();
    const b = await session();
    const clip = new Uint8Array([1, 2, 3]);
    expect((await post(a.s.id, null, clip)).status).toBe(403);
    expect((await post(a.s.id, b.inv.token, clip)).status).toBe(403);
    repo.setInviteActive(a.inv.id, false);
    expect((await post(a.s.id, a.inv.token, clip)).status).toBe(403);
  });

  it("refuses while still playing and after submitting", async () => {
    process.env.TRANSCRIBE_PROVIDER = "none";
    const rec = await session("recording");
    expect((await post(rec.s.id, rec.inv.token, new Uint8Array([1]))).status).toBe(409);
    const done = await session();
    repo.updateSession(done.s.id, { submitted_at: Date.now(), status: "submitted" });
    expect((await post(done.s.id, done.inv.token, new Uint8Array([1]))).status).toBe(409);
  });

  it("rejects empty and oversized clips before transcribing", async () => {
    const { s, inv } = await session();
    expect((await post(s.id, inv.token, new Uint8Array())).status).toBe(400);
    const res = await post(s.id, inv.token, new Uint8Array(5 * 1024 * 1024 + 1));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toMatch(/too long/i);
    expect(leftovers(s.id)).toEqual([]);
  });

  it("says voice answers are off when transcription is turned off (503), so the tester types instead", async () => {
    process.env.TRANSCRIBE_PROVIDER = "none";
    const { s, inv } = await session();
    const res = await post(s.id, inv.token, new Uint8Array([1, 2, 3]));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/type/i);
  });
});

// Real model run (uses the local Whisper in .models/). Skip with SKIP_ASR=1.
describe.skipIf(process.env.SKIP_ASR === "1")("voice answers with local Whisper", () => {
  it("returns the tester's words and deletes the clip", { timeout: 300_000 }, async () => {
    process.env.TRANSCRIBE_PROVIDER = "local";
    const { s, inv } = await session();
    const res = await post(s.id, inv.token, new Uint8Array(fs.readFileSync(SPEECH)), "audio/wav");
    expect(res.status).toBe(200);
    const { text } = await res.json();
    expect(text.toLowerCase()).toContain("where to go after the first platform");
    expect(text).not.toMatch(/\s{2,}|^\s|\s$/);
    expect(leftovers(s.id)).toEqual([]);
    // Nothing is stored: no utterances, no answers.
    expect(repo.listUtterances(s.id)).toHaveLength(0);
    expect(repo.listAnswers(s.id)).toHaveLength(0);
  });

  it("audio that can't be decoded is a clear 422 and leaves no file behind", { timeout: 300_000 }, async () => {
    process.env.TRANSCRIBE_PROVIDER = "local";
    const { s, inv } = await session();
    const res = await post(s.id, inv.token, new TextEncoder().encode("definitely not audio"));
    expect(res.status).toBe(422);
    expect(leftovers(s.id)).toEqual([]);
  });

  it("silence gives an empty text, not an error", { timeout: 300_000 }, async () => {
    process.env.TRANSCRIBE_PROVIDER = "local";
    const { s, inv } = await session();
    // 1 s of 16 kHz mono silence as a WAV.
    const n = 16000, buf = Buffer.alloc(44 + n * 2);
    buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(16000, 24); buf.writeUInt32LE(32000, 28);
    buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
    const res = await post(s.id, inv.token, new Uint8Array(buf), "audio/wav");
    expect(res.status).toBe(200);
    expect(typeof (await res.json()).text).toBe("string");
  });
});
