import { describe, expect, it } from "vitest";
import { creatorToken, isPublicPath, safeNext, sameString } from "@/lib/creator-auth";

const pub = (path: string, method = "GET") => {
  const u = new URL(path, "http://x");
  return isPublicPath(u.pathname, method, u.searchParams);
};

describe("creator password gate", () => {
  it("lets testers through: invite page, game files, their session APIs", () => {
    expect(pub("/t/abc")).toBe(true);
    expect(pub("/t/abc/survey/ses_1")).toBe(true);
    expect(pub("/g/abc/index.html")).toBe(true);
    expect(pub("/api/sessions", "POST")).toBe(true);
    for (const p of ["answers", "comments", "complete", "recall-prompts", "recording-chunks"]) expect(pub(`/api/sessions/ses_1/${p}`, "POST")).toBe(true);
    expect(pub("/api/sessions/ses_1/voice-answer", "POST")).toBe(true);
    for (const m of ["GET", "PUT", "DELETE"]) expect(pub("/api/sessions/ses_1/pins", m), `pins ${m}`).toBe(true); // frame pins (#72)
    expect(pub("/api/sessions/ses_1/recording?t=tok")).toBe(true);
    expect(pub("/api/sessions/ses_1/thumbnail?ms=0&t=tok")).toBe(true);
    expect(pub("/login")).toBe(true);
    expect(pub("/api/auth/login", "POST")).toBe(true);
  });

  it("lets anyone open the contact card and its QR code (scanned at demos, no login)", () => {
    expect(pub("/contact")).toBe(true);
    expect(pub("/contact-qr.svg")).toBe(true);
    expect(pub("/contact/anything")).toBe(false);
  });

  it("serves the public homepage to everyone, and only the exact path", () => {
    expect(pub("/")).toBe(true);
    expect(pub("/?ref=x")).toBe(true);
    expect(pub("/", "HEAD")).toBe(true); // link previews and uptime checks
    expect(pub("/", "POST")).toBe(false);
    expect(pub("/projects")).toBe(false);
    expect(pub("/join?link=x")).toBe(true); // the homepage join box
    expect(pub("/join", "POST")).toBe(false);
  });

  it("keeps creator pages and APIs behind the password, new routes included", () => {
    for (const p of ["/projects", "/projects/p1", "/sessions/ses_1", "/api/projects", "/api/projects/p1/builds", "/api/projects/p1/insights", "/api/projects/p1/insights/decision", "/api/invites/i1", "/api/sessions/ses_1/export", "/api/something-new"]) {
      expect(pub(p), p).toBe(false);
    }
    expect(pub("/api/sessions/ses_1", "DELETE")).toBe(false);
    expect(pub("/api/sessions", "GET")).toBe(false);
    expect(pub("/api/sessions/ses_1/recording")).toBe(false); // creator replay without a tester token
    expect(pub("/api/sessions/ses_1/answers/extra", "POST")).toBe(false);
  });

  it("stores a hash, not the password, and compares exactly", async () => {
    const t = await creatorToken("hunter2");
    expect(t).toMatch(/^[0-9a-f]{64}$/);
    expect(t).not.toContain("hunter2");
    expect(sameString(t, await creatorToken("hunter2"))).toBe(true);
    expect(sameString(t, await creatorToken("hunter3"))).toBe(false);
    expect(sameString("ab", "abc")).toBe(false);
  });

  it("redirects after login only to same-site paths", () => {
    expect(safeNext("/projects/p1?x=1")).toBe("/projects/p1?x=1");
    expect(safeNext("//evil.example")).toBe("/projects");
    expect(safeNext("/\\evil.example")).toBe("/projects");
    expect(safeNext("https://evil.example")).toBe("/projects");
    expect(safeNext(null)).toBe("/projects"); // after login a creator lands on their games, not the homepage
  });
});
