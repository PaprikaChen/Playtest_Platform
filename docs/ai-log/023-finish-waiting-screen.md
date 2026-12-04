---
id: 023
date: 2026-12-03
issue: 44
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [6ab0f1d]
outcome: accepted
human_corrections: 0
caught_by: [browser-test]
---
## Requirement
Issue #44 (from Paprika's hand playtest): no frozen page or empty "0 of 0 answered" shell between Finish and the
questions; a waiting screen with steps and a built-in game-style animation (asset option B); clear error + retry;
375 px; reduced motion; production timings for a ~3 and ~30 min recording; E2E coverage.

## Prompt (translated from Chinese)
"In person, start #44" (after choosing an in-person pilot, which made #44 the first thing to do).

## What the AI did
- `WaitingScreen` component (steps, SVG/CSS hopping block + coins, animation only under `no-preference` motion),
  shown over the play view from Finish until the questionnaire page replaces it. Errors (incl. the 403 message and a
  network error that previously left the button stuck) show in it with Retry / Back to the game.
- Survey page renders questions and saved drafts on the server, so the shell is never empty.
- Measured recording assembly before deciding to move it off the request path: not needed (see Validation).

## Validation
- `npm run check` 48/48; typecheck; lint. `npm run e2e` 16 tests: a new transition test (holds `/recall-prompts`) and
  the 403 test through the waiting screen pass.
- First full E2E run: **2 failures** in `races.spec.ts` (reload right after an edit lost the edit). Cause: the
  server-rendered drafts can be older than the reload's keepalive save. Fix: the first poll still replaces them unless
  the tester has typed. Re-run of races + edge-cases: 15/15.
- Assembly benchmark (81 MB / 30:43 webm split into 369 chunks): read + ffmpeg remux + write ≈ 0.8 s.
- Production build (`next build && next start`, fixture recall), real screen+mic sessions via Playwright:
  - 3 min (11 MB): waiting screen 52 ms, `/complete` 240 ms, questions visible 290 ms, reminders 17.7 s.
  - 30 min (111 MB): waiting screen 74 ms, `/complete` 1.18 s, questions visible 1.27 s, reminders 159 s.
- Browser pane: desktop and 375 px, error state, Retry → questionnaire.

## Not verified
- Reduced motion checked by code only (the pane cannot emulate `prefers-reduced-motion`).
- Reminders for a 30 min session take ~2.6 min (local Whisper); that wait is #45.

## Lesson
Server-rendering data the client also autosaves needs a rule for "which copy wins"; the existing reload race tests
caught the stale copy on the first run.
