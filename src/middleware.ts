import { NextResponse, type NextRequest } from "next/server";
import { CREATOR_COOKIE, creatorPassword, creatorToken, isPublicPath, sameString } from "@/lib/creator-auth";

/** Creator pages need the shared password when CREATOR_PASSWORD is set (see lib/creator-auth.ts). */
export async function middleware(req: NextRequest) {
  const password = creatorPassword();
  if (!password) return NextResponse.next();
  const { pathname, searchParams } = req.nextUrl;
  if (isPublicPath(pathname, req.method, searchParams)) return NextResponse.next();

  const cookie = req.cookies.get(CREATOR_COOKIE)?.value ?? "";
  if (cookie && sameString(cookie, await creatorToken(password))) return NextResponse.next();

  if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Creator login required." }, { status: 401 });
  const login = req.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  login.searchParams.set("next", pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  // Static build assets never need the check.
  matcher: ["/((?!_next/static|_next/image).*)"],
};
