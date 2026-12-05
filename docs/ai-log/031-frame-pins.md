---
id: 031
date: 2026-12-04
issue: 57
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [289ca3e, 943ed0d, 84908c1, 00da847]
outcome: accepted
human_corrections: 0
caught_by: [browser-test, review]
---
## Requirement
Issue #57: while replaying a recall card's 10 s clip, a tester can click/tap/key the paused frame to drop a pin ("this is
what I meant"), storing recording time, x/y % of the picture, question_id and utterance_id; pins can be removed; the
developer review shows them on the video at their time with the tester's quote from `utterances`. Submission never
depends on pins; tester endpoints need the invite token; pins go with the session (retention).

## Prompt (faithful summary, from the coordinating session; the user writes in Chinese)
"Build 'point at the frame' (slice C of the premium pass) following CLAUDE.md: issue + board, design review first,
failing tests first, a `db.ts` table in sync with the Supabase plan, access through `repo.ts`, check + E2E with 1440/375
screenshots, AI log, commit locally, push only when told."

## What the AI did
Created #57 and put it In Progress; worked in a separate worktree so the shared checkout's branch stayed put. Showed the
design and asked three questions (pin colour, pins per card, other-moment rows); the human chose amber as on the design
canvas, one pin per card, recall cards only. Wrote `tests/pins.test.ts` and `tests/frame.test.ts` first (failing), then:
`frame_pins` table (cascades from session/card/utterance), `setPin/removePin/listPins/listPinsForReview` (question and
utterance taken from the stored card; x/y and time clamped; 409 while recording or after submit), `/api/sessions/[id]/pins`,
letterbox-aware geometry in `src/lib/frame.ts`, a pinnable `ClipPlayer` (one button across states so keyboard focus
survives play→pause→point), a background-saving `usePins` hook (serialised per card, latest state wins), and review
overlay + timeline markers + "Pointed at" list. Export gains `frame_pins.json`; `E2E_PORT` lets worktrees run E2E in parallel.

## Validation
- `npm run check`: lint, typecheck, 92/92 unit tests (18 new).
- `E2E_PORT=3157 npm run e2e`: 16/16. The main flow places, moves (same id), nudges, deletes and re-places a pin by mouse
  and keyboard, survives a reload, taps one on a 375 px touch context, then sees it on the review with the verbatim quote.
- Looked at `e2e-4b-frame-pin`, `e2e-4c-frame-pin-375`, `e2e-6-review-pin`, `e2e-6b-review-pin-375`: the review label
  was clipped at 375 px, fixed by sizing it to the room beside the pin.
- Not verified: real (non-fake) touch devices; screen-reader announcements beyond the aria-live text.

## CI follow-up
CI's e2e failed on the PR: the runner was slow enough that `play()` had not resolved when the test clicked to pause, so
the click restarted the clip. That was a real race a slow-network tester would hit too. Fixed with a `loading` state
that ignores clicks (spinner, "Loading clip…") and treats a pause-time `AbortError` as paused; the E2E now delays the
recording 1.5 s and double-clicks. Passed 3/3 locally (caught by browser-test in CI).

## Human correction / what we learned
No corrections. The first E2E failure was a test bug: a role+name locator re-resolved to another card once the clip's
label changed to "Pause clip". Lesson: elements whose accessible name changes with state need a stable test id.
