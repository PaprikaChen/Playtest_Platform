/**
 * Estimated wait for recall reminders (issue #45). Pure functions; the speed figures come from sessions this server
 * already processed (`measuredSpeeds` in repo.ts), with the defaults below until there is history.
 */

/**
 * Transcription time / recording time. Measured 2026-12-03 on a production build (`next start`, local Whisper,
 * Paprika's laptop): 3:00 recording → 17.7 s from Finish to reminders, 30:00 → 159 s (recall was the instant fixture,
 * so this is transcription). Both ≈ 0.09.
 */
export const DEFAULT_TRANSCRIBE_RATIO = 0.09;
/** One recall call with claude-haiku-5-5: 6–17 s for 8–23 comments (real-model checks for #48, 2026-12-04). */
export const DEFAULT_RECALL_MS = 15_000;
/** Placeholder matchers (mock / fixture) answer at once. */
export const PLACEHOLDER_RECALL_MS = 1_000;
/**
 * Every stage is estimated at 1.25× its measured speed, so it tends to finish a little early rather than late.
 * (1.5× on the first cloud test read as far too long once the speed sample itself was right.)
 */
export const ESTIMATE_MARGIN = 1.25;
/** Speed samples slower than real time are left out (cold start, model download, a server in trouble). */
export const MAX_TRANSCRIBE_RATIO = 1;
/** Transcription has a fixed cost even for a short recording (decoding, loading the model after a restart). */
export const MIN_TRANSCRIBE_MS = 20_000;

export type ReminderStage = "transcribing" | "matching";
/** `overdue`: the current stage has already run past its estimate (remainingMs is then 0). */
export interface ReminderEstimate { stage: ReminderStage; transcribes: boolean; remainingMs: number; overdue: boolean }

export interface EstimateInput {
  transcript: string; // transcript_status: pending | running | done | skipped | failed
  prompts: string; // prompts_status: pending | running | done | failed
  /** Whether a transcription step runs at all (there is a recording and a transcriber). */
  transcribes: boolean;
  durationMs: number;
  transcriptStartedAt: number | null;
  promptsStartedAt: number | null;
  now: number;
  transcribeRatio: number;
  recallMs: number;
}

/**
 * null once reminders are done or failed. Never negative. A stage that runs past its estimate is reported as
 * overdue with 0 left; the later stage is not added back on top, so the countdown never jumps up (it used to:
 * an overrun transcription made "about 10 s" go back to "about 20 s" on every poll).
 */
export function estimateReminders(i: EstimateInput): ReminderEstimate | null {
  if (["done", "failed"].includes(i.prompts)) return null;
  const recall = i.recallMs * ESTIMATE_MARGIN;
  const elapsed = (startedAt: number | null) => (startedAt == null ? 0 : Math.max(0, i.now - startedAt));
  const transcribing = i.transcribes && !["done", "skipped", "failed"].includes(i.transcript);
  if (transcribing) {
    const total = Math.max(MIN_TRANSCRIBE_MS, i.durationMs * i.transcribeRatio) * ESTIMATE_MARGIN;
    const left = total - elapsed(i.transcript === "running" ? i.transcriptStartedAt : null);
    return left > 0
      ? { stage: "transcribing", transcribes: true, remainingMs: left + recall, overdue: false }
      : { stage: "transcribing", transcribes: true, remainingMs: 0, overdue: true };
  }
  // A transcript that finished but the matcher hasn't started yet counts the whole matching step.
  const left = recall - elapsed(i.prompts === "running" ? i.promptsStartedAt : null);
  return { stage: "matching", transcribes: i.transcribes, remainingMs: Math.max(0, left), overdue: left <= 0 };
}

/** "about 3 min", "about 40 s", or, once the estimate has run out, a plain "taking longer" (never "0 s" or negative). */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "taking a little longer than expected…";
  if (ms < 60_000) return `about ${Math.max(10, Math.ceil(ms / 10_000) * 10)} s`;
  return `about ${Math.round(ms / 60_000)} min`;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
