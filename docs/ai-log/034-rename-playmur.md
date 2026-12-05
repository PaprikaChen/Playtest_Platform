---
id: 034
date: 2026-12-04
issue: null
agent: claude-code
model: claude-opus-5-5
type: design
commits: [6d1637c, 72b2d72]
outcome: accepted
human_corrections: 0
caught_by: []
---
## Requirement
Give the platform a name and slogan, then apply them: rename the product to Playmur and add "Hear what players murmur."

## Prompt (translated from Chinese, faithful summary)
Brainstorm names (cute, distinctive, coined words like "ChatGPT" or "Claude"); check Echoplay, Mumble, PlayEcho and
Playmur for conflicts; suggest slogans. Final request, verbatim translation: "Rename the project to Playmur and add this slogan."

## What the AI did
- Name check by web search, GitHub, npm and domain RDAP/DNS: Mumble clashes with the Mumble voice-chat app; Playmur had
  no matches and no registered .com/.app/.dev/.io/.gg.
- `layout.tsx` title/description, header name in `shell.tsx` plus the slogan (shown from `lg` up only, so the game
  switcher keeps its room on phones), README title + tagline, CLAUDE.md title.
- After #56 merged: merged main, kept #56's header styling with the new name, renamed the mascot title to
  "Hi, we're the Playmur team" (and its E2E selector), renumbered this entry 030 → 034 (030 is #56's).
- Left alone: GitHub repo name, `package.json` name (the human had uncommitted edits there), spec PDFs.

## Validation
- `npm run check`: lint, typecheck, 74/74 unit tests. `npm run e2e`: 16/16, and 18/18 after merging #56 (83/83 unit); looked at the 1440 px review screenshot.
- Browser pane: dashboard at desktop width shows "Playmur  Hear what players murmur."; at 375 px the slogan is hidden, no overflow.

## Not verified
- No trademark search; domain availability is from registry/DNS lookups, not a registrar.

## Lesson
Check names against the product's own audience first: "Mumble" was free as a word but taken in gaming voice chat.
