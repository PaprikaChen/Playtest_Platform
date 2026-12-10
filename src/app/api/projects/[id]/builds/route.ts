import { json, route } from "@/lib/http";
import { createBuild, HttpError, listBuilds } from "@/lib/repo";
import { ZIP_LIMITS } from "@/lib/zip";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (_req: Request, { params }: Ctx) => json({ builds: listBuilds((await params).id) }));

export const POST = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  // An upload over the proxy's body limit arrives cut off, and a non-form body can't be parsed: say so instead of a 500.
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > ZIP_LIMITS.maxZipBytes + 1024 * 1024) throw new HttpError(413, "ZIP is larger than 100 MB.");
  const form = await req.formData().catch(() => {
    throw new HttpError(400, "Couldn't read the upload. Attach a ZIP file (up to 100 MB) and try again.");
  });
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a ZIP file as 'file'.");
  if (!/\.zip$/i.test(file.name)) throw new HttpError(422, "Upload a .zip web build.");
  const build = await createBuild(id, String(form.get("label") ?? ""), file.name, new Uint8Array(await file.arrayBuffer()));
  return json({ build }, 201);
});
