---
id: 027
date: 2026-12-04
issue: 18
agent: claude-code
model: claude-opus-5-5
type: infra
commits: [dafe82a]
outcome: accepted
human_corrections: 0
caught_by: []
---
## Requirement
Friends must be able to playtest remotely by the next afternoon. Paprika chose a cloud deploy on Railway with local
Whisper (over the laptop + tunnel option). Creator pages must not be open to anyone with the URL.

## Prompt (verbatim)
"Deploy to the cloud" (then: Railway, local Whisper)

## What the AI did
- Skipped #17/#19 for now: `PLAYTEST_DATA_DIR` already exists, so a Docker container with one volume at `/data` keeps
  SQLite, builds, recordings and the Whisper model as they are. One replica.
- `CREATOR_PASSWORD` gate in middleware, deny by default; open only to the tester page, game files and the session
  APIs that already check the invite token (recording/thumbnail only with `?t=`). Cookie holds a SHA-256 of the
  password; same-site `next` only; 1 s delay on a wrong password. Off when unset (local dev, E2E pins it empty).
- Middleware made Next cut request bodies at 10 MB, which would break build uploads: raised to 110 MB.
- Dockerfile uses system ffmpeg (`FFMPEG_PATH`) and loads onnxruntime-node at build time to fail early.

## Validation
- `npm run check` 62/62 (new: public/creator path table, token hash, `safeNext`); full `npm run e2e` 16/16 with the
  gate off.
- Production build on port 3300 with a password, curl: anonymous `/` → login, creator APIs 401, forged cookie 401,
  wrong password 303 back to login after 1 s, `//evil.example` → `/`; a tester with only the invite token ran page,
  game file, session, comment, complete, recall-prompts, survey; export/delete/recording without login 401; a 40 MB
  build uploaded intact through the gate.

## Not verified
- The Docker image itself (no Docker on this machine): first verified by Railway's build.
- Whisper speed and memory on Railway's CPU; behaviour across a redeploy mid-session.

## Lesson
Git Bash rewrote `next=/projects/p1` into a Windows path inside curl's arguments, which looked like a broken redirect;
`MSYS_NO_PATHCONV=1` before blaming the code.
