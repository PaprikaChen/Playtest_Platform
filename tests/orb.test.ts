import { describe, expect, it } from "vitest";
import { buildParticles, clampOrb, collectMoments, seeded, snapOrb } from "../src/lib/orb";

const vp = { w: 1440, h: 900 };

describe("orb position", () => {
  it("keeps the orb inside the viewport while dragging", () => {
    expect(clampOrb({ right: -50, bottom: 5000 }, 76, vp, 16)).toEqual({ right: 8, bottom: 900 - 76 - 8 });
    expect(clampOrb({ right: 5000, bottom: -10 }, 76, vp, 16)).toEqual({ right: 1440 - 76 - 8, bottom: 16 });
  });

  it("snaps to the nearest side on release", () => {
    // centre left of the middle → left side; right of the middle → right side
    expect(snapOrb({ right: 1000, bottom: 300 }, 76, vp, 16).right).toBe(1440 - 76 - 24);
    expect(snapOrb({ right: 200, bottom: 300 }, 76, vp, 16).right).toBe(24);
    expect(snapOrb({ right: 200, bottom: 300 }, 76, vp, 16).bottom).toBe(300);
  });

  it("never snaps below the reserved bottom (the questionnaire footer)", () => {
    expect(snapOrb({ right: 200, bottom: 10 }, 76, vp, 90).bottom).toBe(90);
  });

  it("survives a viewport smaller than the orb", () => {
    const p = clampOrb({ right: 30, bottom: 30 }, 76, { w: 60, h: 60 }, 16);
    expect(p.right).toBeGreaterThanOrEqual(0);
    expect(p.bottom).toBeGreaterThanOrEqual(0);
  });
});

describe("particles", () => {
  it("is deterministic for a seed and sized as asked", () => {
    const a = buildParticles(seeded(7), { body: 120, halo: 40, radius: 24 });
    const b = buildParticles(seeded(7), { body: 120, halo: 40, radius: 24 });
    expect(a).toEqual(b);
    expect(a.filter((p) => p.kind === 0)).toHaveLength(120);
    expect(a.filter((p) => p.kind === 1)).toHaveLength(40);
  });

  it("keeps the drop inside its radius and the halo outside it", () => {
    const ps = buildParticles(seeded(3), { body: 400, halo: 200, radius: 24 });
    for (const p of ps.filter((q) => q.kind === 0)) {
      expect(p.rad).toBeLessThanOrEqual(24 * 1.1);
      expect(Math.abs(p.axial)).toBeLessThanOrEqual(24 * 1.25);
    }
    for (const p of ps.filter((q) => q.kind === 1)) expect(p.rad).toBeGreaterThan(24 * 1.4);
  });

  it("points the drop's tip along the play direction (thin at +axial, round at -axial)", () => {
    const ps = buildParticles(seeded(5), { body: 2000, halo: 0, radius: 24 }).filter((p) => p.kind === 0 && p.shell === 1);
    const widest = (pred: (a: number) => boolean) => Math.max(...ps.filter((p) => pred(p.axial)).map((p) => p.rad));
    expect(widest((a) => a > 16)).toBeLessThan(widest((a) => a < 0));
  });
});

describe("your moments", () => {
  const prompts = [
    { id: "p1", utterance_id: "u2", quote: "wait, which way now", source: "spoken", start_ms: 47000 },
    { id: "p2", utterance_id: "u2", quote: "wait, which way now", source: "spoken", start_ms: 47000 },
    { id: "p3", utterance_id: "u1", quote: "ok… left or right?", source: "spoken", start_ms: 38000 },
  ];
  const others = [{ id: "u4", quote: "level 2 music is great", source: "typed", start_ms: 160000 }];
  const hidden = [{ id: "u3", quote: "uh", source: "spoken", start_ms: 90000 }];

  it("lists every comment once, in play order, word for word", () => {
    const m = collectMoments(prompts, others, hidden);
    expect(m.map((x) => x.quote)).toEqual(["ok… left or right?", "wait, which way now", "uh", "level 2 music is great"]);
    expect(m.map((x) => x.start_ms)).toEqual([38000, 47000, 90000, 160000]);
    expect(m[3].source).toBe("typed");
  });

  it("is empty when nothing was said", () => {
    expect(collectMoments([], [], [])).toEqual([]);
  });
});
