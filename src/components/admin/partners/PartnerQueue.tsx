"use client";

import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { btnInk, btnLine, field, Pill } from "@/components/admin/ui";
import { adminFetch } from "@/lib/client/admin";
import { allowedFounderTargets, allowedRfqTargets, founderStatusLabel, nextFounderStatus, nextRfqStatus, rfqStatusLabel } from "@/lib/partners/journey";

export interface FounderRow {
  id: string; reference: string; fullName: string; email: string; country: string; phone: string | null; brandName: string | null;
  track: string; categories: unknown; stage: string; audience: string | null; message: string; status: string; internalNote: string | null; isTest: boolean; createdAt: string;
}
export interface RfqRow {
  id: string; reference: string; company: string; contactName: string; email: string; phone: string | null; country: string; businessType: string | null;
  isGeneral: boolean; timing: string; customisation: string | null; notes: string | null; status: string; internalNote: string | null; isTest: boolean; createdAt: string;
  items: { id: string; reference: string; title: string; quantity: number }[];
}

const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function Card({ kind, id, reference, title, sub, test, status, targets, label, next, note: initialNote, createdAt, children }: {
  kind: "founders" | "rfqs"; id: string; reference: string; title: string; sub: string; test: boolean; status: string; targets: readonly string[];
  label: (s: string) => string; next: string | null; note: string | null; createdAt: string; children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [st, setSt] = useState(status);
  const [note, setNote] = useState(initialNote ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function save(patch: { status?: string; internalNote?: string }) {
    setBusy(true); setMsg("");
    const res = await adminFetch<{ status: string }>(`/api/admin/partners/${kind}/${id}`, { method: "PATCH", body: patch });
    setBusy(false);
    if (!res.ok) return setMsg(res.error);
    setSt(res.data.status); setMsg("Saved."); router.refresh();
  }

  return (
    <li className="border border-hairline bg-cream">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="grid w-full grid-cols-[1fr_auto] items-center gap-3 p-4 text-left sm:grid-cols-[8rem_1fr_auto_9rem]">
        <span className="font-display text-[10px] uppercase tracking-[0.2em] text-cognac">{reference}</span>
        <span className="col-span-2 sm:col-span-1"><span className="font-serif text-xl">{title}</span> <span className="text-xs text-taupe">{sub}</span>{test && <span className="ml-2 border border-brass px-1.5 py-0.5 font-display text-[8px] uppercase tracking-[0.2em] text-brass">Test data</span>}</span>
        <Pill status={st}>{label(st)}</Pill>
        <span className="hidden text-right text-xs text-taupe sm:block">{stamp.format(new Date(createdAt))}</span>
      </button>
      {open && (
        <div className="grid gap-5 border-t border-hairline p-4 text-sm">
          {children}
          <div className="grid gap-3 sm:grid-cols-[auto_auto_1fr] sm:items-end">
            {next && <button type="button" disabled={busy} onClick={() => save({ status: next })} className={btnInk}>Advance to {label(next)}</button>}
            {targets.length > 0 && (
              <select aria-label="Move to" value="" disabled={busy} onChange={(e) => e.target.value && save({ status: e.target.value })} className={field}>
                <option value="">Move to…</option>
                {targets.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            )}
          </div>
          <div>
            <label className="mb-1.5 block font-display text-[10px] uppercase tracking-[0.28em] text-taupe" htmlFor={`n-${id}`}>Internal note</label>
            <textarea id={`n-${id}`} rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
            <button type="button" disabled={busy} onClick={() => save({ internalNote: note })} className={`${btnLine} mt-2`}>{busy ? <Loader2 size={14} className="animate-spin" /> : null}Save note</button>
            {msg && <span role="status" className="ml-3 text-xs text-taupe">{msg}</span>}
          </div>
        </div>
      )}
    </li>
  );
}

const kv = (k: string, v: React.ReactNode) => v ? <div><dt className="font-display text-[9px] uppercase tracking-[0.26em] text-taupe">{k}</dt><dd className="mt-1 whitespace-pre-line">{v}</dd></div> : null;

export default function PartnerQueue({ founders, rfqs }: { founders: FounderRow[]; rfqs: RfqRow[] }) {
  const [tab, setTab] = useState<"founders" | "rfqs">("founders");
  return (
    <>
      <div role="tablist" aria-label="Submission type" className="flex gap-1 border-b border-hairline">
        {([["founders", `Founder applications (${founders.length})`], ["rfqs", `B2B quote requests (${rfqs.length})`]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-3 font-display text-[10px] uppercase tracking-[0.24em] ${tab === k ? "border-b border-brass text-ink" : "text-taupe hover:text-ink"}`}>{l}</button>
        ))}
      </div>
      <ul className="mt-6 grid gap-3">
        {tab === "founders" && (founders.length === 0 ? <li className="p-8 text-center text-sm text-taupe">No founder applications yet.</li> : founders.map((r) => (
          <Card key={r.id} kind="founders" id={r.id} reference={r.reference} title={r.fullName} sub={`${r.country} · ${r.track.toLowerCase()}`} test={r.isTest} status={r.status}
            targets={allowedFounderTargets(r.status)} label={founderStatusLabel} next={nextFounderStatus(r.status)} note={r.internalNote} createdAt={r.createdAt}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {kv("Email", r.email)}{kv("Phone", r.phone)}{kv("Brand", r.brandName)}{kv("Stage", r.stage)}
              {kv("Categories", Array.isArray(r.categories) ? r.categories.join(", ") : "")}{kv("Audience", r.audience)}
              <div className="sm:col-span-2">{kv("Message", r.message)}</div>
            </dl>
          </Card>
        )))}
        {tab === "rfqs" && (rfqs.length === 0 ? <li className="p-8 text-center text-sm text-taupe">No quote requests yet.</li> : rfqs.map((r) => (
          <Card key={r.id} kind="rfqs" id={r.id} reference={r.reference} title={r.company} sub={r.isGeneral ? `${r.country} · general enquiry` : `${r.country} · ${r.items.length} product${r.items.length === 1 ? "" : "s"}`} test={r.isTest} status={r.status}
            targets={allowedRfqTargets(r.status)} label={rfqStatusLabel} next={nextRfqStatus(r.status)} note={r.internalNote} createdAt={r.createdAt}>
            <dl className="grid gap-4 sm:grid-cols-2">
              {kv("Contact", `${r.contactName} · ${r.email}`)}{kv("Phone", r.phone)}{kv("Business", r.businessType)}{kv("Timing", r.timing)}
              <div className="sm:col-span-2">{kv("Customisation", r.customisation)}</div><div className="sm:col-span-2">{kv("Notes", r.notes)}</div>
            </dl>
            <table className="w-full text-left text-sm"><thead><tr className="text-taupe"><th className="py-1 font-normal">Product</th><th className="font-normal">Ref.</th><th className="text-right font-normal">Qty</th></tr></thead>
              <tbody>{r.items.map((i) => <tr key={i.id} className="border-t border-hairline"><td className="py-2">{i.title}</td><td className="text-xs text-taupe">{i.reference}</td><td className="text-right tabular-nums">{i.quantity.toLocaleString("en-US")}</td></tr>)}</tbody></table>
          </Card>
        )))}
      </ul>
    </>
  );
}
