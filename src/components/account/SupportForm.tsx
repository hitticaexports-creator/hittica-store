"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { btnPrimary, inputBase } from "@/components/ui/atoms";

const PRIORITIES = [
  { v: "LOW", l: "Low" },
  { v: "MEDIUM", l: "Normal" },
  { v: "HIGH", l: "High" },
  { v: "URGENT", l: "Urgent" },
];

export default function SupportForm({ orders }: { orders: { id: string; orderNumber: string }[] }) {
  const router = useRouter();
  const params = useSearchParams();
  const preselect = orders.some((o) => o.id === params.get("order")) ? params.get("order")! : "";
  const [form, setForm] = useState({ subject: "", message: "", orderId: preselect, priority: "MEDIUM" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not send your request");
      setForm({ subject: "", message: "", orderId: "", priority: "MEDIUM" });
      setMsg({ ok: true, text: "Ticket received. An atelier specialist will reply within one business day." });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : "Could not send your request" });
    } finally {
      setBusy(false);
    }
  }

  const select = `${inputBase} cursor-pointer [&>option]:bg-obsidian`;

  return (
    <form onSubmit={submit} className="border border-bone/10 p-6 sm:p-8">
      <p className="font-serif text-2xl italic">Raise a support ticket</p>
      <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        <label className="block sm:col-span-2">
          <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Subject</span>
          <input required maxLength={140} value={form.subject} onChange={set("subject")} className={inputBase} />
        </label>
        <label className="block">
          <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Related order</span>
          <select value={form.orderId} onChange={set("orderId")} className={select}>
            <option value="">None</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderNumber}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">Priority</span>
          <select value={form.priority} onChange={set("priority")} className={select}>
            {PRIORITIES.map((p) => (
              <option key={p.v} value={p.v}>
                {p.l}
              </option>
            ))}
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">How can we help?</span>
          <textarea
            required
            minLength={10}
            maxLength={4000}
            rows={5}
            value={form.message}
            onChange={set("message")}
            className={`${inputBase} resize-none`}
          />
        </label>
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`mt-6 text-sm ${msg.ok ? "text-gold" : "text-cognac"}`}>
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={busy} className={`${btnPrimary} mt-8`}>
        {busy ? "Sending…" : "Send to the atelier"}
      </button>
    </form>
  );
}
