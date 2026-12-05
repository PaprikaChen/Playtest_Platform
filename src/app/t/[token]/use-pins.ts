"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClipPin, PinControls } from "@/components/clip-player";
import type { FramePin } from "@/lib/types";

/**
 * The tester's frame pins (#57), one per recall card. Changes show at once and are saved in the background,
 * one request at a time per card with only the latest state sent, so a quick move-then-remove can't land out of
 * order. Nothing here gates the questionnaire: a failed save only marks that card.
 */
export function usePins(sessionId: string, token: string) {
  const [pins, setPins] = useState<Record<string, ClipPin>>({});
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const want = useRef(new Map<string, ClipPin | null>());
  const busy = useRef(new Set<string>());
  const touched = useRef(new Set<string>());

  useEffect(() => {
    let stop = false;
    void fetch(`/api/sessions/${sessionId}/pins`, { headers: { "x-invite-token": token } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { pins: FramePin[] } | null) => {
        if (stop || !body) return;
        // Never overwrite a card the tester changed before this load returned.
        setPins((cur) => {
          const next = { ...cur };
          for (const p of body.pins) if (!touched.current.has(p.prompt_id)) next[p.prompt_id] = { x: p.x_pct, y: p.y_pct, atMs: p.at_ms };
          return next;
        });
      })
      .catch(() => {});
    return () => { stop = true; };
  }, [sessionId, token]);

  const sync = useCallback(async (promptId: string) => {
    if (busy.current.has(promptId)) return; // the running request re-checks `want` when it finishes
    busy.current.add(promptId);
    let ok = true;
    while (want.current.has(promptId)) {
      const pin = want.current.get(promptId)!;
      want.current.delete(promptId);
      const res = await fetch(`/api/sessions/${sessionId}/pins`, {
        method: pin ? "PUT" : "DELETE", keepalive: true,
        headers: { "content-type": "application/json", "x-invite-token": token },
        body: JSON.stringify(pin ? { promptId, atMs: pin.atMs, x: pin.x, y: pin.y } : { promptId }),
      }).catch(() => null);
      ok = Boolean(res?.ok);
    }
    busy.current.delete(promptId);
    setErrors((e) => ({ ...e, [promptId]: !ok }));
  }, [sessionId, token]);

  const controls = (promptId: string): PinControls => ({
    pin: pins[promptId] ?? null,
    error: errors[promptId],
    onChange: (pin) => {
      touched.current.add(promptId);
      setPins((cur) => {
        const next = { ...cur };
        if (pin) next[promptId] = pin; else delete next[promptId];
        return next;
      });
      want.current.set(promptId, pin);
      void sync(promptId);
    },
  });
  return { controls };
}
