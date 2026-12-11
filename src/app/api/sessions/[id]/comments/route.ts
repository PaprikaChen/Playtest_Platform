import { json, route, testerToken, readJson } from "@/lib/http";
import { addUtterances, HttpError, requireTesterSession, updateSession } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

// Typed comments and live captions, timestamped relative to recording start.
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const s = requireTesterSession(id, testerToken(req));
  if (s.status !== "recording") throw new HttpError(409, "Session already ended.");
  const body = await readJson(req);
  // Only objects with string text count; anything else is skipped instead of a 500 or a stored "[object Object]".
  const items = (Array.isArray(body.items) ? body.items : []).slice(0, 200)
    .filter((i: unknown): i is Record<string, unknown> => typeof i === "object" && i !== null && typeof (i as Record<string, unknown>).text === "string")
    .map((i: Record<string, unknown>) => ({
      source: i.source === "voice-live" ? ("voice-live" as const) : ("typed" as const),
      text: i.text as string,
      start_ms: Number(i.start_ms),
      end_ms: Number(i.end_ms ?? i.start_ms),
    }));
  addUtterances(id, items);
  // A comment is activity: comments-only sessions upload nothing else, and must not be closed as abandoned mid-play.
  updateSession(id, { last_activity_at: Date.now() });
  return json({ ok: true, added: items.length });
});
