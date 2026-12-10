---
id: 041
date: 2026-12-10
issue: 70
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [0156275, ae68c33]
outcome: accepted
human_corrections: 1
caught_by: [browser-test, human]
---
## Requirement
The homepage (PR #68) had no change from the Murmur pass beyond the heading font. Bring the deck's look to its hero
without touching copy, buttons or the join flow.

## Prompt (translated from Chinese, faithful summary)
"I can't see any UI change on the homepage. If there isn't one, let's design how to update it." After a draft at
localhost:3200: "OK, keep refining." Then: "Remove the floating island, or keep only small ones, and move Murmur to the side; it is too centred and doesn't look good."

## What the AI did
- Rendered a wide island and a small far island with `docs/demo-day/murmur.js` + three.js offline, saved as webp.
- `page.tsx`: hero gets the deck's sky gradient (`.hero-sky`), clouds and far islands on the right only; the product
  preview stands on the island with Murmur waving (sm+), a small Murmur on the card on phones; Murmur cheering over the
  players' promises and napping in the footer.
- After review, the big island under the preview was removed (and its asset deleted); Murmur moved from the card's
  bottom-left, near the page centre, to its top-right corner. One small far island stays at the bottom.
- Contrast: muted text measured 4.4:1 on the sky, so the hero uses #4a5366 (≥ 5.2:1) and accent-strong for "murmur".

## Validation
- `npm run check`: 133/133 unit tests, lint, typecheck. `e2e/home.spec.ts` passed; looked at e2e-home 1440/375.
- Draft screenshots at 1440 and 375 px, no horizontal scroll; again after the island change (typecheck + lint pass).
- Not verified: footer Murmur in the 375 full-page screenshot (lazy image not loaded at capture time); full E2E suite.

## Human correction / what we learned
1: the big island and a centred Murmur looked crowded; a mascot reads better at an edge, away from the headline. Lesson: measure text contrast on a gradient at the band where the text actually sits, not at its average.
