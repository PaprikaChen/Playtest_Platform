/**
 * Reads an invite token out of whatever a player pasted into the homepage join box: a full invite link (any host),
 * a path, the bare token, or a whole copied message that contains the link. Pure (used by GET /join). Returns null
 * when the input isn't an invite, so the box can say so instead of navigating to a 404.
 * Tokens are 18 random bytes in base64url (repo.ts createInvite); 16–64 chars leaves room for future formats.
 */
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export function inviteTokenFrom(input: string): string | null {
  const s = input.trim();
  if (!s || s.length > 4000) return null;
  // A bare token, possibly with quotes or punctuation from the message it was copied out of.
  const bare = s.replace(/^["'“‘(<[]+|["'”’)>\].,;:!?。，！？]+$/gu, "");
  if (TOKEN.test(bare)) return bare;
  // A link, anywhere in the text: the token ends at the first character a token can't contain (".", ")", "。", space…).
  const m = /(?:^|\/)t\/([A-Za-z0-9_-]+)/.exec(s);
  return m && TOKEN.test(m[1]) ? m[1] : null;
}

/** Where `GET /join?link=…` sends the player: their tester page, or back to the homepage box with an error. */
export function joinRedirect(link: unknown): string {
  const token = typeof link === "string" ? inviteTokenFrom(link) : null;
  return token ? `/t/${token}` : "/?join=invalid#join";
}
