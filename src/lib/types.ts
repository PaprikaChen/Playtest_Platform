export type QuestionType = "text" | "rating";

export interface Question {
  id: string;
  type: QuestionType;
  prompt: string;
}

export interface Utterance {
  id: string;
  session_id: string;
  source: "typed" | "voice" | "voice-live";
  text: string;
  start_ms: number;
  end_ms: number;
}

export interface RecallPrompt {
  id: string;
  session_id: string;
  question_id: string;
  utterance_id: string;
  hint: string;
  /** AI-generated restatement of the utterance; "" when the provider produces none (mock, old sessions). */
  summary: string;
  replay_start_ms: number;
  replay_end_ms: number;
  state: "shown" | "inserted" | "dismissed";
  /** What the tester inserted into their answer: their own quote or the AI wording. Kept after a later dismiss. */
  inserted_as: "quote" | "summary" | null;
  /** JSON array of other question ids this comment also relates to (its card shows only under question_id). */
  also_json: string;
  /** 1 once the tester clicked "Help me put this in words" (the AI wording is shown on request only). */
  summary_revealed: number;
}

export interface SessionRow {
  id: string;
  invite_id: string;
  project_id: string;
  build_id: string;
  questionnaire_id: string;
  tester_name: string;
  capture_mode: string;
  language: string | null;
  status: "recording" | "processing" | "ready" | "failed" | "submitted" | "abandoned";
  transcript_status: string;
  prompts_status: string;
  processing_error: string | null;
  ai_provider: string | null;
  recording_mime: string | null;
  recording_bytes: number | null;
  duration_ms: number | null;
  consent_at: number;
  /** Last typed comment or live caption; with chunk uploads, what keeps a session from counting as abandoned. */
  last_activity_at: number | null;
  ended_at: number | null;
  submitted_at: number | null;
  completed_at: number | null;
  prompts_ready_at: number | null;
  /** Model-chosen "Other things you mentioned" groups (JSON string[][]); null = length-rule fallback (#48). */
  other_groups_json: string | null;
  /** Stage timings (issue #45): when each stage started and how long it took; they feed the reminder estimate. */
  transcript_started_at: number | null;
  transcript_ms: number | null;
  prompts_started_at: number | null;
  prompts_ms: number | null;
  created_at: number;
}

/**
 * Languages a tester can declare they will speak (consent-page picker).
 * The whole chain follows the choice: Whisper transcription (`whisper` is the
 * name local Whisper expects) and the recall hints + summaries.
 */
export const SPOKEN_LANGUAGES = [
  { code: "en", label: "English", whisper: "english" },
  { code: "zh", label: "中文", whisper: "chinese" },
  { code: "es", label: "Español", whisper: "spanish" },
  { code: "fr", label: "Français", whisper: "french" },
  { code: "de", label: "Deutsch", whisper: "german" },
  { code: "ja", label: "日本語", whisper: "japanese" },
  { code: "ko", label: "한국어", whisper: "korean" },
] as const;

export const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
/** A session still "recording" with no uploads for this long is treated as abandoned. */
export const STALE_RECORDING_MS = 30 * 60 * 1000;
export const REPLAY_BEFORE_MS = 5000;
export const REPLAY_AFTER_MS = 5000;

// ---------- Insights tab (issue #27); built in repo.ts, shown by a client component ----------
export interface InsightQuote {
  utterance_id: string; session_id: string; tester_name: string; session_status: string; source: Utterance["source"];
  text: string; start_ms: number; end_ms: number; replay_start_ms: number; replay_end_ms: number;
  has_recording: boolean; audio_only: boolean;
}
export interface InsightDecision { id: string; label: string; text: string; updated_at: number }
export interface InsightTopic { index: number; label: string; testers: number; quotes: InsightQuote[]; decision: InsightDecision | null }
export interface InsightsView {
  buildId: string;
  run: { id: string; provider: string; model: string | null; error: string | null; created_at: number } | null;
  testers: number; comments: number; newComments: number; newTesters: number;
  /** Most testers first; the page shows the first three as "Most mentioned". */
  topics: InsightTopic[];
  /** Comments in no topic, including ones added since the last grouping. */
  ungrouped: InsightQuote[];
  /** Decisions whose topic is gone after a regroup: kept, never silently lost. */
  earlierDecisions: InsightDecision[];
}

/** "Point at the frame" (#57): where a tester pointed on a recall card's paused replay. */
export interface FramePin {
  id: string;
  session_id: string;
  prompt_id: string;
  question_id: string;
  utterance_id: string;
  /** Recording time of the frame the tester pointed at. */
  at_ms: number;
  /** % of the video picture (0–100), letterboxing excluded. */
  x_pct: number;
  y_pct: number;
  created_at: number;
  updated_at: number;
}
