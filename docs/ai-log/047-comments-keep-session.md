---
id: 047
date: 2026-12-10
issue: 82
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [ff9422f]
outcome: pending-review
human_corrections: 0
caught_by: [review, unit-test]
---
## Requirement
Issue #82: a comments-only tester who keeps commenting must not have the session closed as abandoned after 30 min.

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- The tester-flow audit found `finalizeStaleSessions` only looked at consent time and chunk uploads, so comments-only
  sessions (no uploads) closed 30 min after consent; later comments got 409 and were lost.
- New `sessions.last_activity_at` (schema + additive migration + `SessionRow`), set by the comments route; the stale
  check takes the latest of consent, last comment and last chunk.

## Validation
- New test in `tests/flow.test.ts` (calls the comments route, then the stale check at +2 and +31 min): failed on main,
  passes. `npm run check`: 134/134. E2E "comments-only session" passes.
- Not verified: a real 30+ minute session. A tester who plays over 30 min without any comment or upload is still
  closed; a page heartbeat would cover that (not in this PR).

## Human correction / what we learned
None. Lesson: when a doc comment and its query disagree ("no upload or comment"), test the doc comment's promise.
