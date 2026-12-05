---
id: 029
date: 2026-12-04
issue: 45
agent: claude-code
model: claude-opus-5-5
type: bugfix
commits: [c6b27b6]
outcome: accepted
human_corrections: 0
caught_by: [human-playtest]
---
## Requirement
Second Railway test by Paprika: (1) the hint under "Recording" jumps whenever speech is detected, keep it fixed;
(2) finish waiting screen 10 s instead of 15 s; (3) the estimate said ~4 min for a transcription that took ~30 s.

## Prompt (verbatim)
"第一个是在试玩的界面右上角显示 recording 的时候，下面会有一行字……它可以一直保持 think out loud 之类的。然后第二点是……从15秒改成10秒。然后第三点是……它显示我需要4分钟去转写，但是其实30秒左右就转写好了。"

## What the AI did
- Removed the "Hearing you" switch (level > 0.35) from the hint; the mic meter shows the level.
- `FINISH_MIN_WAIT_MS` default 10 000.
- Diagnosis by reasoning, not by reading the server DB: the only transcription sample on Railway came from the first
  run, which crashed, restarted and downloaded the model, so its ratio was far above real time. Model load time is now
  subtracted from `transcript_ms`, samples with ratio > 1 are ignored, margin 1.25×.

## Validation
- `npm run check` 74/74 (outlier sample ignored, new margin, monotonic countdown); `npm run e2e` 16/16.

## Not verified
- The stored sample's actual value on Railway (no direct DB access); the next cloud run confirms the estimate.
- The setupMs subtraction runs only with local Whisper, which unit tests don't load.

## Lesson
A median of one sample is that sample. The first measurement after a deploy is the least representative one.
