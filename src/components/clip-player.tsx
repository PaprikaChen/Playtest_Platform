"use client";
import { useEffect, useRef, useState } from "react";
import { PinMarker } from "@/components/pin-marker";
import { framePctToBoxPct, nudgePin, pointToFramePct } from "@/lib/frame";
import { fmtTime } from "@/lib/format";

/** A frame pin as the player sees it: % of the picture and the recording time it points at. */
export interface ClipPin { x: number; y: number; atMs: number }
/** "Point at the frame" (#57): pass these to let the tester pin the paused frame. */
export interface PinControls {
  pin: ClipPin | null;
  /** Place/move (a pin) or remove (null). Saving happens elsewhere and never blocks the questionnaire. */
  onChange: (pin: ClipPin | null) => void;
  error?: boolean;
}

/**
 * Plays one slice of the session recording (e.g. 5 s before → 5 s after a comment).
 * `poster` is a server-rendered frame at the moment; the video is only fetched on play.
 * With `pinning`, a paused frame can be clicked, tapped or keyed (Enter, arrows, Delete) to point at something.
 */
export function ClipPlayer({ src, startMs, endMs, momentMs, audioOnly, poster, pinning }: { src: string; startMs: number; endMs: number; momentMs: number; audioOnly?: boolean; poster?: string; pinning?: PinControls }) {
  const ref = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  // "loading": play() was asked for but hasn't started yet (slow network). Clicks then wait, so a second click can't
  // restart the clip instead of pausing it (seen on CI).
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused" | "error">("idle");
  const [played, setPlayed] = useState(false);
  const [progress, setProgress] = useState(0);
  // The picture's real size (video or poster), so pins are % of the picture, not of the letterboxed box.
  const [dims, setDims] = useState({ w: 0, h: 0 });
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
  const [said, setSaid] = useState("");
  const canPin = Boolean(pinning) && !audioOnly;
  const pin = canPin ? pinning!.pin : null;

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onTime = () => {
      const t = v.currentTime * 1000;
      setProgress(Math.min(1, Math.max(0, (t - startMs) / (endMs - startMs))));
      if (t >= endMs) { v.pause(); setState("paused"); }
    };
    const onMeta = () => v.videoWidth && setDims({ w: v.videoWidth, h: v.videoHeight });
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    return () => { v.removeEventListener("timeupdate", onTime); v.removeEventListener("loadedmetadata", onMeta); };
  }, [startMs, endMs]);

  useEffect(() => {
    const el = box.current;
    if (!el || !canPin) return;
    const ro = new ResizeObserver(() => setBoxSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [canPin]);

  function toggle() {
    const v = ref.current;
    if (!v) return;
    if (state === "loading") return;
    if (state === "playing") { v.pause(); setState("paused"); return; }
    if (state === "idle" || v.currentTime * 1000 >= endMs - 50) v.currentTime = startMs / 1000;
    setState("loading");
    void v.play().then(() => { setPlayed(true); setState("playing"); })
      .catch((e) => setState((e as DOMException)?.name === "AbortError" ? "paused" : "error"));
  }

  const nowMs = () => Math.round((ref.current?.currentTime ?? 0) * 1000);
  function place(p: { x: number; y: number }, atMs = nowMs()) {
    pinning!.onChange({ ...p, atMs });
    setSaid(`Marker placed at ${fmtTime(atMs)}.`);
  }
  function remove() {
    pinning!.onChange(null);
    setSaid("Marker removed.");
  }
  // Paused: a click or tap points at the frame. Keyboard "clicks" (Enter/Space, detail 0) place it in the centre.
  function onFrameClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (state !== "paused" || !canPin) return toggle();
    if (e.detail === 0) { if (!pin) place({ x: 50, y: 50 }); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const p = pointToFramePct(e.clientX, e.clientY, { left: r.left, top: r.top, width: r.width, height: r.height }, dims.w, dims.h);
    if (p) place(p);
  }
  function onFrameKey(e: React.KeyboardEvent) {
    if (state !== "paused" || !canPin) return;
    if ((e.key === "Delete" || e.key === "Backspace") && pin) { e.preventDefault(); remove(); return; }
    const next = nudgePin(pin ?? { x: 50, y: 50 }, e.key);
    if (next) { e.preventDefault(); place(pin ? next : { x: 50, y: 50 }, pin ? pin.atMs : nowMs()); }
  }

  if (state === "error") return <div className="aspect-video w-full rounded-lg bg-background grid place-items-center text-xs text-muted">Recording unavailable</div>;
  const pointing = canPin && state === "paused";
  const at = pin && framePctToBoxPct(pin.x, pin.y, boxSize.w, boxSize.h, dims.w, dims.h);
  return (
    <div className="space-y-1">
      <div ref={box} className="group relative aspect-video w-full overflow-hidden rounded-lg bg-stage">
        <video
          ref={ref}
          src={src}
          preload="none"
          playsInline
          className={`h-full w-full object-contain ${audioOnly ? "opacity-0" : ""}`}
          onError={() => state !== "idle" && setState("error")}
        />
        {poster && (state === "idle" || (state === "loading" && !played)) && (
          // eslint-disable-next-line @next/next/no-img-element -- server-rendered frame from our own API
          <img src={poster} alt={`Frame at ${fmtTime(momentMs)}`} loading="lazy" className="absolute inset-0 h-full w-full object-contain"
            onLoad={(e) => !dims.w && setDims({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })} />
        )}
        {audioOnly && <div className="absolute inset-0 grid place-items-center text-white/60 text-xs">🎙 audio only</div>}
        {at && state !== "playing" && <PinMarker left={at.left} top={at.top} size="sm" />}
        {/* One element across states, so keyboard focus survives play → pause → point. */}
        <button type="button" data-testid="clip-frame" onClick={onFrameClick} onKeyDown={onFrameKey}
          aria-label={pointing ? `Point at what you meant on this frame. ${pin ? "Arrow keys move the marker, Delete removes it." : "Enter places a marker in the middle, then arrow keys move it."}` : state === "playing" ? "Pause clip" : state === "loading" ? "Loading clip…" : `Replay ${fmtTime(startMs)} to ${fmtTime(endMs)}`}
          className={`absolute inset-0 grid touch-manipulation place-items-center ${pointing ? "cursor-crosshair focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-pin" : "cursor-pointer"}`}>
          {!pointing && (
            <span className={`grid size-10 place-items-center rounded-full bg-black/55 text-white backdrop-blur transition ${state === "playing" ? "opacity-0 group-hover:opacity-100" : "opacity-100 group-hover:scale-105"}`}>
              {state === "playing" ? "❚❚" : state === "loading" ? <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none" /> : "▶"}
            </span>
          )}
        </button>
        {pointing && (
          <button type="button" onClick={toggle} aria-label={`Play again from ${fmtTime(startMs)}`}
            className="absolute bottom-1.5 left-1.5 z-10 grid size-7 place-items-center rounded-full bg-black/60 text-[11px] text-white backdrop-blur hover:bg-black/75">▶</button>
        )}
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 rounded bg-black/60 px-1.5 py-0.5 num text-[11px] font-medium text-white">{fmtTime(pin && state !== "playing" ? pin.atMs : momentMs)}</span>
        <span className="pointer-events-none absolute bottom-0 left-0 h-0.5 bg-white/80" style={{ width: `${progress * 100}%` }} />
      </div>
      {canPin && (pin || pointing || pinning!.error) && (
        <p className="text-[11px] leading-snug text-muted" data-testid="pin-note">
          {pinning!.error ? <span className="text-bad">Couldn&apos;t save the marker. Point again to retry.</span>
            : pin ? <>You pointed at a spot. <button type="button" className="font-medium text-accent-strong hover:underline" onClick={remove}>Remove the marker</button></>
            : "Tap the picture to point at what you meant."}
        </p>
      )}
      <span className="sr-only" aria-live="polite">{said}</span>
    </div>
  );
}
