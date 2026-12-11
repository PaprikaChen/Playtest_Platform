import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/ui";
import { formatPhone, team, telHref, type TeamMember } from "@/lib/contact";
import { REPO_URL } from "@/lib/site";
import { CopyButton } from "./copy-button";

// Phone and WeChat come from the environment at request time (see lib/contact.ts).
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact the Playmur team" };

/** Public contact card, opened from the QR code at demos. No login, no data collected. */
export default function ContactPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-md px-4 py-8 sm:py-12">
      <Link href="/" className="flex items-center gap-2.5 font-display text-[18px] font-semibold tracking-tight">
        <Logo /> Playmur
      </Link>
      <h1 className="mt-6 font-display text-3xl font-semibold tracking-tight">Say hi to the team</h1>
      <p className="mt-1.5 text-muted">
        Two Stanford students building playtesting for web games: testers just play and talk, developers hear every moment.
      </p>

      <div className="mt-6 space-y-4">
        {team().map((m) => <PersonCard key={m.name} member={m} />)}

        <section aria-labelledby="code-title" className="card">
          <h2 id="code-title" className="font-display text-lg font-semibold">The code</h2>
          <p className="tag">Open source: code, design notes and our AI log</p>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={`${row} mt-3`}>
            <Icon kind="github" />
            <Detail label="GitHub" value="PaprikaChen/Playtest_Platform" />
          </a>
        </section>
      </div>

      <section aria-labelledby="share-title" className="mt-6 flex items-center gap-4 rounded-2xl border border-dashed border-line p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG, no optimisation needed */}
        <img src="/contact-qr.svg" alt="QR code that opens this page" width={88} height={88} className="size-[88px] shrink-0 rounded-lg" />
        <div className="min-w-0">
          <h2 id="share-title" className="text-sm font-semibold">Pass it on</h2>
          <p className="tag">A friend can scan this to open the same card.</p>
        </div>
      </section>
    </main>
  );
}

const row = "flex min-h-12 items-center gap-3 rounded-xl border border-line px-3 py-2.5 transition-colors hover:border-accent/40";

function PersonCard({ member: m }: { member: TeamMember }) {
  return (
    <section aria-labelledby={`p-${m.name}`} className="card">
      <div className="flex items-center gap-3">
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-accent-light to-[#5b4fd6] font-display text-lg font-semibold text-white">
          {m.name[0]}
        </span>
        <div className="min-w-0">
          <h2 id={`p-${m.name}`} className="font-display text-xl font-semibold tracking-tight">{m.name}</h2>
          <p className="tag">Playmur team, Stanford</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2">
        <li>
          <a href={`mailto:${m.email}`} className={row}>
            <Icon kind="mail" />
            <Detail label="Email" value={m.email} />
          </a>
        </li>
        <li>
          <a href={m.linkedin} target="_blank" rel="noreferrer" className={row}>
            <Icon kind="linkedin" />
            <Detail label="LinkedIn" value={`${m.name} on LinkedIn`} />
          </a>
        </li>
        {m.phone && (
          <li>
            <a href={telHref(m.phone)} className={row}>
              <Icon kind="phone" />
              <Detail label="Phone" value={formatPhone(m.phone)} />
            </a>
          </li>
        )}
        {m.wechat && (
          <li className={row}>
            <Icon kind="wechat" />
            <Detail label="WeChat" value={m.wechat} />
            <span className="ml-auto" />
            <CopyButton value={m.wechat} label={`${m.name}'s WeChat ID`} />
          </li>
        )}
      </ul>
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <span className="min-w-0">
      <span className="block text-xs text-muted">{label}</span>
      <span className="block truncate text-sm font-semibold">{value}</span>
    </span>
  );
}

function Icon({ kind }: { kind: "mail" | "linkedin" | "phone" | "wechat" | "github" }) {
  const box = "grid size-9 shrink-0 place-items-center rounded-lg";
  const line = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (kind) {
    case "mail":
      return <span aria-hidden className={`${box} bg-accent-soft text-accent-strong`}><svg width="18" height="18" viewBox="0 0 24 24" {...line}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg></span>;
    case "phone":
      return <span aria-hidden className={`${box} bg-ok-soft text-ok`}><svg width="18" height="18" viewBox="0 0 24 24" {...line}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg></span>;
    case "linkedin":
      return <span aria-hidden className={`${box} bg-[#0a66c2] text-white`}><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5M3 9.5h4V21H3zM9.5 9.5h3.8v1.6h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.2c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V21h-4z" /></svg></span>;
    case "wechat":
      return <span aria-hidden className={`${box} bg-[#07c160] text-white`}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M9 4C5.1 4 2 6.6 2 9.8c0 1.8 1 3.4 2.6 4.5L4 16.5l2.6-1.3c.8.2 1.6.4 2.4.4h.6a5 5 0 0 1-.2-1.4C9.4 11 12.4 8.4 16 8.4h.5C15.8 5.9 12.7 4 9 4m-2.3 3.2a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8m4.6 0a.9.9 0 1 1 0 1.8.9.9 0 0 1 0-1.8M16 9.6c-3.3 0-6 2.2-6 4.9s2.7 4.9 6 4.9c.7 0 1.3-.1 1.9-.3l2.1 1.1-.5-1.8c1.5-.9 2.5-2.3 2.5-3.9 0-2.7-2.7-4.9-6-4.9m-2 2.6a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6m4 0a.8.8 0 1 1 0 1.6.8.8 0 0 1 0-1.6" /></svg></span>;
    case "github":
      return <span aria-hidden className={`${box} bg-foreground text-white`}><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.7 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.8V21c0 .3.2.6.7.5A10 10 0 0 0 12 2z" /></svg></span>;
  }
}
