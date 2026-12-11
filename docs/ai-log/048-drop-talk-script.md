---
id: 048
date: 2026-12-11
issue: null
agent: claude-code
model: claude-opus-5-5
type: chore
commits: [356ae74]
outcome: accepted
human_corrections: 1
caught_by: [human]
---
## Requirement
Take the talk script out of PR #84 and merge the PR.

## Prompt (translated from Chinese)
"Remove the talk script from the PR, then 84 can be merged."

## What the AI did
- Deleted `docs/demo-day/talk-script.md`, `talk-script.html`, `talk-script.pdf` and `build-talk-script.py`.
  The deck and its speaker notes (`deck.html`, `deck-single.html`) are unchanged.
- Did the work in a separate worktree from `origin/chore/demo-day-deck`, because the main checkout was behind and holds
  someone's uncommitted orb changes.
- Before this, the AI had added a README to `docs/demo-day/` and a link from the main README. The human said it wasn't
  wanted because the deck was already in its own folder, so both were thrown away without being pushed.

## Validation
- `grep` found no remaining links to the talk-script files (AI log 039 still mentions them as history).
- The pre-push hook runs `npm run check` before the push.
- Not verified: the e2e run on the new commit. The change only deletes docs files.

## Human correction / what we learned
The human rejected the folder README: the deck already sat in a folder named for demo day. Lesson: check whether the
request is already met before adding anything.
