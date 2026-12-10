import { joinRedirect } from "@/lib/invite-link";

/**
 * The homepage "Invited to play?" box submits here (a plain GET form, so it works before hydration and without JS).
 * Only the link's format is checked; whether the invite is still active is the tester page's job (`/t/[token]`).
 */
export function GET(req: Request) {
  const link = new URL(req.url).searchParams.get("link");
  return new Response(null, { status: 303, headers: { location: joinRedirect(link) } });
}
