import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import island from "@/assets/home/island.webp";
import islandSmall from "@/assets/home/island-small.webp";
import { Murmur } from "@/components/murmur";
import { Logo } from "@/components/ui";
import { DASHBOARD_PATH } from "@/lib/creator-auth";
import { isCreatorRequest } from "@/lib/creator-session";
import { REPO_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Playmur: hear what players murmur",
  description: "Share one link to your web game. Testers play in the browser while their screen, voice and comments land on one timeline.",
};

/**
 * Public homepage: one front door for both audiences. Developers get the pitch and a way into their games;
 * invited players get a box to open their invite link (it posts to /join, so it works without JS).
 * Shows nothing private: no game names, no counts.
 */
export default async function Home({ searchParams }: { searchParams: Promise<{ join?: string }> }) {
  const [{ join }, creator, h] = await Promise.all([searchParams, isCreatorRequest(), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "playmur.app";
  const email = process.env.CONTACT_EMAIL?.trim();
  const start = `${DASHBOARD_PATH}#new-game`;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-5 px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 font-display text-[18px] font-semibold tracking-tight">
            <Logo /> Playmur
          </Link>
          <nav aria-label="Sections" className="hidden gap-5 text-sm text-muted sm:flex">
            <a href="#how" className="hover:text-foreground">How it works</a>
            <a href="#players" className="hover:text-foreground">For players</a>
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {creator ? (
              <Link href={DASHBOARD_PATH} className="btn-primary">Your games</Link>
            ) : (
              <>
                <Link href="/login" className="btn-ghost">Developer login</Link>
                <Link href={start} className="btn-primary hidden sm:inline-flex">Start a playtest</Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero sky: the demo-day deck's golden hour. Decoration only; every word sits on a light part of the gradient. */}
        <div className="hero-sky relative overflow-hidden">
          {/* Clouds and far islands stay on the right half and the top edge, never behind the headline or the join box. */}
          <span className="cloud right-[34%] top-[7%] hidden h-4 w-20 opacity-70 lg:block" aria-hidden />
          <span className="cloud right-[6%] top-[30%] hidden h-6 w-36 opacity-70 lg:block" aria-hidden />
          <span className="cloud right-[40%] bottom-[9%] hidden h-5 w-28 opacity-50 lg:block" aria-hidden />
          <Image src={islandSmall} alt="" unoptimized className="pointer-events-none absolute right-2 top-14 hidden w-[96px] opacity-80 xl:block" />
          <Image src={islandSmall} alt="" unoptimized className="pointer-events-none absolute bottom-8 left-[47%] hidden w-[64px] opacity-60 lg:block" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pb-16 pt-10 sm:pb-40 md:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12">
          <div>
            <h1 className="font-display text-[40px] font-semibold leading-[1.04] tracking-tight sm:text-[54px]">
              Hear what players <span className="text-accent">murmur</span>.
            </h1>
            <p className="mt-5 max-w-[30em] text-base leading-relaxed text-muted sm:text-lg">
              Share one link to your web game. Testers play in the browser while their screen, voice and comments land on
              one timeline, so you see exactly where they got stuck.
            </p>
            <div className="mt-7 flex flex-wrap gap-2.5">
              <Link href={creator ? DASHBOARD_PATH : start} className="btn-primary px-[18px] py-[11px] text-[15px]">{creator ? "Go to your games" : "Start a playtest"}</Link>
              <a href="#how" className="btn-ghost px-[18px] py-[11px] text-[15px]">See how it works</a>
            </div>
            <p className="tag mt-3">For games that run in a web browser. In alpha.</p>

            <JoinBox host={host} invalid={join === "invalid"} />
          </div>

          <ProductPreview />
        </div>
        </div>

        <section id="how" aria-labelledby="how-title" className="scroll-mt-16 border-t border-line py-12 sm:py-[72px]">
          <div className="mx-auto max-w-6xl px-4">
            <h2 id="how-title" className="font-display text-[26px] font-semibold tracking-tight sm:text-[32px]">How it works</h2>
            <p className="mt-1.5 text-[15px] text-muted">From a ZIP to real player moments in three steps.</p>
            <ol className="mt-7 grid grid-cols-1 overflow-hidden rounded-2xl border border-line bg-surface md:grid-cols-3">
              <Step n={1} title="Upload your build" body="Drop in a ZIP of your web game and write a few questions.">
                <div className="rounded-lg border-[1.5px] border-dashed border-[#c9d0dc] bg-surface p-3 text-center font-medium text-accent">Upload web build (.zip)</div>
              </Step>
              <Step n={2} title="Share one link" body="Testers open it, agree to recording, and think out loud while they play.">
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate rounded-md border border-line bg-surface px-2 py-1.5 text-xs text-muted">{host}/t/Lvm520kcryeYGtnCASG2gxW0</span>
                  <span className="rounded-md bg-accent px-2.5 py-1.5 text-xs font-semibold text-white">Copy link</span>
                </div>
              </Step>
              <Step n={3} title="Review the moments" body="Jump to any comment in the video, and read answers in the tester's own words.">
                <p className="flex items-baseline gap-2"><span className="num font-semibold text-accent">0:04</span><span>wait, where do I go after the first platform?</span></p>
              </Step>
            </ol>
          </div>
        </section>

        <section id="players" aria-labelledby="players-title" className="scroll-mt-16 border-t border-line py-12 sm:py-[72px]">
          <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 md:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] md:gap-12">
            <div>
              <h2 id="players-title" className="font-display text-[26px] font-semibold tracking-tight sm:text-[32px]">For players</h2>
              <p className="mt-2.5 text-[17px] leading-relaxed text-muted">Got a link from a developer? Here&apos;s what happens when you open it.</p>
              <a href="#join" className="btn-ghost mt-5">Open your invite link</a>
            </div>
            <div className="relative">
            <Murmur pose="cheer" className="pointer-events-none absolute -top-[58px] right-6 hidden w-[84px] md:block" />
            <ul className="card relative divide-y divide-line p-6">
              <PlayerPromise icon="screen" title="Nothing records until you agree">You choose screen and mic on the first page, before the game starts.</PlayerPromise>
              <PlayerPromise icon="words" title="Your words stay yours">Answers are never filled in for you, and your comments are shown exactly as you said them.</PlayerPromise>
              <PlayerPromise icon="clock" title="Deleted after 7 days">Only that game&apos;s developer can see your session, and it&apos;s removed automatically.</PlayerPromise>
            </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-7 text-[13px] text-muted">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4">
          <span className="mr-auto flex items-center gap-2.5"><Murmur pose="sleep" className="w-9 shrink-0" />Playmur is a Stanford student project, in alpha.</span>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="hover:text-foreground">GitHub</a>
          {email && <a href={`mailto:${email}`} className="hover:text-foreground">Contact the team</a>}
        </div>
      </footer>
    </div>
  );
}

/** Players paste the link they were sent. A GET form to /join: works before hydration, errors come back as ?join=invalid. */
function JoinBox({ host, invalid }: { host: string; invalid: boolean }) {
  return (
    <form id="join" method="get" action="/join" aria-labelledby="join-title" className="mt-9 max-w-[460px] scroll-mt-20 rounded-2xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-accent-soft text-accent-strong" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01" /><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.4 2l1.1-1.5h7l1.1 1.5A3 3 0 0 0 22 15l-.7-6.4A4 4 0 0 0 17.3 5z" /></svg>
        </span>
        <div className="min-w-0">
          <h2 id="join-title" className="font-semibold">Invited to play a game?</h2>
          <p className="tag">Paste the link the developer sent you. No account needed.</p>
        </div>
      </div>
      <label htmlFor="invite-link" className="sr-only">Invite link</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input id="invite-link" name="link" required autoComplete="off" spellCheck={false} placeholder={`${host}/t/…`}
          aria-invalid={invalid || undefined} aria-describedby={invalid ? "invite-error" : undefined} className="input min-w-0" />
        <button type="submit" className="btn-ghost shrink-0 whitespace-nowrap">Open playtest</button>
      </div>
      {invalid && (
        <p id="invite-error" role="alert" className="mt-2 text-sm text-bad">
          That doesn&apos;t look like a playtest link. Copy the whole link from the developer&apos;s message and try again.
        </p>
      )}
    </form>
  );
}

/** A drawn-in-code example of a reviewed session (same pieces as the real review page), not a live widget. */
function ProductPreview() {
  const marks = [{ at: 12, typed: true }, { at: 40, now: true }, { at: 68 }, { at: 86, typed: true }];
  return (
    <figure className="relative m-0 mt-10 sm:mb-[24%] sm:mt-0" aria-label="Example: a tester's spoken comment, pinned to the moment it happened in the recording">
      {/* The preview stands on a floating island with Murmur waving at its corner (from sm up; too tight on phones). */}
      <Image src={island} alt="" unoptimized aria-hidden className="pointer-events-none absolute left-1/2 top-[55%] hidden w-[116%] max-w-none -translate-x-1/2 sm:block" />
      <Murmur pose="wave" bob className="pointer-events-none absolute -left-[6%] bottom-[-23%] z-10 hidden w-[24%] sm:block" />
      {/* Phones: a small Murmur sits on the card's top edge instead. */}
      <Murmur pose="wave" bob className="pointer-events-none absolute -top-[62px] right-4 z-10 w-[72px] sm:hidden" />
      <div className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_24px_48px_-24px_rgba(18,24,38,.18)]" aria-hidden>
        <div className="flex items-center gap-2 border-b border-line px-4 py-3 text-[13px]">
          <b className="font-semibold">Lantern Hop</b><span className="text-muted">Sam&apos;s session</span>
          <span className="pill ml-auto bg-ok-soft text-ok">Submitted</span>
        </div>
        <div className="relative aspect-video overflow-hidden bg-stage">
          <p className="absolute inset-x-0 top-2.5 text-center text-xs font-semibold text-white/90">Level 1 · Lanterns 1/3</p>
          <p className="absolute right-3 top-2.5 flex items-center gap-1.5 text-[11px] font-semibold text-white"><i className="size-2 rounded-full bg-rec" />0:10</p>
          {[["10%", "22%", "20%"], ["40%", "38%", "18%"], ["68%", "54%", "20%"]].map(([l, b, w]) => (
            <span key={l} className="absolute h-[9px] rounded-sm bg-[#6c74c9]" style={{ left: l, bottom: b, width: w }} />
          ))}
          {[["18%", "34%"], ["48%", "50%"], ["77%", "66%"]].map(([l, b]) => (
            <span key={l} className="absolute size-[13px] rounded-full bg-pin shadow-[0_0_14px_4px_rgba(255,211,107,.35)]" style={{ left: l, bottom: b }} />
          ))}
          <span className="absolute h-[22px] w-[18px] -rotate-12 rounded-[6px_6px_4px_4px] bg-[#e9edf5]" style={{ left: "58%", bottom: "20%" }} />
        </div>
        <div className="px-4 pb-3.5 pt-3">
          <p className="flex items-center gap-2"><b className="text-sm font-semibold">Moments</b><span className="tag">click to jump</span></p>
          <div className="relative mt-2 h-[26px] rounded-lg bg-background">
            {marks.map((m) => (
              <span key={m.at} className={`absolute top-1.5 h-3.5 w-1.5 rounded-[3px] ${m.typed ? "bg-warn" : "bg-accent"} ${m.now ? "outline outline-[3px] outline-accent/25" : ""}`} style={{ left: `${m.at}%` }} />
            ))}
          </div>
        </div>
      </div>
      <figcaption className="relative mx-3 -mt-2 rounded-[14px] border border-line bg-surface px-4 py-3.5 shadow-[0_18px_36px_-18px_rgba(18,24,38,.25)] sm:absolute sm:bottom-[84px] sm:-right-6 sm:mx-0 sm:mt-0 sm:w-[300px]">
        <span className="flex items-center gap-2"><span className="num text-[13px] font-semibold text-accent">0:10</span><span className="pill bg-accent-soft text-accent-strong">Spoken</span></span>
        <span className="mt-1.5 block text-[15px] leading-snug">&ldquo;This jump is way too hard, I keep falling off.&rdquo;</span>
      </figcaption>
    </figure>
  );
}

function Step({ n, title, body, children }: { n: number; title: string; body: string; children: React.ReactNode }) {
  return (
    <li className="min-w-0 border-line p-6 [&:not(:first-child)]:border-t md:[&:not(:first-child)]:border-l md:[&:not(:first-child)]:border-t-0">
      <span className="grid size-7 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent-strong">{n}</span>
      <h3 className="mt-3.5 font-display text-[19px] font-semibold tracking-tight">{title}</h3>
      <p className="mt-1.5 text-[15px] leading-normal text-muted">{body}</p>
      <div className="mt-[18px] rounded-[10px] bg-background p-3 text-[13px]" aria-hidden>{children}</div>
    </li>
  );
}

const ICONS = {
  screen: <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>,
  words: <><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /><path d="M9 11h6M9 14h4" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
};

function PlayerPromise({ icon, title, children }: { icon: keyof typeof ICONS; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3.5 py-[18px] first:pt-0 last:pb-0">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-line bg-surface text-accent-strong" aria-hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">{ICONS[icon]}</svg>
      </span>
      <div>
        <h3 className="mb-0.5 font-semibold">{title}</h3>
        <p className="text-[15px] leading-normal text-muted">{children}</p>
      </div>
    </li>
  );
}
