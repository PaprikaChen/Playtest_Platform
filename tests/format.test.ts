import { describe, expect, it } from "vitest";
import { joinQuotes } from "@/lib/format";

describe("joinQuotes (split sentences in 'Other things you mentioned')", () => {
  it("joins with a space, and without one after Chinese or Japanese", () => {
    expect(joinQuotes(["I wish the double jump went", " a bit higher. "])).toBe("I wish the double jump went a bit higher.");
    expect(joinQuotes(["我觉得这个灯笼的颜色", "挺好看的"])).toBe("我觉得这个灯笼的颜色挺好看的");
    expect(joinQuotes(["このジャンプは", "難しい"])).toBe("このジャンプは難しい");
  });

  it("keeps the space between Korean words", () => {
    expect(joinQuotes(["이 점프가", "너무 어려워요"])).toBe("이 점프가 너무 어려워요");
  });
});
