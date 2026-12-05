import { describe, expect, it } from "vitest";
import { estimateReminders, formatRemaining, median, type EstimateInput } from "@/lib/estimate";

const base: EstimateInput = {
  transcript: "pending", prompts: "pending", transcribes: true, durationMs: 30 * 60_000,
  transcriptStartedAt: null, promptsStartedAt: null, now: 1_000_000, transcribeRatio: 0.09, recallMs: 15_000,
};

describe("estimateReminders (issue #45)", () => {
  it("before anything runs: whole transcription (duration × ratio) plus one recall call", () => {
    expect(estimateReminders(base)).toEqual({ stage: "transcribing", transcribes: true, remainingMs: 162_000 + 15_000 });
  });

  it("counts down while transcribing, from when that stage started", () => {
    const e = estimateReminders({ ...base, transcript: "running", transcriptStartedAt: base.now - 100_000 });
    expect(e).toEqual({ stage: "transcribing", transcribes: true, remainingMs: 62_000 + 15_000 });
  });

  it("a stage running longer than estimated never goes negative", () => {
    expect(estimateReminders({ ...base, transcript: "running", transcriptStartedAt: base.now - 900_000 })!.remainingMs).toBe(15_000);
    expect(estimateReminders({ ...base, transcript: "done", prompts: "running", promptsStartedAt: base.now - 60_000 })!.remainingMs).toBe(0);
  });

  it("matching stage: only the recall call is left", () => {
    expect(estimateReminders({ ...base, transcript: "done", prompts: "running", promptsStartedAt: base.now - 5_000 }))
      .toEqual({ stage: "matching", transcribes: true, remainingMs: 10_000 });
    // Transcript finished, matcher not started yet: the whole call.
    expect(estimateReminders({ ...base, transcript: "done" })!.remainingMs).toBe(15_000);
  });

  it("no recording (comments only) or a skipped/failed transcript: matching only", () => {
    expect(estimateReminders({ ...base, transcribes: false })).toEqual({ stage: "matching", transcribes: false, remainingMs: 15_000 });
    expect(estimateReminders({ ...base, transcript: "failed" })!.stage).toBe("matching");
  });

  it("null once reminders are done or failed", () => {
    expect(estimateReminders({ ...base, prompts: "done" })).toBeNull();
    expect(estimateReminders({ ...base, prompts: "failed" })).toBeNull();
  });
});

describe("formatRemaining", () => {
  it("rounds to friendly units and never shows 0 or a negative time", () => {
    expect(formatRemaining(177_000)).toBe("about 3 min");
    expect(formatRemaining(90_000)).toBe("about 2 min");
    expect(formatRemaining(41_000)).toBe("about 50 s");
    expect(formatRemaining(2_000)).toBe("about 10 s");
    expect(formatRemaining(0)).toBe("almost done…");
    expect(formatRemaining(-5_000)).toBe("almost done…");
  });
});

describe("median", () => {
  it("handles odd, even and empty", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
