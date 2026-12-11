/**
 * Shared-password gate for creator pages (minimal stand-in for #18 until real accounts exist).
 * Off unless CREATOR_PASSWORD is set, so local dev and the tests behave as before.
 * Testers never need it: their pages and APIs carry the invite token instead.
 * Edge-safe (Web Crypto only): used from middleware.ts.
 */

export const CREATOR_COOKIE = "creator_auth";
export const CREATOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function creatorPassword(): string {
  return process.env.CREATOR_PASSWORD ?? "";
}

/** Cookie value: a hash of the password, so the password itself is never stored in the browser. */
export async function creatorToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`playtest-creator:v1:${password}`);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Tester session APIs; each one checks the invite token itself (requireTesterSession). */
const TESTER_SESSION_API = /^\/api\/sessions\/[^/]+\/(answers|comments|complete|pins|recall-prompts|recording-chunks|voice-answer)$/;
/** Media APIs that check the invite token when ?t= is present; without it they serve creators. */
const TOKEN_MEDIA_API = /^\/api\/sessions\/[^/]+\/(recording|thumbnail)$/;

/**
 * Paths reachable without the creator password. Everything else is creator-only, so a route added later is
 * protected by default.
 */
export function isPublicPath(pathname: string, method: string, search: URLSearchParams): boolean {
  if ((pathname === "/" || pathname === "/join") && (method === "GET" || method === "HEAD")) return true; // public homepage and its join box
  if (pathname === "/login" || pathname === "/api/auth/login") return true;
  if (pathname === "/contact" || pathname === "/contact-qr.svg") return true; // team contact card, scanned at demos
  if (pathname.startsWith("/t/") || pathname.startsWith("/g/")) return true; // tester page, game files (token-gated)
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico") return true;
  if (pathname === "/api/sessions" && method === "POST") return true; // start a session with an invite token
  if (TESTER_SESSION_API.test(pathname)) return true;
  if (TOKEN_MEDIA_API.test(pathname) && method === "GET" && search.get("t")) return true;
  return false;
}

/** The creator dashboard (the list of games). `/` is the public homepage. */
export const DASHBOARD_PATH = "/projects";

/** Where to go after login: same-site paths only ("/x", not "//evil.example" or "/\evil.example"). */
export function safeNext(next: unknown): string {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") ? s : DASHBOARD_PATH;
}
