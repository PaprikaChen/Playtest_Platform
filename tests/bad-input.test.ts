import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";

// Isolated data dir per test run; must be set before the db module loads.
process.env.PLAYTEST_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "playtest-badinput-"));
delete process.env.GEMINI_API_KEY;
delete process.env.RECALL_PROVIDER;

type Repo = typeof import("@/lib/repo");
let repo: Repo;
let builds: typeof import("@/app/api/projects/[id]/builds/route");
let questionnaires: typeof import("@/app/api/projects/[id]/questionnaires/route");
let answers: typeof import("@/app/api/sessions/[id]/answers/route");
let comments: typeof import("@/app/api/sessions/[id]/comments/route");
let complete: typeof import("@/app/api/sessions/[id]/complete/route");

beforeAll(async () => {
  repo = await import("@/lib/repo");
  builds = await import("@/app/api/projects/[id]/builds/route");
  questionnaires = await import("@/app/api/projects/[id]/questionnaires/route");
  answers = await import("@/app/api/sessions/[id]/answers/route");
  comments = await import("@/app/api/sessions/[id]/comments/route");
  complete = await import("@/app/api/sessions/[id]/complete/route");
});

const zip = async (files: Record<string, string>) => {
  const z = new JSZip();
  for (const [k, v] of Object.entries(files)) z.file(k, v);
  return z.generateAsync({ type: "uint8array" });
};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const req = (url: string, init: RequestInit) => new Request(`http://x${url}`, init);
const jsonReq = (url: string, token: string, body: unknown) =>
  req(url, { method: "POST", headers: { "content-type": "application/json", "x-invite-token": token }, body: JSON.stringify(body) });

async function session() {
  const p = repo.createProject("Bad input");
  const b = await repo.createBuild(p.id, "v1", "game.zip", await zip({ "index.html": "<html></html>" }));
  const q = repo.saveQuestionnaire(p.id, "", [{ type: "text", prompt: "What happened?" }]);
  const inv = repo.createInvite(p.id, b.id, q.id);
  return { p, q, inv, s: repo.createSession(inv.token, "Bo", "comments-only", null) };
}

describe("bad input gets a 4xx with a clear message, never a 500", () => {
  it("build upload: missing or unreadable form body → 400", async () => {
    const p = repo.createProject("Upload");
    const res = await builds.POST(req(`/api/projects/${p.id}/builds`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), ctx(p.id));
    expect(res.status).toBe(400);
  });

  it("build upload: a damaged ZIP → 422", async () => {
    const p = repo.createProject("Corrupt");
    const z = new JSZip();
    z.file("index.html", "<html>" + Array.from({ length: 400 }, (_, i) => `<p>line ${i * 7919 % 1000}</p>`).join("") + "</html>");
    const bad = await z.generateAsync({ type: "uint8array", compression: "DEFLATE" });
    for (let i = 50; i < 120; i++) bad[i] ^= 0xa5; // garble the deflate stream, keep the central directory readable
    await expect(repo.createBuild(p.id, "", "bad.zip", bad)).rejects.toMatchObject({ status: 422 });
  });

  it("build upload: a file and a folder with the same name → 422, nothing left behind", async () => {
    const p = repo.createProject("Collide");
    const data = await zip({ "index.html": "<html></html>", a: "file", "a/b.txt": "inside" });
    await expect(repo.createBuild(p.id, "", "c.zip", data)).rejects.toMatchObject({ status: 422 });
    expect(repo.listBuilds(p.id)).toHaveLength(0);
  });

  it("questionnaire: null items → 400 or ignored, not 500", async () => {
    const p = repo.createProject("Q");
    const res = await questionnaires.POST(req(`/api/projects/${p.id}/questionnaires`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ questions: [null, { prompt: "Fine?" }] }) }), ctx(p.id));
    expect(res.status).toBe(201);
    expect((await res.json()).questionnaire.questions).toHaveLength(1);
  });

  it("answers and comments: null items are skipped; non-string text is not stored as [object Object]", async () => {
    const { s, inv, q } = await session();
    let res = await comments.POST(jsonReq(`/api/sessions/${s.id}/comments`, inv.token, { items: [null, { text: { a: 1 }, start_ms: 1 }, { text: "ok", start_ms: 2 }] }), ctx(s.id));
    expect(res.status).toBe(200);
    expect(repo.listUtterances(s.id).map((u) => u.text)).toEqual(["ok"]);
    repo.updateSession(s.id, { status: "processing" });
    res = await answers.POST(jsonReq(`/api/sessions/${s.id}/answers`, inv.token, { answers: [null, { questionId: q.questions[0].id, text: { a: 1 } }] }), ctx(s.id));
    expect(res.status).toBe(200);
    expect(JSON.stringify(repo.listAnswers(s.id))).not.toContain("[object Object]");
  });

  it("complete: a huge chunkCount is clamped and the response stays small", async () => {
    const { s, inv } = await session();
    const res = await complete.POST(jsonReq(`/api/sessions/${s.id}/complete`, inv.token, { chunkCount: 100_000_000, durationMs: 1000 }), ctx(s.id));
    expect(res.status).toBe(202);
    const body = await res.json();
    expect(body.missingChunks.length).toBeLessThanOrEqual(10);
  });
});
