import { HttpError, requireTesterSession } from "@/lib/repo";
import { json, route, testerToken } from "@/lib/http";
import { transcribeVoiceAnswer, VOICE_MAX_BYTES } from "@/lib/voice-answer";

type Ctx = { params: Promise<{ id: string }> };

/** Body: the raw audio clip. Returns { text } for the tester to edit; the questionnaire never waits on this. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const s = requireTesterSession(id, testerToken(req));
  if (Number(req.headers.get("content-length") ?? 0) > VOICE_MAX_BYTES) throw new HttpError(413, "That recording is too long. Keep voice answers under a minute.");
  return json(await transcribeVoiceAnswer(s, new Uint8Array(await req.arrayBuffer())));
});
