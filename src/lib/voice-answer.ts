import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { configuredTranscriber, transcribeRecording } from "./ai/transcribe";
import { sessionDir } from "./paths";
import { HttpError } from "./repo";
import type { SessionRow } from "./types";

/** A voice answer is a short clip: 60 s of Opus is well under 1 MB, so 5 MB leaves room for other codecs. */
export const VOICE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * "Hold to answer by voice" (#59): transcribe one short clip of the tester answering a question and return the text.
 * The caller has checked the invite token. Nothing is stored: the clip is deleted as soon as it is transcribed, and
 * the text only goes back to the tester's answer box, where they can edit it (it is their own speech, not model text).
 */
export async function transcribeVoiceAnswer(s: SessionRow, audio: Uint8Array): Promise<{ text: string }> {
  if (s.status === "recording") throw new HttpError(409, "Finish the play session first.");
  if (s.submitted_at) throw new HttpError(409, "Questionnaire already submitted.");
  if (!audio.byteLength) throw new HttpError(400, "The recording was empty. Hold the button while you speak.");
  if (audio.byteLength > VOICE_MAX_BYTES) throw new HttpError(413, "That recording is too long. Keep voice answers under a minute.");
  if (configuredTranscriber() === "none") throw new HttpError(503, "Voice answers aren't available here. Please type your answer.");

  const dir = sessionDir(s.id);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `voice-${crypto.randomBytes(6).toString("hex")}.audio`);
  fs.writeFileSync(file, audio);
  try {
    const r = await transcribeRecording(file, s.language).catch((e) => {
      console.error("voice answer transcription failed:", e);
      throw new HttpError(422, "Couldn't make out the recording. Try again, or type your answer.");
    });
    return { text: r.segments.map((x) => x.text.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim() };
  } finally {
    fs.rmSync(file, { force: true });
  }
}
