---
id: 025
date: 2026-12-04
issue: 48
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [8fa3b39]
outcome: accepted
human_corrections: 0
caught_by: [review]
---
## Requirement
Amilia's review of PR #50 (Paprika's #48 work), posted as a PR comment. Amilia: "把这个 review 发到 PR 评论里，然后你直接开始修吧。"

## Prompt (verbatim)
"把这个 review 发到 PR 评论里，然后你直接开始修吧。"

## What the AI did
- Reviewed #50 and found one regression plus four minor issues. It posted them on the PR and wrote a failing test for each first (5 failed before the fix).
- **Regression:** comments the model matched but `sanitizeMatches` dropped (3-card cap, unknown question) appeared in neither list and fell into "Show all". `sanitizeOthers` now keeps them.
- Uncarded typed notes that pass the length rule are always kept (`listOtherMoments`).
- A group longer than `MAX_OTHER_GROUP` now becomes consecutive rows instead of being cut.
- `joinQuotes` moved to `format.ts` (Next route files can't export helpers). Hangul is removed from the no-space set, because Korean puts spaces between words.
- The API returns `othersByModel`, so the empty state says "sounded like feedback" only when a model decided.

## Validation
- `npm run check`: 56 unit tests pass (2 Whisper tests skipped).
- Full `npm run e2e`: 16/16.

## Not verified
- Real-model run of the cap-dropped path (no API key on this machine).
- The fallback empty-state text is not covered by E2E.

## Lesson
A filter that relies on the model's view ("unmatched") breaks wherever code overrides the model's choice afterwards (the card cap). Check every place code discards model output.
