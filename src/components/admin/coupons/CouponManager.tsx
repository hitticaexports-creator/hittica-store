"use client";

import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import Toggle from "@/components/admin/Toggle";
import { btnInk, btnLine, Field, field, labelText, Pill, td, th } from "@/components/admin/ui";
import Overlay from "@/components/ui/Overlay";
import { adminFetch, centsToInput } from "@/lib/client/admin";
import { formatMoney } from "@/lib/currency";
import type { AdminCoupon } from "@/lib/admin/queries";

const dayFmt = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const toDay = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function state(c: AdminCoupon): { key: string; label: string } {
  const now = Date.now();
  if (!c.isActive) return { key: "CLOSED", label: "Inactive" };
  if (c.expiresAt && new Date(c.expiresAt).getTime() < now) return { key: "CANCELLED", label: "Expired" };
  if (c.maxUses !== null && c.usedCount >= c.maxUses) return { key: "CANCELLED", label: "Used up" };
  if (c.startsAt && new Date(c.startsAt).getTime() > now) return { key: "PROCESSING", label: "Scheduled" };
  return { key: "PAID", label: "Live" };
}

type Draft = {
  code: string;
  description: string;
  discountType: "PERCENTAGE" | "FIXED";
  value: string;
  minOrderAmount: string;
  maxUses: string;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
};

const blank: Draft = {
  code: "",
  description: "",
  discountType: "PERCENTAGE",
  value: "10",
  minOrderAmount: "",
  maxUses: "",
  startsAt: "",
  expiresAt: "",
  isActive: true,
};

function fromCoupon(c: AdminCoupon): Draft {
  return {
    code: c.code,
    description: c.description ?? "",
    discountType: c.discountType,
    value: c.discountType === "PERCENTAGE" ? String(c.value) : centsToInput(c.value),
    minOrderAmount: centsToInput(c.minOrderAmount),
    maxUses: c.maxUses === null ? "" : String(c.maxUses),
    startsAt: toDay(c.startsAt),
    expiresAt: toDay(c.expiresAt),
    isActive: c.isActive,
  };
}

