import { json, readJson, route } from "@/lib/http";
import { getInsights, HttpError, regroupInsights } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

/** Creator-only (middleware): topics across every session of one build (issue #27). */
export const GET = route(async (req: Request, { params }: Ctx) => {
  const build = new URL(req.url).searchParams.get("build");
  if (!build) throw new HttpError(400, "build is required.");
  return json(getInsights((await params).id, build));
});

/** Regroup now: one model call for the whole build, or the keyword fallback. */
export const POST = route(async (req: Request, { params }: Ctx) => {
  const body = await readJson(req);
  if (typeof body.buildId !== "string") throw new HttpError(400, "buildId is required.");
  return json(await regroupInsights((await params).id, body.buildId));
});
