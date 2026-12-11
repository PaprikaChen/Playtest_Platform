---
id: 038
date: 2026-12-10
issue: 63
agent: claude-code
model: claude-opus-5-5
type: infra
commits: [6946dab]
outcome: accepted
human_corrections: 0
caught_by: [browser-test]
---
## Requirement
Issue #63: E2E must not fail because `next dev` rebuilds mid-run (no retries). It hit PR #68's CI: `races.spec`
got Next's 500 "Unexpected end of JSON input" on `/projects`. main at 1eb34e6 failed the same way on `orb.spec`.

## Prompt (translated from Chinese, faithful summary)
The PR #68 CI failure was traced to #63, and a separate task was proposed. The human chose "Do it here" for "Fix #63:
next dev manifest race breaking E2E".

## What the AI did
- Wrote a diagnostic `NODE_OPTIONS=--require` hook (scratch, not committed) that logged manifest writes, empty manifest
  reads, `JSON.parse` failures, watchpack change events and requests.
- Cause 1: Tailwind v4 scans the whole repo and registers `docs/` as a build dependency. Each E2E screenshot or
  `e2e-run.json` write rebuilt every route. A request during that rebuild read an empty `next-font-manifest.json`; this
  reproduced locally as a voice-answer 500. Fix: `@import "tailwindcss" source("..")`, so only `src/` is scanned.
  Production CSS lost only `container`, `filter`, `inline` and `static`, which no code uses.
- Cause 2: routes compiled on first request until minutes into the suite, and each compile rewrote
  `app-paths-manifest.json`. Fix: `e2e/global-setup.ts` walks `src/app` and requests every page, route and metadata
  file once, in order, before the first test.

## Validation
- Traced cold run before the fix: manifest writes throughout the run, plus 1 failure (voice-answer 500).
- Traced cold run after the fix: 22/22, and **0** manifest writes after the first test request.
- Second cold run 22/22. `--repeat-each=2` 44/44. No "JSON input" in any server log. `npm run check`: 127/127, lint
  and typecheck clean.
- Not verified: CI on this branch, until it is pushed. The cold-cache hydration failure from ai-log 036 did not
  happen in these runs, but no test targeted it.

## Lesson
When a flake points at a build race, log what triggers the rebuild. Here it was a screenshot written into a folder
the CSS tool was watching, not the test that happened to fail.
