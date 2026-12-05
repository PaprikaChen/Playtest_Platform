"use client";
import { useEffect, useRef, useState } from "react";
import { useMicLevel } from "./mic-meter";

const MIN_MS = 400; // shorter than this is a tap, not an answer
const MAX_MS = 60_000;

type State = "idle" | "starting" | "listening" | "writing" | "done" | "short" | "error";

function pickMime() {
  if (typeof MediaRecorder === "undefined") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
}

/**
 * "Hold to answer by voice" (#59). Hold (mouse or touch) or press Enter/Space twice to record a short answer; the
 * server transcribes it and the text is handed to `onText` for the answer box, where the tester can edit it.
 * Optional: any failure leaves a message here and typing/submitting untouched (invariant 3).
 */
export function VoiceAnswer({ sessionId, token, label, onText }: { sessionId: string; token: string; label: string; onText: (text: string) => void }) {
  const [state, setState] = useState<State>("idle");
  const [message, setMessage] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [viaKeyboard, setViaKeyboard] = useState(false);
  const level = useMicLevel(stream).level;
  const rec = useRef<{ recorder: MediaRecorder | null; chunks: Blob[]; startedAt: number; stopWanted: boolean; timer?: ReturnType<typeof setTimeout> }>({ recorder: null, chunks: [], startedAt: 0, stopWanted: false });
  const held = useRef(false);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);

  // Leaving the page mid-recording must release the microphone.
  useEffect(() => () => { rec.current.recorder?.stream.getTracks().forEach((t) => t.stop()); clearTimeout(rec.current.timer); }, []);

  const fail = (msg: string) => { setMessage(msg); setState("error"); };

  async function start() {
    if (state === "starting" || state === "listening" || state === "writing") return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return fail("This browser can't record here. Please type your answer.");
    rec.current = { recorder: null, chunks: [], startedAt: 0, stopWanted: false };
    setMessage("");
    setState("starting");
    let s: MediaStream;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      const name = (e as DOMException)?.name;
      return fail(name === "NotAllowedError" ? "Microphone access is blocked. Allow it in the address bar, or type your answer."
        : name === "NotFoundError" ? "No microphone found. Please type your answer." : "Couldn't start the microphone. Please type your answer.");
    }
    const mime = pickMime();
    const recorder = new MediaRecorder(s, mime ? { mimeType: mime } : undefined);
    rec.current.recorder = recorder;
    recorder.ondataavailable = (e) => { if (e.data.size) rec.current.chunks.push(e.data); };
    recorder.onstop = () => void finish(recorder);
    recorder.start(250);
    rec.current.startedAt = performance.now();
    setStream(s);
    setState("listening");
    rec.current.timer = setTimeout(stop, MAX_MS);
    // Let go before the microphone was ready: treat it as a tap.
    if (rec.current.stopWanted) stop();
  }

  function stop() {
    const r = rec.current;
    clearTimeout(r.timer);
    if (!r.recorder) { r.stopWanted = true; return; }
    if (r.recorder.state !== "inactive") r.recorder.stop();
  }

  async function finish(recorder: MediaRecorder) {
    recorder.stream.getTracks().forEach((t) => t.stop());
    setStream(null);
    const r = rec.current;
    r.recorder = null;
    if (performance.now() - r.startedAt < MIN_MS) { setState("short"); setMessage("Hold the button while you speak."); return; }
    setState("writing");
    const blob = new Blob(r.chunks, { type: recorder.mimeType || "audio/webm" });
    const res = await fetch(`/api/sessions/${sessionId}/voice-answer`, { method: "POST", headers: { "content-type": blob.type, "x-invite-token": token }, body: blob }).catch(() => null);
    if (!res) return fail("Couldn't reach the server. Try again, or type your answer.");
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return fail(body.error ?? "Couldn't write that down. Try again, or type your answer.");
    const text = String(body.text ?? "").trim();
    if (!text) return fail("Didn't catch any words. Try again a little closer to the mic.");
    onTextRef.current(text);
    setMessage("Added what you said. Edit it as you like.");
    setState("done");
  }

  const listening = state === "listening";
  const busy = state === "starting" || listening;
  const buttonLabel = listening ? (viaKeyboard ? "Listening, press again to finish" : "Listening, let go to finish") : state === "writing" ? "Writing it down" : "Hold to answer by voice";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <button type="button" data-testid="voice-answer" aria-pressed={busy} aria-label={`${buttonLabel} (${label})`} disabled={state === "writing"}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture?.(e.pointerId);
          held.current = true;
          setViaKeyboard(false);
          void start();
        }}
        onPointerUp={() => { if (held.current) { held.current = false; stop(); } }}
        onPointerCancel={() => { if (held.current) { held.current = false; stop(); } }}
        // Enter/Space arrive as a click with detail 0: press once to start, again to finish.
        onClick={(e) => { if (e.detail !== 0) return; setViaKeyboard(true); if (busy) stop(); else void start(); }}
        onContextMenu={(e) => e.preventDefault()}
        className={`inline-flex min-h-11 touch-none select-none items-center gap-2.5 rounded-full border py-1.5 pr-4 pl-1.5 text-sm font-medium transition-colors disabled:opacity-70 ${busy ? "border-accent bg-accent text-white" : "border-line bg-surface text-foreground hover:border-accent/40"}`}>
        <span aria-hidden className={`grid size-8 place-items-center rounded-full ${busy ? "bg-white/20" : "bg-accent-soft"}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={busy ? "#ffffff" : "var(--accent-strong)"} strokeWidth="2" strokeLinecap="round">
            <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z" /><path d="M19 11a7 7 0 0 1-14 0M12 18v3" />
          </svg>
        </span>
        {buttonLabel}
      </button>
      {listening && (
        <span aria-hidden className="flex h-7 items-center gap-[3px]" data-testid="voice-level">
          {[0.5, 0.8, 1, 0.7, 0.9, 0.6, 1, 0.75, 0.55, 0.85].map((k, i) => (
            <span key={i} className="w-[3px] rounded-full bg-accent transition-[height] duration-100" style={{ height: `${Math.max(3, Math.round(level * k * 26))}px` }} />
          ))}
        </span>
      )}
      <span role="status" className={`text-xs ${state === "error" ? "text-bad" : state === "done" ? "text-ok" : "text-muted"}`}>
        {state === "writing" ? "Writing down what you said…" : state === "done" ? <>✓ {message}</> : message}
      </span>
    </div>
  );
}
