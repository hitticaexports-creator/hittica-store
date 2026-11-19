"use client";

import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { btnGhost, btnPrimary, inputBase } from "@/components/ui/atoms";

export interface AddressRow {
  id: string;
  label: string | null;
  name: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string | null;
  postalCode: string;
  country: string;
  phone: string | null;
  isDefault: boolean;
}

const EMPTY = { label: "", name: "", line1: "", line2: "", city: "", state: "", postalCode: "", country: "US", phone: "", isDefault: false };

export default function AddressBook({ addresses }: { addresses: AddressRow[] }) {
  const router = useRouter();
  const [adding, setAdding] = useState(addresses.length === 0);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [k]: k === "isDefault" ? e.target.checked : e.target.value }));

  async function call(url: string, init: RequestInit, key: string) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(url, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      router.refresh();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await call(
      "/api/account/addresses",
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) },
      "new",
    );
    if (ok) {
      setForm(EMPTY);
      setAdding(false);
    }
  }

  return (
    <div className="mt-10">
      {error && (
        <p role="alert" className="mb-6 text-sm text-cognac">
          {error}
        </p>
      )}

      {addresses.length > 0 && (
        <ul className="grid gap-5 md:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className={`flex flex-col border p-6 ${a.isDefault ? "border-gold/40" : "border-bone/10"}`}>
              <div className="flex items-center justify-between gap-4">
                <p className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">{a.label ?? "Address"}</p>
                {a.isDefault && (
                  <span className="font-display text-[9px] uppercase tracking-[0.3em] text-gold">Default</span>
                )}
              </div>
              <address className="mt-4 flex-1 text-sm not-italic leading-relaxed text-bone/75">
                <span className="font-serif text-xl text-bone">{a.name}</span>
                <br />
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ""}
                <br />
                {a.city}
                {a.state ? `, ${a.state}` : ""} {a.postalCode}
                <br />
                {a.country}
                {a.phone && (
                  <>
                    <br />
                    {a.phone}
                  </>
                )}
              </address>
              <div className="mt-6 flex gap-5 font-display text-[10px] uppercase tracking-[0.3em]">
                {!a.isDefault && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => call(`/api/account/addresses/${a.id}`, { method: "PATCH" }, a.id)}
                    className="text-bone/60 hover:text-gold"
                  >
                    Make default
                  </button>
                )}
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => {
                    if (window.confirm("Remove this address?")) {
                      call(`/api/account/addresses/${a.id}`, { method: "DELETE" }, a.id);
                    }
                  }}
                  className="text-bone/40 hover:text-cognac"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={submit} className="mt-10 border border-bone/10 p-6 sm:p-8">
          <p className="font-serif text-2xl italic">New address</p>
          <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
            <Field label="Label (e.g. Home)" value={form.label} onChange={set("label")} />
            <Field label="Full name" value={form.name} onChange={set("name")} required autoComplete="name" />
            <Field label="Address line 1" value={form.line1} onChange={set("line1")} required autoComplete="address-line1" className="sm:col-span-2" />
            <Field label="Address line 2" value={form.line2} onChange={set("line2")} autoComplete="address-line2" className="sm:col-span-2" />
            <Field label="City" value={form.city} onChange={set("city")} required autoComplete="address-level2" />
            <Field label="State / Region" value={form.state} onChange={set("state")} autoComplete="address-level1" />
            <Field label="Postal code" value={form.postalCode} onChange={set("postalCode")} required autoComplete="postal-code" />
            <Field label="Country (2-letter)" value={form.country} onChange={set("country")} required maxLength={2} autoComplete="country" />
            <Field label="Phone" value={form.phone} onChange={set("phone")} type="tel" autoComplete="tel" />
            <label className="flex items-center gap-3 self-end pb-3 text-sm text-bone/70">
              <input type="checkbox" checked={form.isDefault} onChange={set("isDefault")} className="accent-[#C5A059]" />
              Set as default
            </label>
          </div>
          <div className="mt-8 flex gap-3">
            <button type="submit" disabled={busy === "new"} className={btnPrimary}>
              {busy === "new" ? "Saving…" : "Save address"}
            </button>
            {addresses.length > 0 && (
              <button type="button" onClick={() => setAdding(false)} className={btnGhost}>
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className={`${btnGhost} mt-10`}>
          <Plus className="size-4" strokeWidth={1.25} /> Add an address
        </button>
      )}
    </div>
  );
}

function Field({
  label,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">{label}</span>
      <input {...props} className={inputBase} />
    </label>
  );
}
