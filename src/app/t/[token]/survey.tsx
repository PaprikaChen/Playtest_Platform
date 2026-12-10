"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ClipPlayer } from "@/components/clip-player";
import { ParticleOrb } from "@/components/particle-orb";
import { Logo } from "@/components/ui";
import { VoiceAnswer } from "./voice-answer";
import { HopAnimation } from "@/components/waiting-screen";
import { formatRemaining, type ReminderEstimate } from "@/lib/estimate";
import { fmtTime } from "@/lib/format";
import { collectMoments } from "@/lib/orb";
import type { Question } from "@/lib/types";
import { usePins } from "./use-pins";

interface Prompt { id: string; question_id: string; quote: string; hint: string; summary: string; summary_revealed: number; also: string[]; source: string; start_ms: number; replay_start_ms: number; replay_end_ms: number; state: string }
/** A comment no question picked up, offered at the end so nothing the tester said is lost. */
interface Moment { id: string; quote: string; source: string; start_ms: number; replay_start_ms: number; replay_end_ms: number }
interface Status { session: string; transcript: string; prompts: string; provider: string | null; error: string | null; estimate?: ReminderEstimate | null }
interface Ans { text: string; rating: number | null; promptIds: string[] }

/** Rendered with the page so the questions show before the first reminders request returns. */
export interface SurveyInitial { title: string; questions: Question[]; answers: (Ans & { questionId: string })[] }

const toAnswerMap = (list: (Ans & { questionId: string })[]) => Object.fromEntries(list.map(({ questionId, ...a }) => [questionId, a]));

