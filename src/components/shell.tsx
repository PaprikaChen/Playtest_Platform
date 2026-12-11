import Link from "next/link";
import { creatorPassword } from "@/lib/creator-auth";
import { listProjects } from "@/lib/repo";
import { REPO_URL } from "@/lib/site";
import { ParticleOrb } from "./particle-orb";
import { ProjectSwitcher } from "./project-switcher";
import { Logo } from "./ui";

/** Creator app shell: logo, game switcher, alpha notice, and the floating "say hi" mascot. */
export function Shell({ children, projectId }: { children: React.ReactNode; projectId?: string }) {
  const projects = listProjects().map((p) => ({ id: p.id, name: p.name }));
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
          <Link href="/projects" className="flex shrink-0 items-center gap-2.5 font-display text-[18px] font-semibold tracking-tight">
            <Logo /> Playmur
          </Link>
          <span className="hidden shrink-0 text-sm text-muted lg:block">Hear what players murmur.</span>
          <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
          <ProjectSwitcher projects={projects} currentId={projectId} />
          {creatorPassword()
            ? <span className="ml-auto hidden text-xs text-muted sm:block" title="One shared creator password; testers only need their invite link">Alpha, password-protected</span>
            : <span className="ml-auto hidden text-xs text-muted sm:block" title="No login yet: everything runs on this computer">Alpha, local only</span>}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 pb-28">{children}</main>
      <ParticleOrb label="Say hi to the team" title="Hi, we're the Playmur team" storageKey="orb:creator">
        <ContactPanel />
      </ParticleOrb>
    </div>
  );
}

/** What the mascot opens on creator pages. Plain links only: nothing here talks to an AI or collects data. */
function ContactPanel() {
  // Read at request time on the server, so a deploy can set it without a rebuild.
  const email = process.env.CONTACT_EMAIL?.trim();
  const row = "flex items-center gap-3 rounded-xl border border-line px-3.5 py-3 transition-colors hover:border-accent/40";
  return (
    <div className="space-y-2.5">
      <p className="text-sm text-muted">A student team at Stanford, building playtesting for web games.</p>
      {email && (
        <a href={`mailto:${email}`} className={row}>
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-strong" aria-hidden>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
          </span>
          <span className="min-w-0"><span className="block text-sm font-semibold">Email the team</span><span className="block truncate text-xs text-muted">{email}</span></span>
        </a>
      )}
      <a href={REPO_URL} target="_blank" rel="noreferrer" className={row}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-foreground" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-3.2 19.5c.5.1.7-.2.7-.5v-1.7c-2.8.6-3.4-1.3-3.4-1.3-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.5 1 1.5 1 .9 1.5 2.3 1.1 2.9.8.1-.6.3-1.1.6-1.3-2.2-.3-4.6-1.1-4.6-5a3.9 3.9 0 0 1 1-2.7 3.6 3.6 0 0 1 .1-2.7s.8-.3 2.7 1a9.4 9.4 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1 .5 1.4.2 2.4.1 2.7a3.9 3.9 0 0 1 1 2.7c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.8V21c0 .3.2.6.7.5A10 10 0 0 0 12 2z" /></svg>
        </span>
        <span className="min-w-0"><span className="block text-sm font-semibold">See how it&apos;s built</span><span className="block text-xs text-muted">our code and design notes on GitHub</span></span>
      </a>
      <a href="/contact" target="_blank" className={row}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-strong" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5a6.5 6.5 0 0 1 3 5.5" /></svg>
        </span>
        <span className="min-w-0"><span className="block text-sm font-semibold">Get in touch</span><span className="block text-xs text-muted">emails, LinkedIn and more for Amilia and Paprika</span></span>
      </a>
    </div>
  );
}
