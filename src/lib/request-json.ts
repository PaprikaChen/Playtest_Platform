/**
 * fetch + JSON for client forms. Never throws: a network failure or a non-JSON error page (proxy 502, 413) becomes a
 * message, so a busy button always comes back. Imported by client components: no server-only imports here.
 */
export type JsonResult<T> = { ok: true; body: T } | { ok: false; error: string };

export async function requestJson<T = Record<string, unknown>>(url: string, init?: RequestInit): Promise<JsonResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { ok: false, error: "Couldn't reach the server. Check your connection and try again." };
  }
  const body = (await res.json().catch(() => null)) as (T & { error?: unknown }) | null;
  if (res.ok && body) return { ok: true, body };
  if (body && typeof body.error === "string" && body.error) return { ok: false, error: body.error };
  if (res.status === 413) return { ok: false, error: "That file is too large." };
  return { ok: false, error: `Something went wrong (${res.status}). Please try again.` };
}
