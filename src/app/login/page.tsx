import Link from "next/link";
import { Logo } from "@/components/ui";

export const dynamic = "force-dynamic";

/** Creator login for the shared-password gate (lib/creator-auth.ts). A plain form, so it works without JS. */
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/projects", error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="w-full max-w-sm">
        <Link href="/" className="mb-4 flex items-center gap-2.5 font-display text-[18px] font-semibold tracking-tight"><Logo /> Playmur</Link>
        <form method="post" action="/api/auth/login" className="card w-full">
          <h1 className="font-display text-2xl font-semibold tracking-tight">Developer login</h1>
          <p className="tag mt-1">For the people who make the games. Invited to play? <Link href="/#join" className="text-accent hover:underline">Open your invite link</Link> instead.</p>
          <input type="hidden" name="next" value={next} />
          <label htmlFor="password" className="label mt-5">Password</label>
          <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" className="input" />
          {error && <p role="alert" className="mt-2 text-sm text-bad">Wrong password.</p>}
          <button type="submit" className="btn-primary mt-4 w-full">Log in</button>
        </form>
      </div>
    </main>
  );
}
