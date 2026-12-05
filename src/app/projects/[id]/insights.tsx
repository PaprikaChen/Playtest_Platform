"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ClipPlayer } from "@/components/clip-player";
import { Panel } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import type { InsightDecision, InsightQuote, InsightsView, InsightTopic } from "@/lib/types";

const TOP = 3;
const SHUFFLE_MS = 4500;
const MAX_DECISION = 2000;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const kind = (q: InsightQuote) => (q.source === "typed" ? "Typed" : "Spoken");

/**
 * Insights tab (issue #27): every tester's comments on one build, grouped by topic. The grouping is cached per
 * build; the first visit groups automatically and later runs are the developer's call ("Regroup").
 * Quotes are always the stored utterances; the model only chose which ones go together.
 */
export function Insights({ projectId, initial }: { projectId: string; initial: InsightsView }) {
  const [view, setView] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  async function regroup() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/insights`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ buildId: view.buildId }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Grouping failed.");
      setView(body);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Could not reach the server. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  // First visit: group once on our own. The ref keeps React's dev double-effect from starting two runs.
  useEffect(() => {
    if (!started.current && !initial.run && initial.comments > 0) { started.current = true; void regroup(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setDecision = (index: number, d: InsightDecision | null) =>
    setView((v) => ({ ...v, topics: v.topics.map((t) => (t.index === index ? { ...t, decision: d } : t)) }));

  if (view.comments === 0) {
    return (
      <Panel title="Insights" tag="what testers of this build talked about">
        <div className="pb-4 pt-2 text-center">
          <p className="font-medium">No comments on this build yet</p>
          <p className="tag mt-1">Topics show up here once testers have played and spoken or typed comments. <Link href="?tab=share" className="font-medium text-accent-strong hover:underline">Get the invite link</Link></p>
        </div>
      </Panel>
    );
  }

  const top = view.topics.slice(0, TOP);
  const rest = view.topics.slice(TOP);
  const run = view.run;
  const byAi = run && run.provider !== "keywords";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="tag min-w-0 flex-1" aria-live="polite">
          {busy ? `Grouping ${plural(view.comments, "comment")} from ${plural(view.testers, "tester")}…`
            : !run ? "Not grouped yet."
            : byAi ? <>Grouped by AI ({run.model ?? run.provider}) <When t={run.created_at} />. It only picks which comments go together; every quote is the tester&apos;s exact words.</>
            : <>Grouped by keywords <When t={run.created_at} />{run.error ? ", because the AI model could not be reached" : ", since no AI model is set up"}. Every quote is the tester&apos;s exact words.</>}
        </p>
        <button type="button" className={view.newComments ? "btn-primary" : "btn-ghost"} disabled={busy} onClick={regroup}>
          {busy ? "Grouping…" : view.newComments ? `Regroup with ${plural(view.newComments, "new comment")}` : "Regroup"}
        </button>
      </div>
      {error && <p role="alert" className="rounded-xl bg-bad-soft px-4 py-2.5 text-sm text-bad">{error}</p>}

      <Panel title="Most mentioned" tag="the topics the most testers brought up">
        {top.length === 0 ? (
          <p className="tag pb-2">{busy ? "Finding topics…" : "No topics yet: the comments below did not group into any."}</p>
        ) : (
          <ol className="grid gap-4 lg:grid-cols-3">
            {top.map((t, i) => (
              <li key={`${run?.id}-${t.index}`} className="flex min-w-0 flex-col rounded-xl border border-line bg-background/50 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">{i + 1}</span>
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold leading-snug [overflow-wrap:anywhere]">{t.label}</h3>
                    <p className="tag">{t.testers} of {plural(view.testers, "tester")}, {plural(t.quotes.length, "comment")}</p>
                  </div>
                </div>
                <QuoteDeck quotes={t.quotes} />
                <div className="mt-auto pt-4"><DecisionBox projectId={projectId} buildId={view.buildId} runId={run?.id ?? ""} topic={t} onSaved={setDecision} /></div>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      {rest.length > 0 && (
        <Panel flush title="Other topics" tag="everything else testers brought up, open one to read it">
          <ul className="divide-y divide-line border-t border-line">
            {rest.map((t) => (
              <li key={`${run?.id}-${t.index}`}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-3 hover:bg-background/60">
                    <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{t.label}</span>
                    {t.decision && <span className="pill bg-ok-soft text-ok">Decision saved</span>}
                    <span className="tag shrink-0">{t.testers} of {plural(view.testers, "tester")}</span>
                    <span aria-hidden className="text-muted transition-transform group-open:rotate-90">›</span>
                  </summary>
                  <div className="space-y-3 px-5 pb-5">
                    <QuoteList quotes={t.quotes} />
                    <DecisionBox projectId={projectId} buildId={view.buildId} runId={run?.id ?? ""} topic={t} onSaved={setDecision} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {view.ungrouped.length > 0 && (
        <Panel flush title="Not in a topic" tag={view.newComments ? "includes comments added since the last grouping" : "comments that did not fit any topic"}>
          <details className="border-t border-line">
            <summary className="cursor-pointer list-none px-5 py-3 text-sm font-medium text-accent-strong hover:underline">Show {plural(view.ungrouped.length, "comment")}</summary>
            <div className="px-5 pb-5"><QuoteList quotes={view.ungrouped} /></div>
          </details>
        </Panel>
      )}

      {view.earlierDecisions.length > 0 && (
        <Panel title="Earlier decisions" tag="their topic is gone after regrouping, kept so nothing is lost">
          <ul className="space-y-2 text-sm">
            {view.earlierDecisions.map((d) => (
              <li key={d.id} className="rounded-lg bg-background px-3 py-2">
                <span className="font-medium">{d.label}:</span> <span className="[overflow-wrap:anywhere]">{d.text}</span>
                <span className="tag ml-2"><When t={d.updated_at} bare /></span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

/** A date in the viewer's timezone: rendered after hydration, since the server's timezone may differ. */
function When({ t, bare }: { t: number; bare?: boolean }) {
  const [s, setS] = useState("");
  useEffect(() => setS(fmtDate(t)), [t]);
  return <span suppressHydrationWarning>{s && (bare ? s : `on ${s}`)}</span>;
}

/** One topic's quotes as a stack that shuffles to the next tester every few seconds; pauses on hover or focus. */
function QuoteDeck({ quotes }: { quotes: InsightQuote[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (paused || still || quotes.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % quotes.length), SHUFFLE_MS);
    return () => clearInterval(t);
  }, [paused, still, quotes.length]);
  const n = quotes.length;
  const cur = quotes[i % n];
  return (
    <div className="mt-4 min-w-0" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
      <div className="grid grid-cols-[minmax(0,1fr)] pb-2">
        {quotes.map((q, k) => {
          const depth = (k - (i % n) + n) % n;
          return (
            <figure key={q.utterance_id} aria-hidden={depth !== 0} className="m-0 min-w-0 rounded-xl border border-line bg-surface p-4 shadow-[0_8px_24px_rgba(18,24,38,.07)] transition-[transform,opacity] duration-700 [grid-area:1/1]"
              style={{ transform: `translateY(${Math.min(depth, 2) * 7}px) scale(${1 - Math.min(depth, 2) * 0.035})`, opacity: depth > 2 ? 0 : 1 - depth * 0.25, zIndex: n - depth, pointerEvents: depth ? "none" : undefined }}>
              <blockquote className="[overflow-wrap:anywhere]">“{q.text}”</blockquote>
              <Byline q={q} />
            </figure>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <QuoteActions q={cur} />
        {n > 1 && (
          <span className="ml-auto flex items-center gap-1">
            <button type="button" className="btn px-2 py-1 text-muted hover:text-foreground" aria-label="Previous quote" onClick={() => setI((x) => (x - 1 + n) % n)}>‹</button>
            <span className="num tag" aria-live="polite">{(i % n) + 1} of {n}</span>
            <button type="button" className="btn px-2 py-1 text-muted hover:text-foreground" aria-label="Next quote" onClick={() => setI((x) => (x + 1) % n)}>›</button>
          </span>
        )}
      </div>
    </div>
  );
}

function QuoteList({ quotes }: { quotes: InsightQuote[] }) {
  return (
    <ul className="space-y-2">
      {quotes.map((q) => (
        <li key={q.utterance_id} className="rounded-xl border border-line bg-surface p-3">
          <blockquote className="text-sm [overflow-wrap:anywhere]">“{q.text}”</blockquote>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><Byline q={q} /><QuoteActions q={q} /></div>
        </li>
      ))}
    </ul>
  );
}

function Byline({ q }: { q: InsightQuote }) {
  return (
    <figcaption className="mt-2 flex min-w-0 items-center gap-2 text-xs text-muted">
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent-strong">{q.tester_name.slice(0, 1).toUpperCase()}</span>
      <span className="truncate font-medium text-foreground" title={q.tester_name}>{q.tester_name}</span>
      <span className="num shrink-0">{fmtTime(q.start_ms)}</span>
      <span className="shrink-0">{kind(q)}</span>
      {q.session_status === "abandoned" && <span className="pill shrink-0 bg-warn-soft text-warn">Left early</span>}
    </figcaption>
  );
}

/** 10 s replay (invariant 8) and a link to the session at that moment. */
function QuoteActions({ q }: { q: InsightQuote }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [q.utterance_id]);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      {q.has_recording && (
        <button type="button" className="font-medium text-accent-strong hover:underline" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? "Hide replay" : "Replay 10 s"}
        </button>
      )}
      <Link className="font-medium text-accent-strong hover:underline" href={`/sessions/${q.session_id}?at=${q.replay_start_ms}`}>Open session at {fmtTime(q.start_ms)}</Link>
      {open && (
        <div className="mt-1 w-full">
          <ClipPlayer src={`/api/sessions/${q.session_id}/recording`} startMs={q.replay_start_ms} endMs={q.replay_end_ms} momentMs={q.start_ms} audioOnly={q.audio_only}
            poster={q.audio_only ? undefined : `/api/sessions/${q.session_id}/thumbnail?ms=${q.start_ms}`} />
        </div>
      )}
    </div>
  );
}

function DecisionBox({ projectId, buildId, runId, topic, onSaved }: { projectId: string; buildId: string; runId: string; topic: InsightTopic; onSaved: (index: number, d: InsightDecision | null) => void }) {
  const saved = topic.decision?.text ?? "";
  const [text, setText] = useState(saved);
  const [state, setState] = useState<"idle" | "saving" | "error" | "stale">("idle");
  const [msg, setMsg] = useState("");
  const dirty = text.trim() !== saved;
  const id = `decision-${topic.index}`;

  async function save() {
    if (state === "saving" || !dirty) return;
    setState("saving");
    try {
      const res = await fetch(`/api/projects/${projectId}/insights/decision`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ buildId, runId, topic: topic.index, text }) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setState(res.status === 409 ? "stale" : "error"); setMsg(body.error ?? "Could not save."); return; }
      onSaved(topic.index, body.decision);
      setText(body.decision?.text ?? "");
      setState("idle");
    } catch {
      setState("error");
      setMsg("Could not reach the server. Your text is still here; try again.");
    }
  }

  return (
    <div>
      <label htmlFor={id} className="label">What we&apos;ll change</label>
      <textarea id={id} className="input min-h-16 resize-y" rows={2} maxLength={MAX_DECISION} value={text} placeholder="A short decision, e.g. make the exit easier to spot"
        onChange={(e) => { setText(e.target.value); if (state !== "saving") setState("idle"); }}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void save(); } }} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-primary py-1.5 text-xs" disabled={!dirty || state === "saving"} onClick={save}>{state === "saving" ? "Saving…" : saved && !text.trim() ? "Clear decision" : "Save decision"}</button>
        <span className="tag text-xs" aria-live="polite">
          {state === "stale" ? <>{msg} <button type="button" className="font-medium text-accent-strong hover:underline" onClick={() => location.reload()}>Reload</button></>
            : state === "error" ? <span className="text-bad">{msg}</span>
            : dirty ? "Not saved yet"
            : topic.decision ? <>Saved <When t={topic.decision.updated_at} /></> : ""}
        </span>
      </div>
    </div>
  );
}
