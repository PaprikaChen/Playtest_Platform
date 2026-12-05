---
id: 032
date: 2026-12-04
issue: 27
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [da65eb7]
outcome: accepted
human_corrections: 0
caught_by: [browser-test, review]
---
## Requirement
Issue #27 (slice D of the premium pass): an Insights tab per build that groups every tester's comments by topic: the
3 most-mentioned topics with tester counts, the rest as a list, verbatim quotes linked to session + timestamp with a
10 s replay, and a saved "what we'll change" decision per topic. One sanitised LLM call, keyword fallback.

## Prompt (faithful summary)
A parent session handed over the task with CLAUDE.md's workflow (issue, design review, failing tests, db/repo, check +
e2e, log). In the design review the user picked: group on first visit + "Regroup" button; topics and decisions only
(timeline and questionnaire roll-up are follow-ups); comments from every session, including ones that ended early.

## What the AI did
- `src/lib/ai/insights.ts`: prompt with short refs (no ids, no tester names), `sanitizeTopics`, `keywordTopics`.
- `insight_runs` / `insight_decisions` tables; `getInsights` / `regroupInsights` / `saveInsightDecision` in repo.ts
  (per-build lock, decisions follow topics by overlap, stale run → 409). Ranking by testers is ours, not the model's.
- Insights tab UI (quote deck, decision box), API routes, `?at=` on the session review, decision 0006.

## Validation
- Tests written first (failed, then passed): `npm run check` 93/93; insights E2E 3× in a row; full `npm run e2e`
  18/18 (E2E_PORT=3127); `npm run build` OK. Looked at e2e-insights-1440/375.png.
- Screenshots caught the quote deck overflowing its card on a long tester name, and an "Insights 0" tab count. Both fixed.

## Not verified
- A real model call: no API key locally. The AI path is covered only by a stubbed Anthropic response in unit tests.

## Lesson
A count computed on the server is wrong when the work it counts happens later in the browser. Show no number rather than a stale one.
