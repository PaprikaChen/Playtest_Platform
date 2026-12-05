"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fmtTime } from "@/lib/format";
import { framePctToBoxPct, visiblePins } from "@/lib/frame";
import { PinMarker } from "@/components/pin-marker";
import { Panel } from "@/components/ui";
import type { FramePin, Question, RecallPrompt, Utterance } from "@/lib/types";

/** A tester's frame pin (#57) with their own words from `utterances`. */
type ReviewPin = FramePin & { quote: string; source: string };

// Old sessions (before decision 0005's provenance) have inserted_as = null: show plain "Used".
function usedLabel(p: RecallPrompt) {
  if (p.inserted_as === "summary") return "Used AI wording";
  if (p.inserted_as === "quote") return "Used quote";
  return p.state === "inserted" ? "Used" : p.state === "dismissed" ? "Dismissed" : "Shown";
}

type Q = Question & { answer: { text: string; rating: number | null } | null; prompts: (RecallPrompt & { used: boolean; quote: string; moment_ms: number })[] };

export function ReviewPlayer({ sessionId, projectId, hasRecording, audioOnly, durationMs, startAtMs = 0, utterances, pins = [], questions }: { sessionId: string; projectId: string; hasRecording: boolean; audioOnly: boolean; durationMs: number; startAtMs?: number; utterances: Utterance[]; pins?: ReviewPin[]; questions: Q[] }) {
  const router = useRouter();
  const video = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);
  // Picture and element sizes, so pins land on the picture inside the letterboxed video.
  const [dims, setDims] = useState({ w: 0, h: 0, bw: 0, bh: 0 });
  const showPins = hasRecording && !audioOnly && pins.length > 0;
  useEffect(() => {
    const v = video.current;
    if (!v || !showPins) return;
    const measure = () => setDims({ w: v.videoWidth, h: v.videoHeight, bw: v.clientWidth, bh: v.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(v);
    v.addEventListener("loadedmetadata", measure);
    return () => { ro.disconnect(); v.removeEventListener("loadedmetadata", measure); };
  }, [showPins]);
  const pinOf = new Map(pins.map((p) => [p.prompt_id, p]));

  function seek(ms: number) {
    const v = video.current;
    if (!v) return;
    v.currentTime = ms / 1000;
    void v.play();
    v.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  // Pins are shown paused on their frame, so the developer sees exactly what the tester pointed at.
  function showPin(p: ReviewPin) {
    const v = video.current;
    if (!v) return;
    v.pause();
    v.currentTime = p.at_ms / 1000;
    setCurrent(p.at_ms);
    v.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  async function remove() {
    if (!confirm("Delete this session's recording, transcript and answers now? This cannot be undone.")) return;
    const res = await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
    // Go to the game page explicitly: router.back() leaves the app when the review was opened from a link.
    if (res.ok) router.push(`/projects/${projectId}`);
  }

  const active = utterances.findLast((u) => u.start_ms <= current);
  const kind = (u: Utterance) => (u.source === "typed" ? "Typed" : u.source === "voice" ? "Spoken" : "Live caption");
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        <Panel flush title="Recording" tag={audioOnly ? "voice only" : "screen + voice, one timeline"}>
          {hasRecording ? (
            <div className="relative">
              <video ref={video} src={`/api/sessions/${sessionId}/recording`} controls preload="metadata" className={`block w-full bg-stage ${audioOnly ? "h-14" : "aspect-video"}`}
                onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime * 1000)} onSeeked={(e) => setCurrent(e.currentTarget.currentTime * 1000)}
                // Cued, not played: the developer presses play when ready.
                onLoadedMetadata={(e) => { if (startAtMs) e.currentTarget.currentTime = startAtMs / 1000; }} />
              {/* Pins sit over the picture but never take clicks, so the native controls keep working. */}
              {showPins && visiblePins(pins, current).map((p) => {
                const at = framePctToBoxPct(p.x_pct, p.y_pct, dims.bw, dims.bh, dims.w, dims.h);
                // The label goes to the side with more room and never runs past the video's edge.
                const right = at.left <= 50;
                const room = dims.bw ? Math.max(80, dims.bw * ((right ? 100 - at.left : at.left) / 100) - 32) : 288;
                return (
                  <PinMarker key={p.id} left={at.left} top={at.top}>
                    <span style={{ maxWidth: Math.min(288, room) }} className={`absolute -top-3.5 w-max rounded-full bg-white px-2.5 py-1 text-xs font-medium text-foreground shadow-lg ${right ? "left-5" : "right-5"}`}>
                      <span className="block truncate"><span className="num mr-1 font-semibold text-warn">{fmtTime(p.at_ms)}</span>“{p.quote}”</span>
                    </span>
                  </PinMarker>
                );
              })}
            </div>
          ) : (
            <div className="grid aspect-video place-items-center bg-background text-sm text-muted">No recording: the tester turned capture off, or it failed</div>
          )}
          {durationMs > 0 && utterances.length > 0 && (
            <div className="border-t border-line px-5 py-4">
              <div className="mb-2 flex items-baseline gap-3">
                <h3 className="text-sm font-semibold">Moments</h3>
                <span className="tag">click to jump</span>
                <span className="ml-auto flex gap-3 text-xs text-muted">
                  <span className="flex items-center gap-1"><i className="inline-block size-2 rounded-full bg-accent-light" />Spoken</span>
                  <span className="flex items-center gap-1"><i className="inline-block size-2 rounded-full bg-warn" />Typed</span>
                  {showPins && <span className="flex items-center gap-1"><i className="inline-block size-2 rounded-full bg-pin ring-1 ring-warn/40" />Pointed</span>}
                </span>
              </div>
              <div className="relative h-8 rounded-lg bg-background" role="list" aria-label="Moments on the timeline">
                <div className="absolute inset-y-0 left-0 rounded-lg bg-accent-light/15" style={{ width: `${Math.min(100, (current / durationMs) * 100)}%` }} />
                {utterances.map((u) => (
                  <button key={u.id} type="button" role="listitem" title={`${fmtTime(u.start_ms)} ${kind(u)}: ${u.text}`} aria-label={`${fmtTime(u.start_ms)} ${kind(u)}: ${u.text}`}
                    onClick={() => seek(Math.max(0, u.start_ms - 2000))} disabled={!hasRecording}
                    className={`absolute top-1.5 h-5 w-2 -translate-x-1/2 rounded-full transition-transform hover:scale-125 ${u.source === "typed" ? "bg-warn" : "bg-accent-light"} ${active?.id === u.id ? "ring-2 ring-foreground/40" : ""}`}
                    style={{ left: `${Math.min(99.5, (u.start_ms / durationMs) * 100)}%` }} />
                ))}
                {showPins && pins.map((p) => (
                  <button key={p.id} type="button" role="listitem" title={`${fmtTime(p.at_ms)} Pointed at the screen: ${p.quote}`} aria-label={`${fmtTime(p.at_ms)} Pointed at the screen: ${p.quote}`}
                    onClick={() => showPin(p)}
                    className="absolute -top-1 size-3 -translate-x-1/2 rounded-full border-2 border-white bg-pin shadow transition-transform hover:scale-125"
                    style={{ left: `${Math.min(99.5, (p.at_ms / durationMs) * 100)}%` }} />
                ))}
              </div>
              <div className="num mt-1 flex justify-between text-[11px] text-muted"><span>0:00</span><span>{fmtTime(durationMs)}</span></div>
            </div>
          )}
          {showPins && (
            <div className="border-t border-line px-5 py-4" data-testid="review-pins">
              <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
                <h3 className="text-sm font-semibold">Pointed at</h3>
                <span className="tag">spots the tester marked on the screen</span>
              </div>
              <ul className="space-y-1">
                {pins.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => showPin(p)} className="flex w-full items-baseline gap-2 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-background">
                      <span aria-hidden className="size-2.5 shrink-0 translate-y-0.5 rounded-full border-2 border-white bg-pin ring-1 ring-warn/40" />
                      <span className="num shrink-0 text-xs font-semibold text-accent-strong">{fmtTime(p.at_ms)}</span>
                      <span className="min-w-0 italic [overflow-wrap:anywhere]">“{p.quote}”</span>
                      <span className="ml-auto shrink-0 text-xs text-muted">Show</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>

        <Panel title="Answers" tag="questionnaire responses">
          <ol className="space-y-5">
            {questions.map((q, i) => (
              <li key={q.id} className="space-y-2">
                <h3 className="flex gap-2.5 text-[15px] font-medium"><span className="num text-muted">{i + 1}</span>{q.prompt}</h3>
                <div className="space-y-2 pl-6">
                  {q.type === "rating" && (
                    <p className="flex items-center gap-1" aria-label={`Rating ${q.answer?.rating ?? "none"} of 5`}>
                      {[1, 2, 3, 4, 5].map((n) => <span key={n} className={`h-2 w-6 rounded-full ${q.answer?.rating && n <= q.answer.rating ? "bg-accent-light" : "bg-line"}`} />)}
                      <span className="num ml-2 text-sm font-medium">{q.answer?.rating ?? "–"} / 5</span>
                    </p>
                  )}
                  <p className="whitespace-pre-wrap text-sm">{q.answer?.text || <span className="text-muted">No answer</span>}</p>
                  {q.answer?.text && q.prompts.some((p) => p.inserted_as === "summary") && (
                    <p className="flex items-baseline gap-1.5 text-xs text-muted">
                      <span className="pill shrink-0 whitespace-nowrap bg-warn-soft text-warn">Includes AI wording</span>
                      <span>inserted from an AI rewording, maybe edited after</span>
                    </p>
                  )}
                  {q.prompts.length > 0 && (
                    <div className="rounded-xl bg-background p-2">
                      <p className="px-1.5 pb-1 text-xs text-muted">Reminders shown</p>
                      {q.prompts.map((p) => (
                        <button key={p.id} type="button" onClick={() => seek(p.replay_start_ms)} disabled={!hasRecording}
                          className="w-full rounded-lg px-1.5 py-1 text-left text-sm hover:bg-surface">
                          <span className="flex items-baseline gap-2">
                            <span className="num shrink-0 text-xs font-semibold text-accent-strong">{fmtTime(p.moment_ms)}</span>
                            <span className="truncate italic">“{p.quote}”</span>
                            {pinOf.has(p.id) && <span className="pill shrink-0 whitespace-nowrap bg-warn-soft text-warn">Pointed at the screen</span>}
                            <span className={`pill ml-auto shrink-0 ${p.inserted_as === "summary" ? "bg-warn-soft text-warn" : p.state === "inserted" || p.inserted_as ? "bg-ok-soft text-ok" : p.state === "dismissed" ? "bg-surface text-muted" : "bg-accent-soft text-accent-strong"}`}>{usedLabel(p)}</span>
                          </span>
                          {p.summary && (
                            <span className="mt-0.5 flex items-baseline gap-1.5 text-xs text-muted">
                              <span className="pill shrink-0 bg-accent-soft text-accent-strong">AI summary</span>
                              <span>{p.summary}</span>
                              {/* Testers see the AI wording only on request; this says whether they asked. */}
                              <span className="ml-auto shrink-0 whitespace-nowrap">{p.summary_revealed ? "opened by tester" : "not opened"}</span>
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <aside className="space-y-6 lg:sticky lg:top-20 lg:self-start">
        <Panel title="Timeline" tag="everything said or typed" action={<span className="pill num bg-background text-muted">{utterances.length}</span>} flush divided>
          <ol className="max-h-[55vh] divide-y divide-line overflow-y-auto">
            {utterances.length === 0 && <li className="p-5 text-sm text-muted">Nothing said or typed in this session</li>}
            {utterances.map((u) => (
              <li key={u.id}>
                <button type="button" onClick={() => seek(Math.max(0, u.start_ms - 2000))} disabled={!hasRecording}
                  className={`w-full px-5 py-3 text-left text-sm hover:bg-background ${active?.id === u.id ? "bg-accent-soft/60" : ""}`}>
                  <span className="mb-0.5 flex items-center gap-2 text-xs">
                    <span className="num font-semibold text-accent-strong">{fmtTime(u.start_ms)}</span>
                    <span className={`pill ${u.source === "typed" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent-strong"}`}>{kind(u)}</span>
                  </span>
                  {u.text}
                </button>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Data" tag="export or delete">
          <div className="space-y-2">
            <a className="btn-ghost w-full" href={`/api/sessions/${sessionId}/export`}>Download session (.zip)</a>
            <button className="btn-danger w-full" onClick={remove}>Delete session now</button>
          </div>
        </Panel>
      </aside>
    </div>
  );
}
