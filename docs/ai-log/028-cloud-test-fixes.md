---
id: 028
date: 2026-12-04
issue: 45
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [b461ed1]
outcome: accepted
human_corrections: 0
caught_by: [human-playtest]
---
## Requirement
First Railway test by Paprika: the reminder countdown went 20 s → 10 s → 20 s → 10 s and reminders never arrived.
Paprika asked for more margin and for ~15 s of plain waiting screen before the questionnaire.

## Prompt (verbatim)
"那个等待的时间不是很准，他先说20秒，然后一会儿变成10秒，但一会儿又变成了20秒，又变成了10秒，最后其实耗时比较长。还是说有什么bug？一直没有成功的出来。我觉得我们可以一些余量。并且我的想法是在出现问卷之前可以先让玩家等待十五秒左右，完全是一个等待的界面，然后再进入questionaire继续等待。"

## What the AI did
- Railway metrics: memory at the trial's 1 GB cap from Finish, process killed (no log line), then straight back to the
  cap: every questionnaire poll resumed the transcription after the restart (crash loop). Fix: a transcript left
  "running" by a dead process is marked failed and not retried; typed comments are still matched.
- Bounce: after transcription overran its estimate, each poll returned "0 + whole matching step" (15 s → "about
  20 s") while the client counted down to 10 between polls. Fix: overrun stage = overdue with 0 left, client deadline
  only moves earlier, "taking a little longer than expected…" instead of "almost done…".
- 1.5× margin on both stages, 20 s floor for transcription; `FINISH_MIN_WAIT_MS` (15 s) hold on the waiting screen.

## Validation
- `npm run check` 74/74 (new: monotonic countdown, short-recording floor, overdue, dead-run not retried);
  `npm run e2e` 16/16.

## Not verified
- On Railway after redeploy; voice transcription there still needs more memory (Hobby plan, ≥ 2 GB).

## Lesson
A unit test for "never negative" passed while the user saw the number jump up: test the sequence a person sees,
not one value. And resume-on-read needs a guard against resuming the thing that killed the process.
