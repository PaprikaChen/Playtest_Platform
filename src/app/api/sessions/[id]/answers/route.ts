import { json, route, testerToken, readJson } from "@/lib/http";
import { HttpError, requireTesterSession, saveAnswer, updateSession } from "@/lib/repo";
import { tx } from "@/lib/db";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const s = requireTesterSession(id, testerToken(req));
  if (s.status === "recording") throw new HttpError(409, "Finish the play session first.");
  if (s.submitted_at) throw new HttpError(409, "Questionnaire already submitted.");
  const body = await readJson(req);
  // Non-object items are skipped and non-string text is treated as empty, instead of a 500 or "[object Object]".
  const answers = (Array.isArray(body.answers) ? body.answers : []).filter((a: unknown): a is Record<string, unknown> => typeof a === "object" && a !== null);
  tx(() => {
    for (const a of answers) {
      saveAnswer(id, String(a.questionId), typeof a.text === "string" ? a.text : "", a.rating == null ? null : Number(a.rating),
        Array.isArray(a.promptIds) ? a.promptIds.map(String) : []);
    }
  });
  if (body.submit) updateSession(id, { submitted_at: Date.now(), status: "submitted" });
  return json({ ok: true, saved: answers.length, submitted: Boolean(body.submit) });
});
