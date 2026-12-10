"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { btnLine, field, Pill } from "@/components/admin/ui";
import { adminFetch } from "@/lib/client/admin";
import { ENQUIRY_STATUSES, enquiryStatusLabel } from "@/lib/b2b/taxonomy";

export interface EnquiryRow {
  id: string;
  reference: string;
  productTitle: string | null;
  productReference: string | null;
  company: string;
  contactName: string;
  email: string;
  country: string;
  quantity: number;
  requirements: string;
  phone: string | null;
  specs: string | null;
  branding: string | null;
  packaging: string | null;
  sampleRequired: boolean;
  targetDate: string | null;
  status: string;
  internalNote: string | null;
  createdAt: string;
}

const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function Row({ r }: { r: EnquiryRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(r.status);
  const [note, setNote] = useState(r.internalNote ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function save() {
    setBusy(true);
    setMsg("");
    const res = await adminFetch(`/api/admin/b2b/enquiries/${r.id}`, { method: "PATCH", body: { status, internalNote: note } });
    setBusy(false);
    setMsg(res.ok ? "Saved." : res.error);
    if (res.ok) router.refresh();
  }

  const extras: [string, string | null][] = [
    ["Preferred specifications", r.specs],
    ["Branding", r.branding],
    ["Packaging", r.packaging],
    ["Target date", r.targetDate],
    ["Phone / WhatsApp", r.phone],
    ["Sample", r.sampleRequired ? "Requested" : null],
  ];

  return (
    <li className="border-b border-hairline">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="grid w-full grid-cols-[1fr_auto] items-center gap-4 px-2 py-4 text-left hover:bg-cream/60 md:grid-cols-[7rem_1.2fr_1.6fr_auto_auto]">
        <span className="font-display text-[10px] tracking-[0.18em] text-cognac">{r.reference}</span>
        <span className="min-w-0 truncate">{r.company}<span className="block truncate text-xs text-taupe">{r.contactName}</span></span>
        <span className="hidden min-w-0 truncate text-sm md:block">{r.productTitle ?? "General enquiry"}<span className="block text-xs text-taupe">{r.quantity.toLocaleString("en-US")} pcs · {r.country}</span></span>
        <span className="hidden text-xs text-taupe md:block">{stamp.format(new Date(r.createdAt))}</span>
        <Pill status={status}>{enquiryStatusLabel(status)}</Pill>
      </button>
      {open && (
        <div className="grid gap-8 bg-cream/50 px-4 pb-8 pt-4 md:grid-cols-2">
          <dl className="space-y-3 text-sm">
            <div><dt className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Product</dt><dd>{r.productTitle ? `${r.productTitle} (${r.productReference})` : "General enquiry"}</dd></div>
            <div><dt className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Contact</dt><dd>{r.contactName} · <a className="text-cognac underline underline-offset-4" href={`mailto:${r.email}`}>{r.email}</a></dd></div>
            <div><dt className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Destination · quantity</dt><dd>{r.country} · {r.quantity.toLocaleString("en-US")} pieces</dd></div>
            <div><dt className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Requirements</dt><dd className="whitespace-pre-wrap">{r.requirements}</dd></div>
            {extras.filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><dt className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">{k}</dt><dd className="whitespace-pre-wrap">{v}</dd></div>
            ))}
          </dl>
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block font-display text-[10px] uppercase tracking-[0.28em] text-taupe">Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={field}>
                {ENQUIRY_STATUSES.map((s) => <option key={s} value={s}>{enquiryStatusLabel(s)}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1.5 block font-display text-[10px] uppercase tracking-[0.28em] text-taupe">Internal note</span>
              <textarea rows={4} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
            </label>
            <div className="flex items-center gap-4">
              <button type="button" className={btnLine} disabled={busy} onClick={save}>{busy && <Loader2 className="size-3.5 animate-spin" />} Save</button>
              <span className="text-xs text-taupe" aria-live="polite">{msg}</span>
            </div>
          </div>
        </div>
      )}
    </li>
  );
}

export default function EnquiryList({ rows }: { rows: EnquiryRow[] }) {
  if (!rows.length) return <p className="border-b border-hairline py-16 text-center text-sm text-taupe">No enquiries here yet.</p>;
  return <ul>{rows.map((r) => <Row key={r.id} r={r} />)}</ul>;
}
