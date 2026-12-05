"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { buildParticles, clampOrb, curl, type OrbPos, seeded, snapOrb } from "@/lib/orb";

/**
 * A floating entry point: a slowly turning particle drop that stays put while the page scrolls. Drag it anywhere;
 * on release it springs to the nearest side. While it moves, particles trail behind and drift back home.
 * Clicking (or Enter/Space) opens `children` in a small panel. With reduced motion it is drawn once, standing still.
 */
// Issue #65: a little bigger on desktop so the mascot has presence (was 76); phones keep 60 so it never crowds the page.
const DESKTOP_SIZE = 88;
const PHONE_SIZE = 60;

export function ParticleOrb({ label, title, badge, minBottom = 24, storageKey, children }: {
  label: string; title: string; badge?: number; minBottom?: number; storageKey: string; children: React.ReactNode;
}) {
  const [size, setSize] = useState(DESKTOP_SIZE);
  const [pos, setPos] = useState<OrbPos>({ right: 24, bottom: minBottom });
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [ready, setReady] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const openRef = useRef(open);
  useEffect(() => { openRef.current = open; }, [open]);
  const drag = useRef<{ x: number; y: number; start: OrbPos; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const panelId = useId();

  const viewport = () => ({ w: window.innerWidth, h: window.innerHeight });

  // Size and saved position are only known in the browser (read after hydration, see CLAUDE.md gotchas).
  useEffect(() => {
    // `right` is measured from the right edge, so an orb on the left side would slide off a narrower window:
    // keep it on the side it was on instead.
    let lastW = window.innerWidth;
    const fit = () => {
      const s = window.innerWidth < 640 ? PHONE_SIZE : DESKTOP_SIZE;
      setSize(s);
      setPos((p) => {
        const wasLeft = lastW - p.right - s / 2 < lastW / 2;
        lastW = window.innerWidth;
        const side = wasLeft ? { right: window.innerWidth - s - 24, bottom: p.bottom } : p;
        return clampOrb(side, s, viewport(), minBottom);
      });
    };
    let saved: OrbPos | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null"); } catch { /* storage blocked: use the default */ }
    if (saved && typeof saved.right === "number" && typeof saved.bottom === "number") setPos(saved);
    fit();
    setReady(true);
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, [minBottom, storageKey]);

  useEffect(() => {
    if (!ready || dragging) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify(pos)); } catch { /* not important */ }
  }, [pos, dragging, ready, storageKey]);

  // The particle drop. Positions live in refs, not React state: it redraws every frame.
  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const S = Math.round(size * 2.9), C = S / 2, Rd = size * 0.32;
    const dpr = window.devicePixelRatio || 1;
    cv.width = S * dpr; cv.height = S * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ps = buildParticles(seeded(11), { body: 620, halo: 260, radius: Rd }).map((p) => ({ ...p, x: C, y: C, vx: 0, vy: 0 }));
    let last = cv.getBoundingClientRect(), energy = 0, t = 0, raf = 0;
    const frame = () => {
      t += 1 / 60;
      const r = cv.getBoundingClientRect(), dx = r.left - last.left, dy = r.top - last.top;
      last = r;
      energy += (Math.min(Math.hypot(dx, dy), 30) - energy) * 0.15;
      energy *= 0.95;
      ctx.clearRect(0, 0, S, S);
      const g = ctx.createRadialGradient(C, C + 4, 0, C, C + 4, Rd * 1.9);
      g.addColorStop(0, "rgba(74,135,223,.16)"); g.addColorStop(0.6, "rgba(139,116,255,.08)"); g.addColorStop(1, "rgba(139,116,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(C, C + 4, Rd * 1.9, 0, Math.PI * 2); ctx.fill();
      const breathe = 1 + Math.sin(t * 0.8) * 0.015, speed = openRef.current ? 1.5 : 1, spin = 0.18;
      for (const p of ps) {
        // the canvas moves with the orb; shifting particles back makes them trail behind and spring home
        if (!still) { p.x -= dx; p.y -= dy; }
        let X: number, Y: number, Z: number;
        if (p.kind === 0) {
          const a = p.phi + t * spin * speed;
          X = p.axial * breathe; Y = Math.cos(a) * p.rad * breathe; Z = Math.sin(a) * p.rad;
        } else {
          const a = p.phi + t * p.omega * (0.25 + spin * 0.9) * speed;
          const ex = Math.cos(a) * p.rad, ez = Math.sin(a) * p.rad, ey = p.axial + Math.sin(a * 2 + p.phase + t * 0.5) * 2.5;
          X = ex; Y = ey * Math.cos(p.tilt) - ez * Math.sin(p.tilt) + 4 + ex * Math.sin(p.tilt) * 0.25; Z = ey * Math.sin(p.tilt) + ez * Math.cos(p.tilt);
        }
        const pz = 160 / (160 + Z);
        let gx = C + X * pz, gy = C + Y * pz;
        const [cx, cy] = curl(gx + p.phase * 7, gy + p.phase * 5, t * 0.6), amp = p.kind ? 2 : 0.65;
        gx += cx * amp; gy += cy * amp;
        if (still) { p.x = gx; p.y = gy; } else {
          const k = (0.045 * p.weight) / (1 + energy * 0.12 * (1.2 - p.weight));
          p.vx += (gx - p.x) * k + cx * energy * 0.05 * (1.3 - p.weight);
          p.vy += (gy - p.y) * k + cy * energy * 0.05 * (1.3 - p.weight);
          p.vx *= 0.86; p.vy *= 0.86; p.x += p.vx; p.y += p.vy;
        }
        const al = Math.max(0.1, Math.min(1, 0.35 + (1 - Z / (Rd * 2)) * 0.35)) * (0.75 + 0.25 * Math.sin(t * 2 + p.phase * 3));
        ctx.fillStyle = p.kind === 0
          ? (p.warm ? `rgba(232,170,60,${al})` : p.phase > 7 ? `rgba(109,91,208,${al * 0.9})` : p.phase > 3 ? `rgba(53,117,212,${al})` : `rgba(74,160,240,${al})`)
          : (p.warm ? `rgba(224,160,48,${al * 0.85})` : p.phase > 5 ? `rgba(53,117,212,${al * 0.8})` : `rgba(109,91,208,${al * 0.7})`);
        const sz = p.size * pz * 1.4 * (size / 76);
        ctx.fillRect(p.x - sz / 2, p.y - sz / 2, sz, sz);
      }
      if (!still) raf = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(raf);
  }, [size]);

  // Esc closes; focus goes into the panel on open and back to the orb on close.
  const close = useCallback(() => { setOpen(false); button.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, close]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, start: pos, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    if (!d.moved) { d.moved = true; setDragging(true); }
    setPos(clampOrb({ right: d.start.right - dx, bottom: d.start.bottom - dy }, size, viewport(), minBottom));
  };
  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    suppressClick.current = true; // the click that follows a drag must not toggle the panel
    setDragging(false);
    setPos((p) => snapOrb(p, size, viewport(), minBottom));
  };

  const vw = ready ? window.innerWidth : 1440;
  const onLeft = vw - pos.right - size / 2 < vw / 2;
  // The panel opens on the orb's side, keeping a 16 px gutter on phones.
  const panelW = Math.min(360, vw - 32);
  const panelX = onLeft ? Math.min(Math.max(16, vw - pos.right - size), vw - 16 - panelW) : Math.min(Math.max(16, pos.right), vw - 16 - panelW);
  const S = Math.round(size * 2.9);
  return (
    <>
      {open && (
        <div ref={panel} id={panelId} role="dialog" aria-label={title} tabIndex={-1}
          className="orb-panel fixed z-[60] overflow-hidden rounded-2xl border border-line bg-surface/95 shadow-[0_30px_70px_rgba(18,24,38,.18)] backdrop-blur outline-none"
          style={{ width: panelW, bottom: pos.bottom + size + 14, ...(onLeft ? { left: panelX } : { right: panelX }) }}>
          <div className="flex items-start gap-3 px-4 pt-4">
            <p className="min-w-0 flex-1 font-display text-[17px] font-semibold tracking-tight">{title}</p>
            <button type="button" onClick={close} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-muted hover:text-foreground">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="px-4 pt-1 pb-4">{children}</div>
        </div>
      )}
      <div className="orb group fixed z-[70] print:hidden" data-testid="particle-orb"
        style={{ width: size, height: size, right: pos.right, bottom: pos.bottom, transition: dragging ? "none" : "right .6s cubic-bezier(.2,.9,.3,1.15), bottom .6s cubic-bezier(.2,.9,.3,1.15)" }}>
        <canvas ref={canvas} aria-hidden className="pointer-events-none absolute" style={{ width: S, height: S, left: (size - S) / 2, top: (size - S) / 2 }} />
        <span className={`pointer-events-none absolute top-1/2 -mt-4 whitespace-nowrap rounded-full bg-stage px-3 py-1.5 text-[13px] font-medium text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 ${onLeft ? "left-full ml-3" : "right-full mr-3"}`} aria-hidden>{label}</span>
        <button ref={button} type="button" aria-label={badge ? `${label}, ${badge}` : label} aria-expanded={open} aria-controls={open ? panelId : undefined}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
          onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } setOpen((o) => !o); }}
          className="absolute inset-0 cursor-grab touch-none rounded-full active:cursor-grabbing">
          {badge ? <span className="num absolute -top-0.5 -right-0.5 grid h-[22px] min-w-[22px] place-items-center rounded-full bg-surface px-1.5 text-xs font-bold text-accent-strong shadow-[0_2px_8px_rgba(18,24,38,.2)]">{badge}</span> : null}
        </button>
      </div>
    </>
  );
}
