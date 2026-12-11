"use client";

import { useState } from "react";

/** Copies a value (a WeChat ID has no link to open). Falls back to selecting nothing: the value stays visible. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* Clipboard blocked (http, old browser): the ID is on screen to type by hand. */
        }
      }}
      className="shrink-0 rounded-lg border border-line px-2.5 py-1 text-xs font-semibold text-accent-strong transition-colors hover:border-accent/40"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
