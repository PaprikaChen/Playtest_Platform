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

export type ReminderStage = "transcribing" | "matching";
export interface ReminderEstimate { stage: ReminderStage; transcribes: boolean; remainingMs: number }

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

/** null once reminders are done or failed. Never negative: a stage running long reports 0 ("almost done"). */
export function estimateReminders(i: EstimateInput): ReminderEstimate | null {
  if (["done", "failed"].includes(i.prompts)) return null;
  const left = (startedAt: number | null, total: number) => Math.max(0, total - (startedAt == null ? 0 : i.now - startedAt));
  const transcribing = i.transcribes && !["done", "skipped", "failed"].includes(i.transcript);
  if (transcribing) {
    return { stage: "transcribing", transcribes: true, remainingMs: left(i.transcriptStartedAt, i.durationMs * i.transcribeRatio) + i.recallMs };
  }
  // A transcript that finished but the matcher hasn't started yet counts the whole matching step.
  return { stage: "matching", transcribes: i.transcribes, remainingMs: left(i.prompts === "running" ? i.promptsStartedAt : null, i.recallMs) };
}

/** "about 3 min", "about 40 s", or "almost done…" once the estimate has run out (never "0 s" or negative). */
export function formatRemaining(ms: number): string {
  if (ms <= 0) return "almost done…";
  if (ms < 60_000) return `about ${Math.max(10, Math.ceil(ms / 10_000) * 10)} s`;
  return `about ${Math.round(ms / 60_000)} min`;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
