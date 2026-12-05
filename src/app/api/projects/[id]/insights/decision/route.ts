import { json, readJson, route } from "@/lib/http";
import { HttpError, saveInsightDecision } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

/** Save the developer's "what we'll change" for one topic. Empty text clears it. */
export const PUT = route(async (req: Request, { params }: Ctx) => {
  const b = await readJson(req);
  if (typeof b.buildId !== "string" || typeof b.runId !== "string" || typeof b.topic !== "number" || typeof b.text !== "string") {
    throw new HttpError(400, "buildId, runId, topic and text are required.");
  }
  return json({ decision: saveInsightDecision((await params).id, b.buildId, b.runId, b.topic, b.text) });
});
