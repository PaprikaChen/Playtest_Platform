/** The amber "you pointed here" marker (#57), drawn centred on (left%, top%) of its positioned parent. */
export function PinMarker({ left, top, size = "md", children }: { left: number; top: number; size?: "sm" | "md"; children?: React.ReactNode }) {
  const ring = size === "sm" ? "size-7 -left-3.5 -top-3.5" : "size-11 -left-5.5 -top-5.5";
  const dot = size === "sm" ? "size-3.5 -left-[7px] -top-[7px] border-2" : "size-5 -left-2.5 -top-2.5 border-[3px]";
  return (
    <span data-testid="pin-marker" className="pointer-events-none absolute size-0" style={{ left: `${left}%`, top: `${top}%` }}>
      <span aria-hidden className={`absolute rounded-full border-2 border-pin animate-ping motion-reduce:animate-none ${ring}`} />
      <span aria-hidden className={`absolute rounded-full border-white bg-pin shadow-[0_4px_14px_rgba(0,0,0,.45)] ${dot}`} />
      {children}
    </span>
  );
}
