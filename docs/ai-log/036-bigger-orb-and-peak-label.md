---
id: 036
date: 2026-12-05
issue: 65
agent: claude-code
model: claude-opus-5-5
type: design
commits: [7e35e06, 079d4f1]
outcome: accepted
human_corrections: 0
caught_by: [browser-test]
---
## Requirement
(1) On the Insights design, the "4 of 5 testers here" label overlapped the density curve. (2) Issue #65: the web
(desktop) mascot is a bit small; make it slightly bigger so it has more presence. Phones unchanged.

## Prompt (translated from Chinese, faithful)
"This spot can be changed [screenshot of the 'When it happened' chart with the peak label circled], and the web
mascot is a bit small now; see how to make it a little bigger so it has a stronger presence."

## What the AI did
Searched every branch for the label: it was only on the design canvas (Insights board, `Main.dc.html`), not in code.
There it gave the curve a 32 px strip above it, put the label in that strip as a white pill centred over the busy
stretch, and moved the lane names down to match (canvas version 18). For the mascot: the parent session was changing
the phone layout on `fix/orb-phone-overlap`, so the AI messaged it, limited this change to the desktop size constant
(76 → 88; phones stay 60), and worked in its own worktree from origin/main. Particles, glow and panel offset already
scale from `size`.

## Validation
- New `e2e/orb-size.spec.ts` failed first (76), then passed (88 / 60, no horizontal scroll at 375).
- `npm run check`: 127/127. `E2E_PORT=3165 npm run e2e`: first run 22/23. The failure was edge-cases "Thanks for
  playtesting" after submit, the `next dev` recompile race tracked in #63 (PR #64); it also failed on #58 before this
  change. The second run was 23/23.
- Screenshots: `e2e-9-orb-desktop`, `e2e-9b-orb-375`, `e2e-4b-your-moments` (88 px orb above the footer; Submit clear).
- Not verified: the canvas change was not rendered here (edited the markup only).

## Human correction / what we learned
None. Lesson: before editing, check whether a screenshot comes from the design canvas or the app; this one was only on the canvas.
