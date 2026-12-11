---
id: 045
date: 2026-12-10
issue: 78
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [fbbca0c, d5415cc]
outcome: pending-review
human_corrections: 0
caught_by: [review, unit-test, browser-test]
---
## Requirement
Issue #78: creator forms must recover from failed requests, not create duplicate games, show a clean editor after a
save, and share the newest build by default.

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- New `src/lib/request-json.ts` (client-safe): fetch + JSON that never throws; network and non-JSON failures become a
  message. Used by upload, save questions, create link, link on/off and create game.
- Create game stays busy until navigation. Uploads over 100 MB are rejected in the browser.
- Questionnaire editor adopts the stored version after a save (unless the creator kept typing meanwhile).
- Build picker follows the newest build until the creator picks one.
- CI failed the new E2E: "Published" showed before \`router.refresh()\` brought the new build list, so a quick
  "Create link" still shared the old build (a real race on a slow server). Reproduced locally by delaying \`_rsc\`
  requests 2 s; the upload now stays busy in a \`useTransition\` until the refresh lands. The test keeps the delay.

## Validation
- `tests/request-json.test.ts` (5) written first. New E2E "creator forms": each of its three parts was run against main
  and failed there, then passed with the fix. `npm run check`: 138/138. Full E2E: 24/24.
- The first E2E draft passed on main for the build picker: the bug only appears when the page loads with a build
  already there, so the test now reloads before the second upload.
- After the race fix: the test passed 3/3 with the delay; full E2E 23/24, the one failure in the voice spec (passed
  3/3 on rerun; it also failed on main CI with the #63 mid-recompile 500).
- Not verified: the duplicate-game double click (timing; the code path is that busy is no longer cleared on success).

## Human correction / what we learned
None. Lesson: run a new regression test against the unfixed code, and slow the network to find what a fast laptop hides.
