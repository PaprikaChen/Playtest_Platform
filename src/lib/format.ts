export const fmtTime = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const fmtDate = (t: number) => new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const fmtBytes = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.ceil(b / 1e3)} KB`);

/**
 * Join the parts of a sentence the transcriber split, verbatim. Chinese and Japanese have no spaces between words, so
 * no space is added after them; Korean does space its words, so Hangul is not in the set.
 */
export const joinQuotes = (parts: string[]) =>
  parts.map((t) => t.trim()).filter(Boolean)
    .reduce((a, t) => (!a ? t : /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]$/.test(a) ? a + t : `${a} ${t}`), "");
