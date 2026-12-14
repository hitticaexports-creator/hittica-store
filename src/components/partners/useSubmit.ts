"use client";

import { useRef, useState } from "react";

type State = { phase: "idle" | "sending" | "done"; error: string | null; field: string | null; reference: string | null };

/**
 * Submits JSON with a per-form idempotency key. The key is kept until the server confirms,
 * so a retry after a dropped connection or double-click returns the same reference.
 */
export function useSubmit(endpoint: string) {
  const key = useRef<string>("");
  const [state, setState] = useState<State>({ phase: "idle", error: null, field: null, reference: null });

  async function submit(body: Record<string, unknown>) {
    if (state.phase === "sending") return;
    if (!key.current) key.current = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random().toString(36).slice(2)}`).replace(/[^A-Za-z0-9_-]/g, "");
    setState({ phase: "sending", error: null, field: null, reference: null });
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, idempotencyKey: key.current.padEnd(16, "0").slice(0, 64) }),
      });
      const data = (await res.json().catch(() => ({}))) as { reference?: string; error?: string; field?: string | null };
      if (res.ok && data.reference) {
        setState({ phase: "done", error: null, field: null, reference: data.reference });
        return true;
      }
      setState({ phase: "idle", error: data.error ?? "Something went wrong. Please try again.", field: data.field ?? null, reference: null });
    } catch {
      setState({ phase: "idle", error: "We couldn't reach the server. Check your connection and try again — your details are kept.", field: null, reference: null });
    }
    return false;
  }

  return { ...state, submit };
}
