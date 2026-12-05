
export function Logo({ size = 26 }: { size?: number }) {
  // A rounded play button over a timeline, with one warm dot: the moment a tester spoke.
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" aria-hidden className="logo shrink-0">
      <defs>
        <linearGradient id="playtest-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4a87df" /><stop offset=".55" stopColor="#3575d4" /><stop offset="1" stopColor="#5b4fd6" />
        </linearGradient>
      </defs>
      <rect width="30" height="30" rx="9" fill="url(#playtest-logo)" />
      <rect x=".5" y=".5" width="29" height="29" rx="8.5" fill="none" stroke="#fff" strokeOpacity=".22" />
      <path className="logo-play" d="M12 8.2 20.4 13.2 12 18.2Z" fill="#fff" stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M7.5 23.2h15" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" strokeLinecap="round" />
      <circle className="logo-dot" cx="15" cy="23.2" r="2.6" fill="#ffd36b" stroke="#2c4fb8" strokeWidth="1.2" />
    </svg>
  );
}

/**
 * A labelled region: title + a few-word tag saying what it is for.
 * `flush` lets the body run edge to edge (tables, video, lists) while the header keeps its padding.
 */
export function Panel({ title, tag, action, children, className = "", id, flush = false, divided = false }: { title: string; tag: string; action?: React.ReactNode; children: React.ReactNode; className?: string; id?: string; flush?: boolean; divided?: boolean }) {
  return (
    <section id={id} className={`card ${flush ? "overflow-hidden p-0" : ""} ${className}`} aria-label={title}>
      <header className={`flex items-start gap-3 ${flush ? `px-5 pt-5 ${divided ? "border-b border-line pb-4" : "pb-4"}` : "mb-4"}`}>
        <div className="min-w-0 flex-1">
          <h2 className="h2">{title}</h2>
          <p className="tag mt-0.5">{tag}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

const STATUS: Record<string, { label: string; cls: string }> = {
  recording: { label: "Playing now", cls: "bg-accent-soft text-accent-strong" },
  processing: { label: "Processing", cls: "bg-warn-soft text-warn" },
  running: { label: "Running", cls: "bg-warn-soft text-warn" },
  pending: { label: "Waiting", cls: "bg-background text-muted" },
  ready: { label: "Answering", cls: "bg-accent-soft text-accent-strong" },
  done: { label: "Done", cls: "bg-ok-soft text-ok" },
  submitted: { label: "Submitted", cls: "bg-ok-soft text-ok" },
  skipped: { label: "Skipped", cls: "bg-background text-muted" },
  failed: { label: "Failed", cls: "bg-bad-soft text-bad" },
  abandoned: { label: "Left early", cls: "bg-warn-soft text-warn" },
};
export function Status({ value, label }: { value: string; label?: string }) {
  const s = STATUS[value] ?? { label: value, cls: "bg-background text-muted" };
  return <span className={`pill ${s.cls}`}>{label ? `${label}: ` : ""}{s.label}</span>;
}

export { fmtTime, fmtDate, fmtBytes } from "@/lib/format";