function CouponForm({ editing, onDone }: { editing: AdminCoupon | null; onDone: () => void }) {
  const router = useRouter();
  const [d, setD] = useState<Draft>(editing ? fromCoupon(editing) : blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await adminFetch(editing ? `/api/admin/coupons/${editing.id}` : "/api/admin/coupons", {
      method: editing ? "PUT" : "POST",
      body: d,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.refresh();
    onDone();
  }

  return (
    <form onSubmit={submit} className="p-7 sm:p-9">
      <p className="font-display text-[10px] uppercase tracking-[0.35em] text-cognac">{editing ? "Edit code" : "New code"}</p>
      <h2 className="mt-2 font-serif text-3xl">{d.code || "Promo code"}</h2>

      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        <Field label="Code">
          <input
            required
            data-autofocus
            value={d.code}
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))}
            placeholder="ATELIER15"
            className={`${field} font-display tracking-[0.14em]`}
          />
        </Field>
        <Field label="Internal description">
          <input value={d.description} onChange={(e) => set("description", e.target.value)} placeholder="15% off — spring newsletter" className={field} />
        </Field>

        <div className="sm:col-span-2">
          <span className={labelText}>Discount</span>
          <div className="flex flex-wrap gap-3">
            <div className="flex border border-hairline" role="radiogroup" aria-label="Discount type">
              {(["PERCENTAGE", "FIXED"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={d.discountType === t}
                  onClick={() => set("discountType", t)}
                  className={`px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] transition-colors ${
                    d.discountType === t ? "bg-ink text-canvas" : "text-taupe hover:text-ink"
                  }`}
                >
                  {t === "PERCENTAGE" ? "Percent %" : "Fixed $"}
                </button>
              ))}
            </div>
            <div className="relative w-36">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-taupe">{d.discountType === "FIXED" ? "$" : ""}</span>
              <input
                required
                inputMode="decimal"
                value={d.value}
                onChange={(e) => set("value", e.target.value)}
                aria-label={d.discountType === "FIXED" ? "Amount off in USD" : "Percent off"}
                className={`${field} ${d.discountType === "FIXED" ? "pl-7" : "pr-8"}`}
              />
              {d.discountType === "PERCENTAGE" && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-taupe">%</span>}
            </div>
          </div>
          {d.discountType === "FIXED" && <p className="mt-1.5 text-xs text-taupe">USD — converted at house rates for other currencies.</p>}
        </div>

        <Field label="Minimum order (USD)" hint="Leave blank for no minimum.">
          <input inputMode="decimal" value={d.minOrderAmount} onChange={(e) => set("minOrderAmount", e.target.value)} placeholder="—" className={field} />
        </Field>
        <Field label="Usage limit" hint={editing ? `Used ${editing.usedCount} ${editing.usedCount === 1 ? "time" : "times"} so far.` : "Blank = unlimited."}>
          <input inputMode="numeric" value={d.maxUses} onChange={(e) => set("maxUses", e.target.value.replace(/\D/g, ""))} placeholder="Unlimited" className={field} />
        </Field>
        <Field label="Starts">
          <input type="date" value={d.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={field} />
        </Field>
        <Field label="Expires" hint="Valid through the end of this day (UTC).">
          <input type="date" value={d.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} className={field} />
        </Field>
        <div className="sm:col-span-2">
          <Toggle checked={d.isActive} onChange={(v) => set("isActive", v)} label="Active" description="Inactive codes are rejected at checkout." />
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-5 text-sm text-cognac">
          {error}
        </p>
      )}
      <div className="mt-8 flex gap-3">
        <button type="submit" disabled={busy} className={btnInk}>
          {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />}
          {editing ? "Save code" : "Create code"}
        </button>
        <button type="button" onClick={onDone} className={btnLine}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function CouponManager({ coupons }: { coupons: AdminCoupon[] }) {
  const router = useRouter();
  const [modal, setModal] = useState<{ open: boolean; editing: AdminCoupon | null }>({ open: false, editing: null });
  const [removing, setRemoving] = useState<AdminCoupon | null>(null);
  const [rows, setRows] = useState(coupons);
  const [prevCoupons, setPrevCoupons] = useState(coupons);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Adopt fresh server data after router.refresh().
  if (coupons !== prevCoupons) {
    setPrevCoupons(coupons);
    setRows(coupons);
  }

  async function toggle(c: AdminCoupon, isActive: boolean) {
    setError(null);
    setRows((rs) => rs.map((r) => (r.id === c.id ? { ...r, isActive } : r)));
    const res = await adminFetch(`/api/admin/coupons/${c.id}`, { method: "PATCH", body: { isActive } });
    if (!res.ok) {
      setError(res.error);
      setRows((rs) => rs.map((r) => (r.id === c.id ? { ...r, isActive: !isActive } : r)));
    } else router.refresh();
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const res = await adminFetch(`/api/admin/coupons/${removing.id}`, { method: "DELETE" });
    setBusy(false);
    if (!res.ok) setError(res.error);
    setRemoving(null);
    router.refresh();
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <p className="text-xs text-taupe">
          {rows.filter((c) => state(c).label === "Live").length} live · {rows.length} total
        </p>
        <button type="button" onClick={() => setModal({ open: true, editing: null })} className={btnInk}>
          <Plus className="size-3.5" strokeWidth={1.5} /> New code
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-cognac">
          {error}
        </p>
      )}

      <div className="mt-4 overflow-x-auto border-y border-hairline" data-lenis-prevent>
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-hairline">
            <tr>
              <th className={th}>Code</th>
              <th className={th}>Discount</th>
              <th className={th}>Minimum</th>
              <th className={th}>Usage</th>
              <th className={th}>Validity</th>
              <th className={`${th} text-center`}>Active</th>
              <th className={th} />
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {rows.map((c) => {
              const s = state(c);
              return (
                <tr key={c.id} className="transition-colors hover:bg-stone/30">
                  <td className={td}>
                    <span className="font-display text-sm tracking-[0.14em]">{c.code}</span>
                    {c.description && <span className="block max-w-[220px] truncate text-xs text-taupe">{c.description}</span>}
                  </td>
                  <td className={`${td} tabular-nums`}>{c.discountType === "PERCENTAGE" ? `${c.value}% off` : `${formatMoney(c.value)} off`}</td>
                  <td className={`${td} tabular-nums text-taupe`}>{c.minOrderAmount ? formatMoney(c.minOrderAmount) : "—"}</td>
                  <td className={`${td} tabular-nums`}>
                    {c.usedCount}
                    <span className="text-taupe"> / {c.maxUses ?? "∞"}</span>
                  </td>
                  <td className={td}>
                    <Pill status={s.key}>{s.label}</Pill>
                    <span className="mt-1 block text-[11px] text-taupe">
                      {c.startsAt && `From ${dayFmt.format(new Date(c.startsAt))}`}
                      {c.startsAt && c.expiresAt && " · "}
                      {c.expiresAt ? `Until ${dayFmt.format(new Date(c.expiresAt))}` : !c.startsAt && "No expiry"}
                    </span>
                  </td>
                  <td className={`${td} text-center`}>
                    <span className="inline-flex">
                      <Toggle compact label={`${c.code} active`} checked={c.isActive} onChange={(v) => toggle(c, v)} />
                    </span>
                  </td>
                  <td className={`${td} text-right`}>
                    <div className="inline-flex gap-1">
                      <button type="button" onClick={() => setModal({ open: true, editing: c })} aria-label={`Edit ${c.code}`} className="grid size-8 place-items-center text-taupe hover:text-cognac">
                        <Pencil className="size-3.5" strokeWidth={1.25} />
                      </button>
                      <button type="button" onClick={() => setRemoving(c)} aria-label={`Delete ${c.code}`} className="grid size-8 place-items-center text-taupe hover:text-cognac">
                        <Trash2 className="size-3.5" strokeWidth={1.25} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-16 text-center text-sm text-taupe">
                  No promo codes yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Overlay open={modal.open} onClose={() => setModal({ open: false, editing: null })} label={modal.editing ? "Edit promo code" : "New promo code"} panelClassName="!max-w-2xl">
        {modal.open && <CouponForm key={modal.editing?.id ?? "new"} editing={modal.editing} onDone={() => setModal({ open: false, editing: null })} />}
      </Overlay>

      <Overlay open={!!removing} onClose={() => setRemoving(null)} label="Delete promo code" panelClassName="!max-w-md">
        <div className="p-8">
          <p className="font-display text-[10px] uppercase tracking-[0.35em] text-cognac">Delete code</p>
          <h2 className="mt-3 font-serif text-3xl">{removing?.code}</h2>
          <p className="mt-4 text-sm leading-relaxed text-taupe">
            The code stops working immediately and can&rsquo;t be restored. Past orders keep their discounts. To pause it instead, switch it off.
          </p>
          <div className="mt-8 flex gap-3">
            <button type="button" onClick={remove} disabled={busy} className={btnInk}>
              {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />} Delete
            </button>
            <button type="button" onClick={() => setRemoving(null)} className={btnLine}>
              Keep it
            </button>
          </div>
        </div>
      </Overlay>
    </div>
  );
}
