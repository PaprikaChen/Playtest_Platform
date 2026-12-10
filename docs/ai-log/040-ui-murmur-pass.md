---
id: 040
date: 2026-12-10
issue: null
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [180abc0]
outcome: accepted
human_corrections: 0
caught_by: [browser-test]
---
## Requirement
Tier 1 of `docs/demo-day/ui-proposal.html` (on chore/demo-day-deck): make the app feel like the demo-day deck without
reworking it, so the demo doesn't jump between two styles. Headings in Nunito; Murmur in waiting, done and empty states.

## Prompt (translated from Chinese)
"开始做第一档" (start tier 1), after the human read the proposal and asked for small changes only.

## What the AI did
- Worktree from origin/main (branch feat/ui-murmur-pass) so the human's uncommitted orb fix stayed untouched.
- `layout.tsx`: display font Bricolage Grotesque → Nunito (OFL, self-hosted); `.font-display` weight 800, unlayered so it
  beats `font-semibold`.
- `components/murmur.tsx`: four webp poses rendered from `docs/demo-day/murmur.js`, static `next/image` imports (served
  from `/_next/static`, so the creator-password middleware never blocks testers). Used on the wrapping-up screen
  (replaces the hop animation there; bob stops under reduced motion and on error), thank-you page (🎉 removed), empty
  notes box, empty Feedback tab.
- `src/image-types.d.ts`: static-image types; `next-env.d.ts` is git-ignored, so a fresh checkout failed typecheck.
- E2E screenshots for the four states (`e2e-1b`, `e2e-3a`, `e2e-3b`, `e2e-5a`).

## Validation
- `npm run check`: lint, typecheck, 133/133 unit tests.
- `npm run e2e` warm: 23/23; looked at the four new screenshots and home, consent, Insights at 1440 px.
- Cold `.next-e2e`: `playtest.spec` failed 2 of 2 with this change (recording request got Next's own 500
  `SyntaxError: Unexpected end of JSON input`), clean origin/main passed 1 of 1. This is the open cold-cache race from
  036 (failed 1 of 2 there); warm runs passed 3 of 3. Not fixed here; CI starts cold, so watch the first CI run.
- Not verified: the four Murmur states at 375 px.

## Human correction / what we learned
None. Lesson: a cold-only failure that also appears on main is a timing race, but the change can make it more likely,
so record the cold numbers instead of calling it flaky.
