import type { ReactNode } from "react";

export interface WaitStep { label: string; state: "done" | "active" | "todo" }

/**
 * Full-screen "please wait" with named steps and a small game-style animation (issue #44).
 * The animation ships with the platform (no per-game art) and stops under prefers-reduced-motion.
 * When `error` is set the steps stay visible, the animation stops and `actions` (e.g. Retry) are shown.
 */
export function WaitingScreen({ title, steps, detail, error, actions }: { title: string; steps: WaitStep[]; detail?: string; error?: string; actions?: ReactNode }) {
  const active = steps.find((s) => s.state === "active");
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-background/95 p-4 backdrop-blur-sm" data-testid="waiting-screen">
      <div className="card w-full max-w-sm text-center" role="dialog" aria-modal="true" aria-labelledby="waiting-title">
        <HopAnimation paused={Boolean(error)} className="mx-auto h-24 w-[214px]" />
        <h1 id="waiting-title" className="mt-4 font-display text-xl font-semibold tracking-tight">{title}</h1>
        <ol className="mt-4 space-y-2 text-left text-sm">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-2.5" aria-current={s.state === "active" ? "step" : undefined}>
              <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
                s.state === "done" ? "bg-ok text-white" : s.state === "active" ? (error ? "bg-bad text-white" : "bg-accent text-white") : "border border-line text-muted"
              }`}>{s.state === "done" ? "✓" : s.state === "active" ? (error ? "!" : "•") : ""}</span>
              <span className={s.state === "todo" ? "text-muted" : "font-medium"}>{s.label}</span>
              <span className="sr-only">{s.state === "done" ? "(done)" : s.state === "active" ? "(in progress)" : ""}</span>
            </li>
          ))}
        </ol>
        {/* Announce only the changing part. The active step is already on screen, so sighted users see only `detail`. */}
        <p className="mt-4 min-h-5 text-xs text-muted" role="status" aria-live="polite">
          {!error && (detail || (active && <span className="sr-only">{active.label}…</span>))}
        </p>
        {error && <p role="alert" className="mt-1 rounded-lg bg-bad-soft p-2.5 text-sm text-bad">{error}</p>}
        {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
        {!error && <p className="mt-3 text-[11px] text-muted">Please keep this tab open.</p>}
      </div>
    </div>
  );
}

/** A little block character hopping over coins that scroll past. Pure SVG + CSS, no assets. Also used small (#45). */
export function HopAnimation({ paused = false, className = "" }: { paused?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 160 72" className={`${className} ${paused ? "wait-paused" : ""}`} aria-hidden>
      <g className="wait-coins">
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={`translate(${30 + i * 48} 46)`}>
            <circle r="5" fill="#f5b83d" />
            <rect x="-1" y="-3" width="2" height="6" rx="1" fill="#d08a12" />
          </g>
        ))}
      </g>
      <line x1="0" y1="62.5" x2="160" y2="62.5" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" strokeDasharray="10 6" className="wait-ground" />
      <g className="wait-hop">
        <rect x="58" y="38" width="22" height="22" rx="6" fill="var(--accent-light)" />
        <rect x="64" y="45" width="3.5" height="5" rx="1.5" fill="#fff" />
        <rect x="71" y="45" width="3.5" height="5" rx="1.5" fill="#fff" />
        <rect x="63" y="54" width="12" height="2.5" rx="1.25" fill="var(--accent-strong)" opacity=".5" />
      </g>
    </svg>
  );
}
