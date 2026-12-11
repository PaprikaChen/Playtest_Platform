/**
 * Team contact card (/contact, the QR code on the deck and in the creator mascot).
 * Emails and LinkedIn are public already. The phone number and WeChat ID are read from the environment at request time
 * so they never land in this public repo: set CONTACT_PHONE / CONTACT_WECHAT on the deploy.
 */
export const REPO_URL = "https://github.com/PaprikaChen/Playtest_Platform";
export const CONTACT_URL = "https://playtestplatform-production.up.railway.app/contact";

export type TeamMember = {
  name: string;
  email: string;
  linkedin: string;
  phone?: string;
  wechat?: string;
};

export function team(env: Record<string, string | undefined> = process.env): TeamMember[] {
  return [
    {
      name: "Amilia",
      email: "amilia25@stanford.edu",
      linkedin: "https://www.linkedin.com/in/amilia-l-3255b0224/",
      phone: env.CONTACT_PHONE?.trim() || undefined,
      wechat: env.CONTACT_WECHAT?.trim() || undefined,
    },
    {
      name: "Paprika",
      email: "paprika@stanford.edu",
      linkedin: "https://www.linkedin.com/in/paprikachen10086/",
    },
  ];
}

/** "5162736901" → "(516) 273-6901" for US 10-digit numbers; anything else is shown as typed. */
export function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "");
  const ten = d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
  return ten.length === 10 ? `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` : raw;
}

/** tel: link with digits only (and a leading + if given). */
export function telHref(raw: string): string {
  const d = raw.replace(/\D/g, "");
  if (raw.trim().startsWith("+")) return `tel:+${d}`;
  return d.length === 10 ? `tel:+1${d}` : `tel:${d}`;
}
