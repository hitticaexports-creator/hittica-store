"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { btnInk, Field, field } from "@/components/admin/ui";
import { ORDER_STATUSES, statusLabel, type OrderStatusKey } from "@/lib/admin/constants";
import { adminFetch } from "@/lib/client/admin";

const CLOSED: string[] = ["CANCELLED", "REFUNDED"];

/** Status, tracking and internal notes for one order. */
export default function OrderEditor({
  orderId,
  status: initialStatus,
  paymentStatus,
  trackingNumber: initialTracking,
  notes: initialNotes,
}: {
  orderId: string;
  status: string;
  paymentStatus: string;
  trackingNumber: string | null;
  notes: string | null;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState({ status: initialStatus, tracking: initialTracking ?? "", notes: initialNotes ?? "" });
  const [status, setStatus] = useState(initialStatus);
  const [tracking, setTracking] = useState(initialTracking ?? "");
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [restock, setRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const enteringClosed = CLOSED.includes(status) && !CLOSED.includes(saved.status);
  const canRestock = enteringClosed && paymentStatus === "PAID";
  const dirty = status !== saved.status || tracking !== saved.tracking || notes !== saved.notes;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await adminFetch<{ status: string; trackingNumber: string | null; notes: string | null; restocked: number; emailed: string | null }>(
      `/api/admin/orders/${orderId}`,
      { method: "PATCH", body: { status, trackingNumber: tracking, notes, restock: canRestock && restock } },
    );
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    const next = { status: res.data.status, tracking: res.data.trackingNumber ?? "", notes: res.data.notes ?? "" };
    setSaved(next);
    setStatus(next.status);
    setTracking(next.tracking);
    setNotes(next.notes);
    setMsg({
      ok: true,
      text: [
        res.data.restocked ? `Saved — ${res.data.restocked} units returned to stock.` : "Order updated.",
        res.data.emailed === "SHIPPED" ? "Dispatch email sent to the client." : null,
        res.data.emailed === "DELIVERED" ? "Delivery & review email sent to the client." : null,
      ]
        .filter(Boolean)
        .join(" "),
    });
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Status">
        <select value={status} onChange={(e) => setStatus(e.target.value as OrderStatusKey)} className={field}>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </Field>
      {(status === "SHIPPED" || status === "DELIVERED") && status !== saved.status && (
        <p className="-mt-2 text-xs text-taupe">Saving emails the client a {status === "SHIPPED" ? "dispatch notice" : "delivery note with a review link"}.</p>
      )}
      {status === "SHIPPED" && !tracking && <p className="-mt-2 text-xs text-cognac">Add a tracking number so the client can follow the parcel.</p>}
      {canRestock && (
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="mt-0.5 size-4 accent-[var(--ink)]" />
          <span>
            Return the items to stock
            <span className="block text-xs text-taupe">Adds each line&rsquo;s quantity back to its variant.</span>
          </span>
        </label>
      )}
      <Field label="Tracking number">
        <input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder="1Z999AA10123456784" className={`${field} font-display text-xs tracking-[0.08em]`} />
      </Field>
      <Field label="Internal notes" hint="Only visible to the atelier team.">
        <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className={`${field} resize-y text-[13px] leading-relaxed`} />
      </Field>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`text-sm ${msg.ok ? "text-ink" : "text-cognac"}`}>
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={busy || !dirty} className={`${btnInk} w-full py-3`}>
        {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />} Save changes
      </button>
    </form>
  );
}
