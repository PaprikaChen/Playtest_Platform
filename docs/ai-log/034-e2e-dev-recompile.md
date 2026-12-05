---
id: 034
date: 2026-12-04
issue: 63
agent: claude-code
model: claude-opus-5-5
type: fix
commits: [a0ed448]
outcome: partial
human_corrections: 1
caught_by: [browser-test]
---
## Requirement
Issue #63: E2E must not fail because `next dev` recompiles routes (two failures traced while checking #59). No retries.

## Prompt (translated from Chinese, relayed by the coordinating session)
"Let E push, then keep investigating that failure." Then: "Separate small PR".

## What the AI did
Reproduced the unexplained #59 E2E failure with traces: (A) in every `--repeat-each` repeat after the first, the voice
spec's third clip got Next's own HTML 500 `SyntaxError: Unexpected end of JSON input` before `route()` ran; (B) on a
cold `.next-e2e`, the consent page loaded `webpack.js` before an on-demand-compile HMR update and `main-app.js` after,
never hydrated, and `playtest.spec` timed out. Fixed A: E2E sets `E2E_KEEP_DEV_ENTRIES`, raising
`onDemandEntries.maxInactiveAge` so idle routes aren't disposed and recompiled. Tried a `globalSetup` that compiles
every route first for B; it did compile them all (0.4–1 s each) but a cold run still failed, so it was dropped.

## Validation
- A: on feat/59 (temp change) full suite `--repeat-each=2` went from failing every later repeat (3 of 3) to 36/36.
- This branch: `npm run check` 74/74; `npm run e2e -- --repeat-each=2` 32/32, no SyntaxError in the server log.
- Not verified / not fixed: B (cold cache) still failed 1 of 2 cold runs with the warm-up; cause still open.
  Under `next build && next start` 12 recall-card tests never see the reminders (separate, not investigated).

## Human correction / what we learned
Human chose a separate PR over adding the fix to #60. Lesson: a failure that only shows in repeat ≥ 2 points at
time-based server state (here: dev-server entry disposal), not at the test that happens to be running.
