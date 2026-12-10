import { afterEach, describe, expect, it, vi } from "vitest";
import { requestJson } from "@/lib/request-json";

const respond = (status: number, body: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));

describe("requestJson: creator forms never hang on a failed request", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the JSON body on success", async () => {
    respond(201, JSON.stringify({ project: { id: "p1" } }));
    expect(await requestJson("/api/projects")).toEqual({ ok: true, body: { project: { id: "p1" } } });
  });

  it("passes the server's error message through", async () => {
    respond(422, JSON.stringify({ error: "No index.html found" }));
    expect(await requestJson("/x")).toEqual({ ok: false, error: "No index.html found" });
  });

  it("turns a network failure into a message instead of throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const r = await requestJson("/x");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/Couldn't reach the server/);
  });

  it("handles a non-JSON error page (proxy 502, 413)", async () => {
    respond(502, "<html>Bad gateway</html>");
    expect(await requestJson("/x")).toEqual({ ok: false, error: "Something went wrong (502). Please try again." });
    respond(413, "<html>Too large</html>");
    expect(await requestJson("/x")).toEqual({ ok: false, error: "That file is too large." });
  });

  it("treats a success without a JSON body as a failure", async () => {
    respond(200, "not json");
    expect((await requestJson("/x")).ok).toBe(false);
  });
});
