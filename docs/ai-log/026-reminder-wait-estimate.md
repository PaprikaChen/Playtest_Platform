---
id: 026
date: 2026-12-04
issue: 45
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [bf3836e]
outcome: accepted
human_corrections: 0
caught_by: []
---
## Requirement
Issue #45: while reminders are pending, show the stage (transcribing → matching) and an estimated time left that
counts down and never shows 0 or a negative; base it on recording length and a measured speed; reuse the small
waiting animation; say the tester can answer now; unit test the estimate.

## Prompt (verbatim)
"Start #45"

## What the AI did
- Sessions now record start time and duration of transcription and matching. `measuredSpeeds()` = median of the
  last 10 real samples on this server (transcription time / recording time for recordings ≥ 30 s; one real recall
  call). Defaults until there is history come from earlier measurements: 0.09 (log 023: 3:00 → 17.7 s, 30:00 → 159 s
  on a production build with local Whisper) and 15 s (Haiku, 6–17 s in the #48 checks).
- `estimateReminders` / `formatRemaining` (pure), `status.estimate` in `GET /recall-prompts`, a survey banner with the
  hop animation, the stage steps and a local countdown between polls.

## Validation
- `npm run check` 67/67 (estimate, rounding, median, recorded timings, measured speeds, migration); full `npm run e2e`
  16/16. The transition test fakes one "still transcribing" response to check the banner, then the real done text.
- Browser pane, dev server, real Haiku, comments-only: the banner showed "about 20 s" for the matching stage,
  then switched to the done text. The call took 3.0 s and was saved as this server's first recall sample.

## Not verified
- The transcribing stage with a real recording in the browser (only through the faked E2E response).
- The recall median ignores how many comments a session has; long sessions may take longer than it predicts.

## Lesson
A speed figure measured on the same server and updated per session beats a constant tuned to one laptop. The
constant stays only as the cold-start default, with its source written next to it.
