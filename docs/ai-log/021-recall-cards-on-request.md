---
id: 021
date: 2026-11-13
issue: null
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [33e11ad, 362e7f6, 1120b9c, e6983f2, 5bc17be]
outcome: accepted
human_corrections: 1
caught_by: [unit-test, browser-test]
---
## Requirement
Recall-card redesign agreed with Amilia (2026-11-12): (1) the AI wording appears only when the tester asks for it;
(2) a comment gets one card, under its best-fit question, with an "Also relates to question N" link instead of
repeating; (3) comments no question picked up are offered at the end ("Other things you mentioned").

## Prompt
(translated from Chinese) "I agree it should be only on request… go with the recommendations."

## What the AI did
- Design review first; proposed a per-game switch for the AI wording. Amilia rejected it as unnecessary: "only on
  request" for everyone, with git/Revert as the way back (the human correction).
- Tests first (recall + flow), seen failing. `sanitizeMatches` keeps one card per comment (later listings become
  `also`); the prompt asks for one question plus `also_question_ids`; the keyword mock picks the best-scoring question.
- `recall_prompts.also_json` and `summary_revealed` (additive migrations); PATCH `{reveal: true}`; GET returns
  `otherMoments` once matching settles (one-word filler skipped).
- Survey: "Help me put this in words" reveals the wording; links to related questions; "Add to a question" for
  unmatched comments. Review shows "opened by tester" / "not opened". Banner text updated.

## Validation
- `npm run check`: 45 unit tests pass (2 Whisper tests skipped with SKIP_ASR=1); typecheck and lint clean.
- `npm run e2e`: 13/13; the new recall-cards test passed 4 runs in a row. Screenshots checked: questionnaire at 1440
  and 375 px (no sideways scroll, now asserted in the test), review page shows "Used AI wording" + "opened by tester".
- The first E2E attempts could not even start the test server: the disk was 98% full (about 4 GB free). One earlier
  run failed at a later step that was not diagnosed; the same code then passed 4× in a row, so the stalling server
  is the likely cause, not proven.
- Dev-server log noise during runs (`__webpack_require__.C`, a jest-worker "invalid package config"): no test failed.

- Clicked through by hand in the in-app browser (2026-11-13, dev server with `RECALL_PROVIDER=fixture`): found that
  "Added to question N" was lost on reload, so a comment could be added twice. Fixed by deriving it from the saved
  answers; the E2E now reloads and checks (3/3).

- PR review (Paprika, 2026-12-03): the new `summary_revealed` column defaulted to 0 for existing cards, so older
  sessions showed "Used AI wording" next to "not opened". The migration now marks existing cards with a summary as
  opened (testers always saw it before this change); `tests/migrate.test.ts` covers it.
- Real model checked in review: claude-haiku-5-5 on the two recorded sessions (zh, en) listed no comment under two
  questions and always returned `also_question_ids`.

## Not verified
- Real-model behaviour beyond claude-haiku-5-5 (#16).

## Lesson
A "safe" extra option (the per-game switch) was scope the user did not need; version control was already the undo.
