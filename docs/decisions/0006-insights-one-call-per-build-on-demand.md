# 0006: Insights topics: one LLM call per build, grouped on first visit and on request

- **Status:** accepted (2026-12-04)
- **Context:** The Insights tab (#27) groups every tester's comments on a build by topic. Grouping could run after every
  session (always fresh, one call per session) or when the developer looks (cheaper, may be stale).
- **Decision:**
  - One call per build with all its comments (spoken and typed, every session including ones that ended early).
  - It runs when the Insights tab is first opened for a build, then only when the developer presses "Regroup", which
    says how many comments arrived since. New comments show under "Not in a topic" until then, so nothing is hidden.
  - The model sees comments by short ref (`c1`, `c2`…), with no tester names, and returns only refs plus a 2–5 word
    neutral label. `sanitizeTopics` maps refs back to `utterance_id`s and drops unknown or repeated refs and any other
    field; quotes are read from `utterances` (invariant 1). Ranking (testers per topic) is computed by us, not the model.
  - No real provider (decision 0005), or a failed call: a deterministic keyword grouper runs, and the page says so.
  - Tables `insight_runs` (latest grouping per build, ids only) and `insight_decisions` (the developer's "what we'll
    change"; it keeps its topic's ids so it follows the topic across regroups by overlap, else is listed as earlier).
- **Consequences:** about 6k input + 1k output tokens for 5 testers on Haiku, well under a cent per grouping, paid
  only when someone looks. Topics can be stale until regrouped. Decisions are developer data and are not purged with
  sessions (they hold no tester text).
