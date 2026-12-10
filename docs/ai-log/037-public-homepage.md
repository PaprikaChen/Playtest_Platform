---
id: 037
date: 2026-12-09
issue: null
agent: claude-code
model: claude-opus-5-5
type: feature
commits: [514d10e, 4634cdc]
outcome: accepted-with-fixes
human_corrections: 1
caught_by: [browser-test, review, human]
---
## Requirement
One public front door for the site. `/` was the creator dashboard, so invited players who reached the root had no way in.
Option B (agreed in chat): a homepage with a pitch, product preview, how it works, a "For players" section and an invite
box; dashboard moved to `/projects`. No GitHub issue yet (to be opened with the PR).

## Prompt (faithful summary, translated from Chinese)
1. "We lack a good homepage. As a creator I log into a creator screen, but an invited tester would find that confusing;
   good websites have one unified entry. Let's discuss, and research similar platforms."
2. Chose option B. 3. "Can the UI be better? It should match our other pages, which are light, not dark."
4. "Confirm every feature and piece of information is there and each interaction is clear, look at more sites and the
   fonts, then start building." 5. "Commit, write the log, then look for bugs."

## What the AI did
Researched PlaytestCloud, Maze, Kahoot, Zoom, Lookback, itch.io; proposed 3 options; made a hi-fi mockup with the real
tokens and fonts. Built `src/app/page.tsx` (server-rendered; header shows "Your games" for creators), a GET `/join`
route plus a pure `inviteTokenFrom` parser, and moved the dashboard to `/projects`. `isPublicPath` opens only `GET /` and `GET /join`. Also changed the login
copy, added the logo on the consent page, and a "Go to Playmur home" link on inactive invites. While auditing it dropped
copy it couldn't back up ("stop any time", "free during the alpha").

## Validation
`npm run check`: lint, typecheck and 132 unit tests pass (new: invite parsing, gate). `npm run e2e`: 23/23 pass, incl. the new
`e2e/home.spec.ts`. `npm run build` OK. Manual dev server with `CREATOR_PASSWORD`: `/` 200, `/projects` → login,
login → `/projects`. Screenshots at 1440/375 px checked: they caught a wrapped "Open playtest" button and step cards
clipped at 375 px, both fixed.
**Not verified:** a Next dev-overlay "1 Issue" badge appeared on 2 cold-start runs and never in 9 instrumented reruns, with
no console errors. Its cause is unknown (dev-only).

Self-review afterwards (`4634cdc`) found that links copied with trailing punctuation ("…/t/TOKEN.", "(…)", "。") were
rejected, and that `HEAD /` still hit the login gate. Both are fixed with unit tests.

## Human correction / what we learned
The first wireframe used the chat widget's theme variables and rendered dark; the human asked for it to match our light
pages. Lesson: mock UI with the product's own tokens and fonts, not the host's, or reviewers judge the wrong design.
