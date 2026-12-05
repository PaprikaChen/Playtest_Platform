import { describe, expect, it } from "vitest";
import { containRect, nudgePin, pointToFramePct, visiblePins } from "@/lib/frame";

describe("frame geometry (object-contain letterboxing)", () => {
  it("fits a wide picture into a taller box with bars top and bottom", () => {
    // 1920×800 video in a 320×180 box → 320×133.33, centred.
    expect(containRect(320, 180, 1920, 800)).toEqual({ left: 0, top: expect.closeTo(23.33, 2), width: 320, height: expect.closeTo(133.33, 2) });
  });

  it("fits a tall picture with bars left and right; unknown size fills the box", () => {
    expect(containRect(320, 180, 900, 1600)).toMatchObject({ top: 0, height: 180, width: expect.closeTo(101.25, 2) });
    expect(containRect(320, 180, 0, 0)).toEqual({ left: 0, top: 0, width: 320, height: 180 });
  });

  it("maps a click to % of the picture, not of the box, and ignores clicks on the bars", () => {
    const box = { left: 100, top: 50, width: 320, height: 180 };
    expect(pointToFramePct(100 + 160, 50 + 90, box, 1920, 800)).toEqual({ x: 50, y: 50 });
    expect(pointToFramePct(100 + 320, 50 + 23.34, box, 1920, 800)).toMatchObject({ x: 100, y: expect.closeTo(0, 1) });
    expect(pointToFramePct(100 + 160, 50 + 5, box, 1920, 800)).toBeNull(); // on the top bar
  });

  it("keyboard nudges move 5% and stay inside the frame", () => {
    expect(nudgePin({ x: 50, y: 50 }, "ArrowRight")).toEqual({ x: 55, y: 50 });
    expect(nudgePin({ x: 2, y: 98 }, "ArrowLeft")).toEqual({ x: 0, y: 98 });
    expect(nudgePin({ x: 2, y: 98 }, "ArrowDown")).toEqual({ x: 2, y: 100 });
    expect(nudgePin({ x: 2, y: 98 }, "a")).toBeNull();
  });

  it("the review shows a pin from 1.5 s before to 1.5 s after its time", () => {
    const pins = [{ at_ms: 10_000 }, { at_ms: 20_000 }];
    expect(visiblePins(pins, 8_400)).toEqual([]);
    expect(visiblePins(pins, 8_500)).toEqual([pins[0]]);
    expect(visiblePins(pins, 11_500)).toEqual([pins[0]]);
    expect(visiblePins(pins, 19_000)).toEqual([pins[1]]);
  });
});
