import { cookies } from "next/headers";
import { CREATOR_COOKIE, creatorPassword, creatorToken, sameString } from "./creator-auth";

/**
 * Whether this request comes from a creator, for pages that everyone can open (the homepage) and only change
 * their buttons. Without CREATOR_PASSWORD there is no gate, so everyone counts as a creator (local dev).
 * Never use this as an access check: middleware.ts does that.
 */
export async function isCreatorRequest(): Promise<boolean> {
  const password = creatorPassword();
  if (!password) return true;
  const cookie = (await cookies()).get(CREATOR_COOKIE)?.value ?? "";
  return !!cookie && sameString(cookie, await creatorToken(password));
}
