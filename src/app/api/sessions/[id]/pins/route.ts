import { json, readJson, route, testerToken } from "@/lib/http";
import { listPins, removePin, requireTesterSession, setPin } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

/** The tester's frame pins (#57). Pins are optional extras: the survey never waits on these requests. */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  requireTesterSession(id, testerToken(req));
  return json({ pins: listPins(id) });
});

/** { promptId, atMs, x, y }: place or move the one pin on that recall card. */
export const PUT = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  requireTesterSession(id, testerToken(req));
  const body = await readJson(req);
  return json({ pin: setPin(id, String(body.promptId ?? ""), { atMs: body.atMs, x: body.x, y: body.y }) });
});

/** { promptId }: remove the pin on that card ("Remove the marker"). */
export const DELETE = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  requireTesterSession(id, testerToken(req));
  const body = await readJson(req);
  removePin(id, String(body.promptId ?? ""));
  return json({ ok: true });
});
