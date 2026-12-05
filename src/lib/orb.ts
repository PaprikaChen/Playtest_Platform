// Pure logic behind the floating particle orb (components/particle-orb.tsx), kept free of the DOM so it is testable.

export interface OrbPos { right: number; bottom: number }
export interface Viewport { w: number; h: number }

const EDGE = 8; // closest the orb may get to a viewport edge while dragging
const SIDE = 24; // distance from the side it snaps to

/** Keeps the orb fully on screen. `minBottom` reserves space at the bottom (e.g. a fixed footer). */
export function clampOrb(p: OrbPos, size: number, vp: Viewport, minBottom: number): OrbPos {
  const maxRight = Math.max(0, vp.w - size - EDGE);
  const maxBottom = Math.max(0, vp.h - size - EDGE);
  return {
    right: Math.min(maxRight, Math.max(Math.min(EDGE, maxRight), p.right)),
    bottom: Math.min(maxBottom, Math.max(Math.min(minBottom, maxBottom), p.bottom)),
  };
}

/** On release: spring to whichever side the orb's centre is nearer, keep its height. */
export function snapOrb(p: OrbPos, size: number, vp: Viewport, minBottom: number): OrbPos {
  const c = clampOrb(p, size, vp, minBottom);
  const centreX = vp.w - c.right - size / 2;
  return clampOrb({ right: centreX < vp.w / 2 ? vp.w - size - SIDE : SIDE, bottom: c.bottom }, size, vp, minBottom);
}

/** Small deterministic PRNG (mulberry32), so particle layouts are reproducible in tests. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * kind 0: a point on (or inside) a rounded drop lying on its side, tip pointing right like a play button. It turns
 * around its own axis: `axial` runs along the axis, `rad` is the distance from it, `phi` the angle around it.
 * kind 1: a halo point on one of three tilted orbits around the drop.
 */
export interface Particle {
  kind: 0 | 1;
  phi: number; rad: number; axial: number; shell: number;
  band: number; omega: number; tilt: number;
  weight: number; phase: number; warm: boolean; size: number;
}

export function buildParticles(rand: () => number, { body, halo, radius }: { body: number; halo: number; radius: number }): Particle[] {
  const out: Particle[] = [];
  for (let i = 0; i < body; i++) {
    // acos(1 - 2u) spreads points evenly over the surface instead of bunching them at the ends
    const t = Math.acos(1 - 2 * rand()) * 0.999 + 0.001;
    const shell = i < body * 0.78 ? 1 : 0.55 + rand() * 0.4;
    out.push({
      kind: 0, phi: rand() * Math.PI * 2, shell,
      rad: radius * Math.sin(t) * Math.pow(Math.sin(t / 2), 0.55) * 1.05 * shell,
      axial: (radius * Math.cos(t) * 1.08 - radius * 0.12) * (shell < 1 ? shell * 0.9 + 0.1 : 1),
      band: 0, omega: 0, tilt: 0,
      weight: 0.35 + rand() * 0.65, phase: rand() * 10, warm: rand() < 0.1, size: rand() * 0.9 + 0.6,
    });
  }
  for (let j = 0; j < halo; j++) {
    const band = j % 3;
    const r = radius * (1.45 + band * 0.3 + rand() * 0.25);
    out.push({
      kind: 1, phi: rand() * Math.PI * 2, rad: r, axial: (rand() - 0.5) * 6, shell: 1,
      band, omega: (0.5 / Math.sqrt(r / radius)) * (band === 1 ? -1 : 1), tilt: [0.35, -0.5, 0.15][band],
      weight: 0.25 + rand() * 0.75, phase: rand() * 10, warm: rand() < 0.35, size: rand() * 0.9 + 0.5,
    });
  }
  return out;
}

/** Smooth, swirling 2-D flow (the curl of a trig "noise" field): divergence-free, so particles drift without clumping. */
export function curl(x: number, y: number, t: number): [number, number] {
  const psi = (px: number, py: number) =>
    Math.sin(px * 0.06 + t * 0.31 + Math.sin(py * 0.05 - t * 0.23)) * Math.cos(py * 0.055 - t * 0.27 + Math.sin(px * 0.04 + t * 0.19)) +
    0.5 * Math.sin((px + py) * 0.1 + t * 0.4);
  return [(psi(x, y + 1) - psi(x, y - 1)) / 2, -(psi(x + 1, y) - psi(x - 1, y)) / 2];
}

export interface Moment { quote: string; source: string; start_ms: number }

/**
 * Everything the tester said or typed, once each, in play order: recall cards (one per question, so the same
 * comment can appear twice), unmatched comments and the ones filtered out of "Other things you mentioned".
 * Quotes are passed through untouched (invariant 1).
 */
export function collectMoments(...lists: Moment[][]): Moment[] {
  const seen = new Map<string, Moment>();
  for (const m of lists.flat()) {
    const key = `${m.start_ms}|${m.quote}`;
    if (!seen.has(key)) seen.set(key, { quote: m.quote, source: m.source, start_ms: m.start_ms });
  }
  return [...seen.values()].sort((a, b) => a.start_ms - b.start_ms);
}
