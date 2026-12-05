---
id: 029
date: 2026-12-04
issue: 53
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [8334ace]
outcome: accepted-with-fixes
human_corrections: 4
caught_by: [browser-test, review, human]
---
## Requirement
Issue #53, slice A of the "premium feel" pass that came out of the design canvas. A new logo, plus a floating particle
mascot: on creator pages it opens a contact panel; on the questionnaire it opens "Your moments", the tester's own words
in play order. No AI behind the mascot, and it must never cover the game or the Submit button.

## Prompt (faithful summary, translated from Chinese)
Make the drop a cloud of particles that scatters when dragged and reforms when still, moving slowly and naturally.
Make it rounder, between a drop and a play button, on a pale backdrop. It is a mascot, not AI: clicking it shows how
to contact us. Use the same orb on the questionnaire. Then "开始写成代码吧" (start writing it as code): slice A first.

## What the AI did
- `src/lib/orb.ts`, pure and tested: clamp and snap to a side, seeded particles on a sideways teardrop with three
  tilted halo orbits, curl-noise drift, and `collectMoments` (deduped, sorted, quotes passed through untouched).
- `ParticleOrb` canvas component: pointer-capture drag, particles trail and spring home, snap on release, position
  saved in sessionStorage. Keyboard, Esc and focus are handled. Reduced motion draws one still frame.
- New `Logo` SVG. The orb is added to the creator shell (GitHub link, plus email if `CONTACT_EMAIL` is set) and to the
  survey (badge count, `minBottom` 92 so it stays above the footer). There is no orb on the play screen.

## Validation
- `npm run check`: 80/80 unit tests (new `tests/orb.test.ts`). Full `npm run e2e`: 18/18 (new `e2e/orb.spec.ts`;
  `playtest.spec.ts` now asserts no orb while playing, and that the orb sits above the footer and shows the spoken quote).
- Checked the screenshots `e2e-orb-creator-1440`, `-375`, `e2e-orb-closeup` and `e2e-4b-your-moments`.

## Not verified
- How the motion feels live in a real browser: the in-app preview was hidden, so only screenshots were checked.
- The contact email: none chosen yet, so the panel shows only the GitHub link.

## Human correction / what we learned
- Human corrections: the dark hero was dropped; the motion was made more natural; the orb became a contact mascot
  instead of "ask AI"; and the user found the orb could not be dragged on the canvas.
- The AI first reported a resize failure as a bug. It was the 0.6 s spring being measured halfway. The test now polls.
- E2E also caught an 8 px panel gutter on phones (fixed to 16 px), and the screenshot review caught a panel captured
  mid-fade.
- Lesson: for animated UI, wait until the animation has settled before asserting a position or taking a screenshot.
