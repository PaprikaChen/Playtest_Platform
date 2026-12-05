---
id: 035
date: 2026-12-05
issue: null
agent: claude-code
model: claude-opus-5-5
type: infra
commits: [c085366, b41b64b, 99e6293]
outcome: accepted-with-fixes
human_corrections: 1
caught_by: [review, human]
---
## Requirement
Review and merge Amilia's open PRs (#56 brand/mascot, #60 voice answers, #58 frame pins, #61 Insights), resolving
merge conflicts with main as each one lands.

## Prompt (translated from Chinese, faithful summary)
"Let's look at how to review and merge Amilia's PRs", then per PR: "Approve and merge #56", "Resolve them here"
(#58 and #60 conflicts), "review #60", "Approve and merge #58", "Resolve and review #61".

## What the AI did
- Reviewed each PR against CLAUDE.md invariants, tried #56's mascot in the browser pane, approved and merged #56,
  #60 and #58 with non-blocking notes as review comments.
- #60: merged main (`survey.tsx` imports only), refreshed only its own `e2e-8*` screenshots (c085366, b41b64b).
- #58: Amilia merged main herself while the AI did the same locally; the AI's push was rejected, its PR comment
  wrongly said it had merged, and was edited into a correction. Nothing of the AI's landed on that branch.
- #61: merged main (99e6293). Conflicts with #58 were all "both added": both tables, both types, both imports;
  `ReviewPlayer` takes `startAtMs` and `pins`, and the video keeps the pin overlay and the cue-to-start on load.

## Validation
- #60 after merge: `npm run check` 90/90, `npm run e2e` 20/20; looked at the 375 px voice screenshots.
- #58 local merge: check 101/101, e2e 18/18 twice (first summary was hidden by webpack cache warnings, not a failure).
- #61 after merge: typecheck, lint, `npm run check` 127/127; `npm run e2e` 22/22 (both features together); looked at Insights 1440/375 and the review page with a pin.

## Human correction / what we learned
The AI first called two #60 issues "must fix" (`.audio` extension rejected by OpenAI; Whisper OOM on 1 GB). The human
pointed out Railway now has 8 GB and that transcription is local Whisper (Dockerfile `TRANSCRIBE_PROVIDER=local`), so
neither blocks. Lesson: check the deployed configuration before grading a finding's severity.