export function Survey({ token, sessionId, projectName, audioOnly, initial, onSubmitted }: { token: string; sessionId: string; projectName: string; audioOnly: boolean; initial?: SurveyInitial; onSubmitted: () => void }) {
  const [questions, setQuestions] = useState<Question[]>(initial?.questions ?? []);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [others, setOthers] = useState<Moment[]>([]);
  // Comments left out of "Other things you mentioned" (filler, narration, fragments: issue #48), shown on request.
  const [hidden, setHidden] = useState<Moment[]>([]);
  const [showHidden, setShowHidden] = useState(false);
  const [othersByModel, setOthersByModel] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  // When reminders should be ready, counted down locally between polls (issue #45). Only ever moves earlier: a
  // later poll with a longer estimate must not make the countdown jump back up.
  const [deadline, setDeadline] = useState<number | null>(null);
  const [clock, setClock] = useState(0);
  const [hasRecording, setHasRecording] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Ans>>(() => (initial ? toAnswerMap(initial.answers) : {}));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const headers = { "content-type": "application/json", "x-invite-token": token };
  // "Point at the frame" (#57): optional markers on recall replays, saved in the background.
  const pins = usePins(sessionId, token);

  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const loaded = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    let stop = false;
    let delay = 2000;
    async function poll() {
      const res = await fetch(`/api/sessions/${sessionId}/recall-prompts`, { headers: { "x-invite-token": token } }).catch(() => null);
      if (stop) return;
      if (res?.ok) {
        const body = await res.json();
        setQuestions(body.questionnaire.questions);
        setTitle(body.questionnaire.title);
        setStatus(body.status);
        const est: ReminderEstimate | null = body.status.estimate ?? null;
        if (est) {
          const next = Date.now() + est.remainingMs;
          setDeadline((prev) => (prev == null ? next : Math.min(prev, next)));
        }
        setHasRecording(body.hasRecording);
        setPrompts(body.prompts);
        setOthers(body.otherMoments ?? []);
        setHidden(body.hiddenMoments ?? []);
        setOthersByModel(Boolean(body.othersByModel));
        if (!loaded.current) {
          // Restore saved drafts once (after a reload); never overwrite what the tester is typing. The page's own
          // copy can be one edit behind: a reload's keepalive save may land after the server rendered the page.
          loaded.current = true;
          if (!dirty.current) setAnswers(toAnswerMap(body.answers));
        }
        if (["done", "failed"].includes(body.status.prompts)) return;
      }
      // Keep polling while the page is open (long transcripts can take minutes), backing off to 10 s.
      setTimeout(poll, delay);
      delay = Math.min(10000, delay * 1.5);
    }
    void poll();
    return () => { stop = true; };
  }, [sessionId, token]);

  const waiting = Boolean(status?.estimate);
  useEffect(() => {
    if (!waiting) return;
    setClock(Date.now());
    const id = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(id);
  }, [waiting]);

  // Autosave drafts 1 s after the last edit. `unsaved` holds edits not yet confirmed by the server.
  const unsaved = useRef<Record<string, Ans> | null>(null);
  const save = useCallback(async (all: Record<string, Ans>, keepalive = false) => {
    const res = await fetch(`/api/sessions/${sessionId}/answers`, {
      method: "POST", headers: { "content-type": "application/json", "x-invite-token": token }, keepalive,
      body: JSON.stringify({ submit: false, answers: Object.entries(all).map(([questionId, a]) => ({ questionId, ...a })) }),
    }).catch(() => null);
    if (unsaved.current === all) unsaved.current = null;
    return Boolean(res?.ok);
  }, [sessionId, token]);

  useEffect(() => {
    // Only the tester's own edits are saved (never a restore). Drafts the page brought are complete, so an edit
    // made before the first poll can be saved as is.
    if (!dirty.current || (!loaded.current && !initial)) return;
    unsaved.current = answers;
    const t = setTimeout(async () => setSaved((await save(answers)) ? "saved" : "error"), 1000);
    return () => clearTimeout(t);
  }, [answers, save, initial]);

  // Reload/close inside the 1 s window must not lose the last edit: flush with a keepalive request.
  useEffect(() => {
    const flush = () => { if (unsaved.current) void save(unsaved.current, true); };
    addEventListener("pagehide", flush);
    return () => removeEventListener("pagehide", flush);
  }, [save]);

  const ans = (qid: string): Ans => answers[qid] ?? { text: "", rating: null, promptIds: [] };
  const setAns = (qid: string, patch: Partial<Ans>) => {
    dirty.current = true;
    setSaved("saving"); // never show "saved" while an edit is still waiting to be sent
    setAnswers((all) => ({ ...all, [qid]: { ...(all[qid] ?? { text: "", rating: null, promptIds: [] }), ...patch } }));
  };

  // "Hold to answer by voice" (#59): append to what is in the box now (it may have changed while transcribing).
  function appendSpoken(qid: string, spoken: string) {
    dirty.current = true;
    setSaved("saving");
    setAnswers((all) => {
      const a = all[qid] ?? { text: "", rating: null, promptIds: [] };
      return { ...all, [qid]: { ...a, text: a.text.trim() ? `${a.text.trimEnd()} ${spoken}` : spoken } };
    });
  }

  function setPromptState(p: Prompt, state: "inserted" | "dismissed" | "shown", insertedAs?: "quote" | "summary") {
    setPrompts((ps) => ps.map((x) => (x.id === p.id ? { ...x, state } : x)));
    // keepalive: an immediate reload must not cancel the card-state update.
    void fetch(`/api/sessions/${sessionId}/recall-prompts`, { method: "PATCH", headers, keepalive: true, body: JSON.stringify({ promptId: p.id, state, insertedAs }) });
  }
  // insertedAs tells the developer whether these words are the tester's quote or AI wording (decision 0005).
  function insert(p: Prompt, line: string, insertedAs: "quote" | "summary") {
    const a = ans(p.question_id);
    setAns(p.question_id, { text: a.text ? `${a.text.trimEnd()}\n${line}` : line, promptIds: [...new Set([...a.promptIds, p.id])] });
    setPromptState(p, "inserted", insertedAs);
  }
  const quoteLine = (p: { start_ms: number; quote: string }) => `At ${fmtTime(p.start_ms)} I said “${p.quote}”. `;
  // The AI wording is shown on request only, so it can't anchor the tester's answer by default.
  function reveal(p: Prompt) {
    setPrompts((ps) => ps.map((x) => (x.id === p.id ? { ...x, summary_revealed: 1 } : x)));
    void fetch(`/api/sessions/${sessionId}/recall-prompts`, { method: "PATCH", headers, keepalive: true, body: JSON.stringify({ promptId: p.id, reveal: true }) });
  }
  function addOther(m: Moment, questionIndex: number) {
    const q = questions[questionIndex];
    const a = ans(q.id);
    const line = quoteLine(m);
    setAns(q.id, { text: a.text ? `${a.text.trimEnd()}\n${line}` : line });
  }
  // Derived from the saved answers (not memory), so "added" survives a reload and nothing gets added twice.
  const addedTo = (m: Moment) => { const line = quoteLine(m).trim(); const k = questions.findIndex((q) => ans(q.id).text.includes(line)); return k >= 0 ? k + 1 : 0; };
  const questionNumber = (id: string) => questions.findIndex((q) => q.id === id) + 1;

  async function submit() {
    setBusy(true);
    setError("");
    // A network failure or a non-JSON error page must not leave the button stuck on "Submitting…".
    const res = await fetch(`/api/sessions/${sessionId}/answers`, {
      method: "POST", headers,
      body: JSON.stringify({ submit: true, answers: questions.map((q) => ({ questionId: q.id, ...ans(q.id) })) }),
    }).catch(() => null);
    setBusy(false);
    if (!res) return setError("Couldn't reach the server. Your answers are kept; try again.");
    if (!res.ok) return setError(((await res.json().catch(() => ({}))).error as string | undefined) ?? "Could not submit. Please try again.");
    onSubmitted();
  }

  // Until the first reminders response arrives, say they are on the way instead of showing an empty banner.
  const src = `/api/sessions/${sessionId}/recording?t=${encodeURIComponent(token)}`;
  const otherRow = (m: Moment) => (
    <li key={m.id} className="flex gap-3 rounded-lg border border-line bg-surface p-2.5">
      {hasRecording && (
        <div className="w-40 shrink-0 sm:w-48">
          <ClipPlayer src={src} poster={audioOnly ? undefined : `/api/sessions/${sessionId}/thumbnail?ms=${m.start_ms}&t=${encodeURIComponent(token)}`}
            startMs={m.replay_start_ms} endMs={m.replay_end_ms} momentMs={m.start_ms} audioOnly={audioOnly} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="text-sm leading-snug [overflow-wrap:anywhere]">
          <span className="num mr-1.5 text-xs font-semibold text-accent-strong">{fmtTime(m.start_ms)}</span><span className="mr-1.5 text-xs text-muted">{m.source === "typed" ? "you typed" : "you said"}</span>
          <span className="italic">“{m.quote}”</span>
        </p>
        {addedTo(m) ? (
          <p className="text-xs text-ok">Added to question {addedTo(m)} ✓</p>
        ) : (
          <select className="input w-auto max-w-full py-1 text-xs" aria-label={`Add “${m.quote}” to a question`} value=""
            onChange={(e) => { if (e.target.value !== "") addOther(m, Number(e.target.value)); }}>
            <option value="">Add to a question…</option>
            {questions.map((q, k) => <option key={q.id} value={k}>{`${k + 1}. ${q.prompt}`}</option>)}
          </select>
        )}
      </div>
    </li>
  );

  const pending = !status || !["done", "failed"].includes(status.prompts);
  const answeredCount = questions.filter((q) => { const a = ans(q.id); return a.text.trim() || a.rating; }).length;
  const moments = collectMoments(prompts, others, hidden);
  return (
    <main className="mx-auto max-w-3xl px-4 pt-10 pb-32">
      <header className="mb-6">
        <p className="tag flex items-center gap-2 [overflow-wrap:anywhere]"><Logo size={22} /><span>Game: <span className="font-medium text-foreground">{projectName}</span></span></p>
        <h1 className="mt-1 font-display text-4xl font-semibold tracking-tight [overflow-wrap:anywhere]">{title || "Questionnaire"}</h1>
        <div className={`mt-4 flex gap-2.5 rounded-xl p-3.5 text-sm ${pending ? "bg-warn-soft text-warn" : status?.prompts === "failed" ? "bg-bad-soft text-bad" : "bg-accent-soft text-accent-strong"}`}>
          {/* The progress view brings its own animation instead of the icon. */}
          {!(pending && status?.estimate) && <span aria-hidden className="mt-0.5">{pending ? "⏳" : status?.prompts === "failed" ? "⚠️" : "💡"}</span>}
          <p>
            {pending && !status?.estimate && "Finding the moments you commented on… You can start answering (and even submit) now; reminders will appear under each question when ready."}
            {pending && status?.estimate && <ReminderProgress estimate={status.estimate} remainingMs={deadline == null || !clock ? status.estimate.remainingMs : deadline - clock} />}
            {status?.prompts === "done" && <>Reminders are based only on what you said or typed. They&apos;re suggestions: insert, edit or dismiss them. &ldquo;Help me put this in words&rdquo; shows an AI rewording of your own comment, which may be imperfect. Nothing is filled in for you.{status.provider?.includes("placeholder") && <span className="opacity-70"> (Alpha: keyword matching stands in for the AI model.)</span>}</>}
            {status?.prompts === "failed" && "Reminders couldn't be generated this time. Your answers still work as normal."}
          </p>
        </div>
      </header>

      <ol className="space-y-5">
        {questions.map((q, i) => {
          const qp = prompts.filter((p) => p.question_id === q.id && p.state !== "dismissed");
          const a = ans(q.id);
          const answered = Boolean(a.text.trim() || a.rating);
          return (
            <li key={q.id} id={`question-${i + 1}`} className="card scroll-mt-6 p-0 overflow-hidden">
              <div className="p-5 space-y-3">
                <h2 className="flex gap-3 text-[15px] font-medium leading-snug">
                  <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${answered ? "bg-ok text-white" : "bg-background text-muted border border-line"}`}>{answered ? "✓" : i + 1}</span>
                  {q.prompt}
                </h2>
                {q.type === "rating" && (
                  <div className="flex flex-wrap items-center gap-1.5 pl-9" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" role="radio" aria-checked={a.rating === n} onClick={() => setAns(q.id, { rating: n })}
                        className={`size-10 rounded-lg border text-sm font-medium transition-colors ${a.rating === n ? "bg-accent text-white border-accent" : "border-line bg-surface hover:border-accent/40"}`}>{n}</button>
                    ))}
                    <span className="ml-2 text-xs text-muted">1 poor, 5 great</span>
                  </div>
                )}
                <div className="pl-9">
                  <textarea className="input min-h-[5.5rem]" rows={q.type === "rating" ? 2 : 3} value={a.text} onChange={(e) => setAns(q.id, { text: e.target.value })}
                    placeholder={q.type === "rating" ? "Why? (optional)" : "Your answer"} aria-label={`Answer to question ${i + 1}`} />
                  <div className="mt-2.5"><VoiceAnswer sessionId={sessionId} token={token} label={`question ${i + 1}`} onText={(t) => appendSpoken(q.id, t)} /></div>
                </div>
              </div>

              {qp.length > 0 && (
                <div className="border-t border-line bg-background/60 px-5 py-4">
                  <p className="mb-2.5 flex items-baseline gap-2 pl-9"><span className="text-sm font-semibold">From your playtest</span><span className="tag">moments you mentioned, replay or add</span></p>
                  <ul className="space-y-2.5 pl-9">
                    {qp.map((p) => (
                      <li key={p.id} className={`flex gap-3 rounded-lg border bg-surface p-2.5 transition-colors ${p.state === "inserted" ? "border-ok/40" : "border-line"}`}>
                        {hasRecording && (
                          <div className="w-40 shrink-0 sm:w-48">
                            <ClipPlayer src={src} poster={audioOnly ? undefined : `/api/sessions/${sessionId}/thumbnail?ms=${p.start_ms}&t=${encodeURIComponent(token)}`}
                              startMs={p.replay_start_ms} endMs={p.replay_end_ms} momentMs={p.start_ms} audioOnly={audioOnly} pinning={pins.controls(p.id)} />
                          </div>
                        )}
                        <div className="flex min-w-0 flex-1 flex-col">
                          <p className="text-sm leading-snug">
                            <span className="num mr-1.5 text-xs font-semibold text-accent-strong">{fmtTime(p.start_ms)}</span><span className="mr-1.5 text-xs text-muted">{p.source === "typed" ? "you typed" : "you said"}</span>
                            <span className="italic">“{p.quote}”</span>
                          </p>
                          <p className="mt-1 text-xs text-muted">{p.hint}</p>
                          {p.also.length > 0 && (
                            <p className="mt-1 text-xs text-muted">
                              Also relates to{" "}
                              {p.also.map((qid, k) => (
                                <span key={qid}>{k > 0 && ", "}<a className="font-medium text-accent-strong underline-offset-2 hover:underline" href={`#question-${questionNumber(qid)}`}>question {questionNumber(qid)}</a></span>
                              ))}
                            </p>
                          )}
                          {p.summary && p.summary_revealed === 1 && (
                            <p className="mt-1.5 rounded-lg bg-background px-2 py-1.5 text-xs">
                              <span className="pill mr-1.5 bg-accent-soft text-accent-strong" title="Written by AI from your own comment">One way to put it</span>
                              {p.summary}
                            </p>
                          )}
                          <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                            <button type="button" className="btn-ghost py-1 text-xs" disabled={p.state === "inserted"} onClick={() => insert(p, quoteLine(p), "quote")}>{p.state === "inserted" ? "Added ✓" : p.summary && p.summary_revealed === 1 ? "Add quote" : "Add to my answer"}</button>
                            {p.summary && p.summary_revealed !== 1 && p.state !== "inserted" && (
                              <button type="button" className="btn py-1 text-xs text-accent-strong hover:underline" onClick={() => reveal(p)} title="Shows an AI rewording of your own comment">Help me put this in words</button>
                            )}
                            {p.summary && p.summary_revealed === 1 && (
                              <button type="button" className="btn-ghost py-1 text-xs" disabled={p.state === "inserted"} onClick={() => insert(p, p.summary, "summary")} title="Inserts this wording into your answer; edit it to match what you mean.">Use this wording</button>
                            )}
                            <button type="button" className="btn py-1 text-xs text-muted hover:text-foreground" onClick={() => setPromptState(p, "dismissed")}>Dismiss</button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {(others.length > 0 || hidden.length > 0) && questions.length > 0 && (
        <section className="card mt-5 p-5" aria-labelledby="others-title">
          <p className="flex flex-wrap items-baseline gap-2"><span id="others-title" className="text-sm font-semibold">Other things you mentioned</span><span className="tag">not matched to a question, add one if it helps</span></p>
          {others.length > 0 ? (
            <ul className="mt-3 space-y-2.5">{others.map(otherRow)}</ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{othersByModel ? "Nothing else that sounded like feedback." : "Only very short comments are left."}</p>
          )}
          {hidden.length > 0 && (
            <>
              <button type="button" className="btn mt-3 px-0 py-1 text-xs text-accent-strong hover:underline" aria-expanded={showHidden} aria-controls="hidden-moments"
                onClick={() => setShowHidden(!showHidden)}>
                {showHidden ? "Hide the other comments" : `Show all comments (${hidden.length} more)`}
              </button>
              {showHidden && <ul id="hidden-moments" className="mt-2 space-y-2.5">{hidden.map(otherRow)}</ul>}
            </>
          )}
        </section>
      )}

      {/* Sits above the fixed footer so it never covers "Submit feedback". */}
      <ParticleOrb label="Your moments" title="Your moments" badge={moments.length || undefined} minBottom={92} storageKey="orb:tester">
        <p className="text-sm text-muted">Everything you said or typed while playing, in order.</p>
        {moments.length ? (
          <ol className="mt-3 max-h-[min(340px,50vh)] space-y-1 overflow-y-auto pr-1">
            {moments.map((m) => (
              <li key={`${m.start_ms}|${m.quote}`} className="flex gap-3 rounded-lg px-1 py-1.5">
                <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 ${m.source === "typed" ? "rounded-[3px] bg-warn" : "rounded-full bg-accent"}`} />
                <p className="min-w-0 text-sm leading-snug [overflow-wrap:anywhere]">
                  <span className="num mr-1.5 text-xs font-semibold text-accent-strong">{fmtTime(m.start_ms)}</span>
                  <span className="mr-1.5 text-xs text-muted">{m.source === "typed" ? "you typed" : "you said"}</span>
                  “{m.quote}”
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 rounded-lg bg-background px-3 py-2.5 text-sm text-muted">{pending ? "Your comments show up here once they are ready." : "You didn't say or type anything while playing. That's fine."}</p>
        )}
      </ParticleOrb>

      <footer className="fixed inset-x-0 bottom-0 border-t border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{answeredCount} of {questions.length} answered</p>
            <p className="text-xs text-muted truncate">{error ? <span role="alert" className="text-bad">{error}</span> : saved === "saving" ? "Saving draft…" : saved === "saved" ? "Draft saved. You can safely reload this page." : saved === "error" ? "Couldn't save draft; check your connection." : "Answers save automatically."}</p>
          </div>
          <div className="hidden h-1.5 w-32 overflow-hidden rounded-full bg-background sm:block" aria-hidden>
            <div className="h-full rounded-full bg-ok transition-all" style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }} />
          </div>
          <button className="btn-primary px-5 py-2.5" disabled={busy || !questions.length} onClick={submit}>{busy ? "Submitting…" : "Submit feedback"}</button>
        </div>
      </footer>
    </main>
  );
}

/** Stage + estimated time left while reminders are being prepared (issue #45). */
function ReminderProgress({ estimate, remainingMs }: { estimate: ReminderEstimate; remainingMs: number }) {
  const steps = [...(estimate.transcribes ? [["transcribing", "Transcribing what you said"]] : []), ["matching", "Matching your comments to the questions"]];
  const at = steps.findIndex(([k]) => k === estimate.stage);
  return (
    <span className="flex items-start gap-3" data-testid="reminder-progress">
      <HopAnimation className="h-9 w-20 shrink-0" />
      <span className="min-w-0">
        <span className="block font-medium">
          Preparing reminders from your playtest: <span className="num" aria-live="off">{formatRemaining(remainingMs)}</span>
        </span>
        <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
          {steps.map(([k, label], i) => (
            <span key={k} aria-current={i === at ? "step" : undefined} className={i < at ? "opacity-70" : i === at ? "font-semibold" : "opacity-60"}>
              {i < at ? "✓" : i === at ? "●" : "○"} {label}
            </span>
          ))}
        </span>
        <span className="mt-1 block">You can start answering (and even submit) now; reminders will appear under each question on their own.</span>
      </span>
    </span>
  );
}
