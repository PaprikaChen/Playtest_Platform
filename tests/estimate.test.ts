import { describe, expect, it } from "vitest";
import { estimateReminders, formatRemaining, median, type EstimateInput } from "@/lib/estimate";

const base: EstimateInput = {
  transcript: "pending", prompts: "pending", transcribes: true, durationMs: 30 * 60_000,
  transcriptStartedAt: null, promptsStartedAt: null, now: 1_000_000, transcribeRatio: 0.09, recallMs: 15_000,
};

describe("estimateReminders (issues #45, cloud test)", () => {
  // 1.25× margin on every stage: transcription 30:00 × 0.09 = 162 s → 202.5 s; recall 15 s → 18.75 s.
  it("before anything runs: whole transcription plus one recall call, both with the margin", () => {
    expect(estimateReminders(base)).toEqual({ stage: "transcribing", transcribes: true, remainingMs: 202_500 + 18_750, overdue: false });
  });

  it("counts down while transcribing, from when that stage started", () => {
    const e = estimateReminders({ ...base, transcript: "running", transcriptStartedAt: base.now - 100_000 });
    expect(e).toEqual({ stage: "transcribing", transcribes: true, remainingMs: 102_500 + 18_750, overdue: false });
  });

  it("a short recording still gets the fixed transcription cost", () => {
    // 1:32 × 0.09 = 8.3 s, below the 20 s floor → 25 s with the margin.
    expect(estimateReminders({ ...base, durationMs: 92_000 })!.remainingMs).toBe(25_000 + 18_750);
  });

  it("a stage running past its estimate is overdue with 0 left, never negative", () => {
    expect(estimateReminders({ ...base, transcript: "running", transcriptStartedAt: base.now - 900_000 }))
      .toEqual({ stage: "transcribing", transcribes: true, remainingMs: 0, overdue: true });
    expect(estimateReminders({ ...base, transcript: "done", prompts: "running", promptsStartedAt: base.now - 60_000 }))
      .toEqual({ stage: "matching", transcribes: true, remainingMs: 0, overdue: true });
  });

  it("never goes up while one stage runs (the cloud test bounced between 10 s and 20 s)", () => {
    const at = (t: number) => estimateReminders({ ...base, durationMs: 92_000, transcript: "running", transcriptStartedAt: 0, now: t })!.remainingMs;
    const seen = [0, 10_000, 20_000, 24_000, 26_000, 60_000, 120_000].map(at);
    for (let k = 1; k < seen.length; k++) expect(seen[k]).toBeLessThanOrEqual(seen[k - 1]);
    expect(seen.at(-1)).toBe(0);
  });

  it("matching stage: only the recall call is left", () => {
    expect(estimateReminders({ ...base, transcript: "done", prompts: "running", promptsStartedAt: base.now - 5_000 }))
      .toEqual({ stage: "matching", transcribes: true, remainingMs: 13_750, overdue: false });
    // Transcript finished, matcher not started yet: the whole call.
    expect(estimateReminders({ ...base, transcript: "done" })!.remainingMs).toBe(18_750);
  });

  it("no recording (comments only) or a skipped/failed transcript: matching only", () => {
    expect(estimateReminders({ ...base, transcribes: false })).toEqual({ stage: "matching", transcribes: false, remainingMs: 18_750, overdue: false });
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
    expect(formatRemaining(0)).toBe("taking a little longer than expected…");
    expect(formatRemaining(-5_000)).toBe("taking a little longer than expected…");
  });
});

describe("median", () => {
  it("handles odd, even and empty", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});
