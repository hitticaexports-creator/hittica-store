"use client";

import { useState, useTransition } from "react";
import { startCheckoutAction } from "@/lib/portal/actions";

/** Test-mode card payment for a demo invoice. The amount is decided on the server; this only asks for a checkout page. */
export default function PayByCard({ invoiceId }: { invoiceId: string }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mt-3">
      <button type="button" disabled={pending} onClick={() => start(async () => {
        setErr(null);
        const r = await startCheckoutAction(invoiceId);
        if (r.ok && r.message?.startsWith("https://checkout.stripe.com/")) window.location.assign(r.message);
        else setErr(r.error ?? "Could not open the card page.");
      })} className="inline-flex bg-ink px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] text-canvas transition-colors hover:bg-cognac disabled:opacity-40">{pending ? "Opening…" : "Pay by card (Stripe test mode)"}</button>
      <p className="mt-2 text-xs text-taupe">Test mode only: use Stripe&rsquo;s test card. Nothing real is charged, and a test payment never opens the full portal.</p>
      {err && <p role="alert" className="mt-1 text-xs text-cognac">{err}</p>}
    </div>
  );
}
