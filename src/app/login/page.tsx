export const dynamic = "force-dynamic";

/** Creator login for the shared-password gate (lib/creator-auth.ts). A plain form, so it works without JS. */
export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/", error } = await searchParams;
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <form method="post" action="/api/auth/login" className="card w-full max-w-sm">
        <h1 className="font-display text-2xl font-semibold tracking-tight">Creator login</h1>
        <p className="tag mt-1">Testers don&apos;t need this: they open their invite link.</p>
        <input type="hidden" name="next" value={next} />
        <label htmlFor="password" className="label mt-5">Password</label>
        <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" className="input" />
        {error && <p role="alert" className="mt-2 text-sm text-bad">Wrong password.</p>}
        <button type="submit" className="btn-primary mt-4 w-full">Log in</button>
      </form>
    </main>
  );
}
