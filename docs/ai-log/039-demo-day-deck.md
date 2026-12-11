---
id: 039
date: 2026-12-10
issue: null
agent: claude-code
model: claude-opus-5-5
type: docs
commits: [7d84c67, a996ba9, b03c508, 131d21c, 2355e5d, 5c6fdd4, f47fffc]
outcome: accepted-with-fixes
human_corrections: 15
caught_by: [browser-test, human]
---
## Requirement
A 5–8 minute demo-day presentation that covers the course rubric (context, working demo, AI use, reflection), built
as a striking animated deck rather than slides.

## Prompt (translated from Chinese, faithful summary)
Check the deck against the presentation requirements; build an animated version in a healing low-poly style; a heavier
font; a page on why answers after the level fail, with puzzled little people; then a design draft per page, scenes that
act out each page's content, bigger islands, bubbles with specific vignettes; then fix legibility, add more
"time-consuming but useless" artefacts, an accomplishments page, bigger next-step islands.

## What the AI did
- `docs/demo-day/deck.html` + `world2.js`: a file:// three.js archipelago, one island per stop, camera flies along a
  timeline ribbon; word-by-word reveals, speaker notes, presenter window, booth loop, D opens the live app.
- Per-page scenes: a climber on the peak, testers with thought bubbles, a developer buried in tapes that tidy into a
  timeline, testers' homes linked to one lantern, a living room, a quest board, a robot and an inspector, padlocks.
- `storyboard-v3.html`: one wireframe and rationale per page. Nunito bundled under `vendor/fonts` (OFL).
- Mascot Murmur (`murmur.js`, `mascot.html`, a996ba9): toon cow sticker after the human's reference, with a
  Switch-like console charm; shown only on pages 1, 5, 7, 8, 12, 13. Page 12 gains "More features" and "A better UI".
- Phone viewing and a UI proposal (b03c508): tap left/right to navigate, a portrait hint, a single-file
  `deck-single.html`; `ui-proposal.html` plans three tiers for bringing the deck's look and Murmur into the app.
- Talk script and layout fixes: `talk-script.md` gives spoken lines per page around one tester's moment; page 5's
  Murmur floats bottom-left with a wand casting sparkles so the developer stays visible; page 3's lines sit mid-left. The script then gained a Garden Puzzle demo table, angles per
  audience (indie developer, studio, tester) and an appendix listing every feature and the particle orb's two roles.
  Page 14 states the long-term goal (every kind of game) and names Godot and Unity as game engines.
  For reading on a phone, `build-talk-script.py` renders it to `talk-script.html` and a phone-sized `talk-script.pdf`.
- Figures on the accomplishments page counted from the repo: 127 unit + 22 E2E tests, 19 merged PRs.

## Validation
- Playwright (real Chrome, `--use-gl=angle`): full 13-stop key-through, ~60 fps, `errors []`; per-stop screenshots
  reviewed; storyboard page has no horizontal scroll at 375 and 1440 px.
- Not verified: the projector at the venue; opening deck-single.html on an iPhone; the live-site URL for the D key (not in the repo).

## Human correction / what we learned
Seven direction changes on the deck, then five on the mascot (sticker style instead of a generic model, rounded
horns, droopy eyes, D-shaped ears twice, a bigger charm). Deck changes: font, a clearer problem page, scenes that show the content instead of decoration, bubbles that
keep the background, a recall bubble with context instead of a bare timestamp, legible secondary text, and stronger
storytelling on results. Later: the human could not open HTML on a phone, so a PDF was added. Murmur covered the developer on page 5, and page 3's text sat too high. Lesson: a picture needs the audience's context, so draw the situation, not the data label.
