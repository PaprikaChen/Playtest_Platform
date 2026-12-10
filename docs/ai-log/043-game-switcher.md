---
id: 043
date: 2026-12-10
issue: 74
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [a41d1eb]
outcome: pending-review
human_corrections: 0
caught_by: [review, browser-test]
---
## Requirement
Issue #74: "+ New game" in the game switcher must open the dashboard's New game form, and the menu must stay usable
with many games.

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- The creator-flow audit found the link still pointed at `/#new-game` (the homepage since #68). Now
  `${DASHBOARD_PATH}#new-game`.
- Writing the E2E step exposed a second bug: the local E2E database holds ~40 games, the menu has no max height and
  clips, so the link was off screen (test timed out). The game list now scrolls (`max-h-[min(18rem,50vh)]`).

## Validation
- `e2e/edge-cases.spec.ts` "game switcher": timed out before, passes after; with only the scroll fix and the old link,
  fails on `toHaveURL`, so the new assertion guards the link. `npm run check` via the pre-push hook.
- Not verified: the full E2E suite (left to CI).

## Human correction / what we learned
None. Lesson: the long-lived local E2E database is a free "many items" test; the clipped menu only showed up there.
