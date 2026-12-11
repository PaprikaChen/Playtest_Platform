---
id: 046
date: 2026-12-10
issue: 80
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [e4ca1a3]
outcome: pending-review
human_corrections: 0
caught_by: [review, unit-test]
---
## Requirement
Issue #80: bad input must get a 4xx with a clear message, never a 500 (edge-case checklist: malformed JSON, huge input).

## Prompt (translated from Chinese)
"Look for bugs in the product; if there are any, open PRs and fix them one by one. Don't merge yet."

## What the AI did
- Build upload: body over the limit → 413 "ZIP is larger than 100 MB."; unreadable form → 400.
- `createBuild`: inflate errors → 422 "damaged"; EEXIST/ENOTDIR/EISDIR while writing → 422 "file and folder with the
  same name" (other disk errors stay 500). The partial folder is still removed.
- Questionnaire, answers, comments: null items skipped; non-string text never stored.
- `/complete`: `chunkCount` clamped to 100001 (the chunk seq cap); response sends `missingCount` + first 10 seqs.

## Validation
- `tests/bad-input.test.ts` (6) written first: 6/6 failed on main, 6/6 pass. `npm run check`: 139/139.
- curl on the dev server: 120 MB upload → 413, JSON body → 400.
- The first damaged-ZIP test passed on main: JSZip stores without compression by default, so garbling bytes broke no
  CRC check. The test now uses DEFLATE.
- Not verified: the 413 behind Railway's proxy (body limit there may differ).

## Human correction / what we learned
None. Lesson: a corrupted-input fixture must corrupt something the code actually checks.
