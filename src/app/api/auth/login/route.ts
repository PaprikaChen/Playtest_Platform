import { NextResponse } from "next/server";
import { CREATOR_COOKIE, CREATOR_COOKIE_MAX_AGE, creatorPassword, creatorToken, safeNext, sameString } from "@/lib/creator-auth";

const redirect = (location: string) => new NextResponse(null, { status: 303, headers: { location } });

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const next = safeNext(form?.get("next"));
  const password = creatorPassword();
  const given = String(form?.get("password") ?? "");
  if (!password || !sameString(await creatorToken(given), await creatorToken(password))) {
    await new Promise((r) => setTimeout(r, 1000)); // slows down guessing
    return redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }
  const res = redirect(next);
  res.cookies.set(CREATOR_COOKIE, await creatorToken(password), {
    httpOnly: true,
    sameSite: "lax",
    secure: req.headers.get("x-forwarded-proto") === "https" || new URL(req.url).protocol === "https:",
    path: "/",
    maxAge: CREATOR_COOKIE_MAX_AGE,
  });
  return res;
}
