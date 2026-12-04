---
id: 024
date: 2026-12-04
issue: 48
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [805d17a]
outcome: accepted
human_corrections: 0
caught_by: [review]
---
## Requirement
Issue #48 (from Paprika's hand playtest): "Other things you mentioned" listed filler, narration and sentence
fragments. Let the model keep only feedback in the existing recall call, join split sentences (verbatim quotes),
keep the length rule when no model runs, and add "Show all comments".

## Prompt (verbatim)
"Start #48"

## What the AI did
- Prompt asks for `other_comment_groups`; `sanitizeOthers` keeps real uncarded ids once, in spoken order, joins only
  neighbouring comments, caps rows at 4. Stored as `sessions.other_groups_json` (NULL = length rule).
- API returns `otherMoments` (kept rows, texts joined from stored utterances) and `hiddenMoments`; survey shows
  "Show all comments (N more)".

## Validation
- `npm run check` 55 unit tests (sanitizeOthers, listOtherMoments fallback/model paths, migration); full `npm run e2e`
  16/16 (recall-cards test reveals a filtered "hmm" and adds it).
- Real model (claude-haiku-5-5) on the issue's en session `ses_cf23a92b3ca63b4b`: first run dropped all five issue
  examples but joined "And I," (0:45) with "jump instead of two jumps." (0:59), whose real first half was on a card
  — **caught in review of the output**; fixed with an adjacency rule in code and a prompt line for continuations of
  carded comments. Two reruns: all five dropped; one borderline expectation line kept in one run, hidden in the other.
- Hand-written zh transcript (the earlier zh sessions are no longer on disk), 2 runs, identical: split
  "我觉得这个灯笼的颜色" + "挺好看的" joined; 好的 / 我的天啊 / 嗯 / 谢谢 / narration / repeat hidden.
- Browser pane on the dev server with the real model: filler and narration hidden, "Show all comments (4 more)" works.

## Not verified
- Other providers (#16). The zh check used a constructed transcript, not a recorded session.

## Lesson
Reading the model's actual groupings, not just "the five examples are gone", found a wrong join that the counts hid.
Also seen: when a split sentence's first half is on a card, the card shows only that half (not in #48's scope).
