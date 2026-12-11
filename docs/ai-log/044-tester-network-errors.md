---
id: 044
date: 2026-12-10
issue: 76
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [b2df8b5]
outcome: pending-review
human_corrections: 0
caught_by: [review, browser-test]
---
## Requirement
Issue #76: a network failure must not leave Start or Submit stuck, and after a recording has stopped the tester must
not be sent back to play unrecorded.

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- The tester-flow audit (subagent) reproduced both stuck buttons by forcing `fetch` to reject.
- `tester-app.tsx` start(): fetch and JSON parse guarded; on failure stop capture tracks, re-enable Start, show
  "Couldn't reach the server…" (now `role="alert"`).
- `survey.tsx` submit(): same guard; answers stay and the button works again.
- finish(): session length is fixed once the recorder stops (`finishedAt` ref), and the error screen hides
  "Back to the game" after that; comments-only sessions keep it.

## Validation
- E2E "comments-only session" gains a failed Start and a failed Submit (`page.route` abort): failed before, passes
  after. `edge-cases.spec.ts` + `playtest.spec.ts`: 10/10. `npm run check` via the pre-push hook.
- Not verified automatically: the finish error with a recording (needs a failed /complete during a screen+mic session).

## Human correction / what we learned
None. Lesson: every `await fetch` that flips a busy flag needs a failure path; `res.json()` on an error page throws too.
