---
id: 042
date: 2026-12-10
issue: 72
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [a14ac16]
outcome: pending-review
human_corrections: 0
caught_by: [review]
---
## Requirement
Issue #72: testers' frame pins must load and save when the creator password is on (production).

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- A read-only code audit (two subagents, tester and creator flows) found `pins` missing from the tester allowlist in
  `src/lib/creator-auth.ts`; production answered 401 on `GET /api/sessions/x/pins`.
- Wrote the failing test first (pins GET/PUT/DELETE in `tests/creator-auth.test.ts`), then added `pins` to the list.
- Checked every API path the tester pages call against the list: all covered now.

## Validation
- `tests/creator-auth.test.ts`: 1 failed before, 5/5 after. `npm run check` via the pre-push hook.
- Not verified: pins on the deployed site after merge (needs a Railway deploy).

## Human correction / what we learned
None. Lesson: a deny-by-default gate needs a test that lists every tester route the client actually calls.
