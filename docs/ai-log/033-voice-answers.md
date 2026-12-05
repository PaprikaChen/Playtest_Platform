---
id: 033
date: 2026-12-04
issue: 59
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [177468e, e381ec7, 7e96196, c660a2b]
outcome: accepted
human_corrections: 0
caught_by: [type-check, review, browser-test]
---
## Requirement
Issue #59: under each answer box a "Hold to answer by voice" button (mouse/touch hold, Enter twice by keyboard) records
a short clip; the server transcribes it and the text is appended to that answer for the tester to edit. Failures show a
message and never block typing or submitting; the endpoint is invite-token scoped; no audio is kept.

## Prompt (translated from Chinese, verbatim meaning)
"Turn on Auto-fix, and check whether the other conversation is working on D. Can you do E here? If it would affect it,
forget it; try not to have conflicts."

## What the AI did
Checked the linked sessions: D (#27 Insights) had a worktree with no changes yet; no session was building E. Proposed
the canvas design and asked two questions; the human chose server-side Whisper (not Web Speech) and text only (no stored
audio, no "spoken" flag, so no `db.ts`/`repo.ts` change to collide with D). Wrote `tests/voice-answer.test.ts` first, then
`src/lib/voice-answer.ts` (state checks, 5 MB limit, temp clip deleted in `finally`), the route, and a `VoiceAnswer`
component reusing `useMicLevel`, wired into `survey.tsx` with a functional append (the box may change while transcribing).
Branched from origin/main in its own worktree; `git merge-tree` with #58 is clean.

Follow-up (c660a2b, from the slice-E brief of the coordinating session (faithful summary): hide the button when the mic is
denied, keep the text and offer a retry on failure, handle double press): wrote three failing E2E cases first, then a
synchronous ref guard (a same-instant double press had opened a second mic stream that was never stopped), "Try again"
that resends the kept clip on network/5xx errors, and a page-wide "blocked" event (plus a remembered `denied` permission)
that hides every voice button. Renumbered this entry 032 → 033 because #27 (Insights) uses 032.

## Validation
- `npm run check`: lint, typecheck, 81/81 unit tests (7 new, incl. real Whisper on `speech.wav`, undecodable → 422, silence).
- `E2E_PORT=3159 npm run e2e`: 17/17; `e2e/voice-answer.spec.ts` passed 3 of 3 runs. It covers a short tap, a mouse hold,
  Enter twice, a touch hold at 375 px (CDP touch events), a failing transcription, and submitting afterwards.
- Screenshots `e2e-8*-voice-*` at 1440 and 375 px: Whisper wrote "I don't understand where to go after the first platform."
  into the box after the typed text; no horizontal scroll.
- After c660a2b: `npm run check` 81/81; full E2E 18/18 three runs in a row, voice spec 5 of 5. One earlier full run had
  1 failure (`toBeVisible`); its report was overwritten before the failing test could be identified, and it did not recur.
  Screenshot `e2e-8e-voice-denied.png`: no mic buttons, the message, typed text kept.
- Not verified: Safari/iOS (`audio/mp4` MediaRecorder path), a real phone's long-press behaviour.

## Human correction / what we learned
No corrections; one type error in the test helper caught by `tsc`. Lesson: append voice text with a functional state
update, because the tester can keep typing while a clip is being transcribed.
Second lesson: guard press handlers with a ref, not React state, or two events in one tick both get through.
