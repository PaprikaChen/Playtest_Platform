// Geometry for "point at the frame" (#57). Client-safe: no server imports.

export interface Box { left: number; top: number; width: number; height: number }

/** Where an `object-contain` picture of videoW×videoH sits inside a boxW×boxH element (relative to the box). */
export function containRect(boxW: number, boxH: number, videoW: number, videoH: number): Box {
  if (!videoW || !videoH || !boxW || !boxH) return { left: 0, top: 0, width: boxW, height: boxH };
  const scale = Math.min(boxW / videoW, boxH / videoH);
  const width = videoW * scale, height = videoH * scale;
  return { left: (boxW - width) / 2, top: (boxH - height) / 2, width, height };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** A click at client (cx, cy) on `box` (its screen rect) → % of the picture, or null when it lands on a black bar. */
export function pointToFramePct(cx: number, cy: number, box: Box, videoW: number, videoH: number): { x: number; y: number } | null {
  const r = containRect(box.width, box.height, videoW, videoH);
  const px = cx - box.left - r.left, py = cy - box.top - r.top;
  const slack = 1; // a pixel of rounding at the picture's edge still counts
  if (px < -slack || py < -slack || px > r.width + slack || py > r.height + slack) return null;
  const pct = (v: number, of: number) => round2(Math.min(100, Math.max(0, (v / of) * 100)));
  return { x: pct(px, r.width), y: pct(py, r.height) };
}

/** Where to draw a pin at (x%, y%) of the picture, as % of the box (for absolutely positioned markers). */
export function framePctToBoxPct(x: number, y: number, boxW: number, boxH: number, videoW: number, videoH: number) {
  const r = containRect(boxW, boxH, videoW, videoH);
  if (!boxW || !boxH) return { left: x, top: y };
  return { left: ((r.left + (x / 100) * r.width) / boxW) * 100, top: ((r.top + (y / 100) * r.height) / boxH) * 100 };
}

const STEP = 5;
/** Arrow keys move a pin by 5% of the picture; other keys return null. */
export function nudgePin(p: { x: number; y: number }, key: string): { x: number; y: number } | null {
  const d: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] };
  const m = d[key];
  if (!m) return null;
  const c = (v: number) => Math.min(100, Math.max(0, v));
  return { x: c(p.x + m[0]), y: c(p.y + m[1]) };
}

/** The review shows a pin from PIN_SHOW_MS before to PIN_SHOW_MS after the moment it points at. */
export const PIN_SHOW_MS = 1500;
export const visiblePins = <T extends { at_ms: number }>(pins: T[], currentMs: number) =>
  pins.filter((p) => Math.abs(p.at_ms - currentMs) <= PIN_SHOW_MS);
