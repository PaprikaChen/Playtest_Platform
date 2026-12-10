import { json, route, testerToken, readJson } from "@/lib/http";
import { assembleRecording, processSession } from "@/lib/processing";
import { getSession, requireTesterSession, updateSession } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };
const MAX_CHUNKS = 100_001; // seq 0…100000, see recording-chunks

// Idempotent: calling twice returns the current processing status.
export const POST = route(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const s = requireTesterSession(id, testerToken(req));
  if (s.status !== "recording") return json({ status: s.status, alreadyCompleted: true });

  const body = await readJson(req);
  // Chunk seqs are capped at 100000 on upload, so a larger count is bogus; clamping keeps one request from stalling the server.
  const chunkCount = Math.min(MAX_CHUNKS, Math.max(0, Math.floor(Number(body.chunkCount) || 0)));
  const { bytes, missing } = await assembleRecording(id, chunkCount, Math.round(Number(body.durationMs) || 0));
  updateSession(id, {
    status: "processing",
    ended_at: Date.now(),
    duration_ms: Math.round(Number(body.durationMs) || 0),
    recording_mime: bytes ? String(body.mime ?? "video/webm") : null,
    recording_bytes: bytes || null,
    processing_error: missing.length ? `Missing ${missing.length} recording chunk(s): ${missing.slice(0, 10).join(", ")}` : null,
  });
  // Fire and forget: the questionnaire polls for prompts and works without them.
  void processSession(id);
  return json({ status: getSession(id)!.status, missingCount: missing.length, missingChunks: missing.slice(0, 10) }, 202);
});
