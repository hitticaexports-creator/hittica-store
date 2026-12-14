import { randomUUID } from "node:crypto";
import ActionForm from "@/components/portal/ActionForm";
import PayByCard from "@/components/portal/PayByCard";
import { Badge, Empty, Panel, input, lab, money, when } from "@/components/portal/ui";
import { adapterStatuses } from "@/lib/integrations/adapters";
import * as A from "@/lib/portal/actions";
import type { loadAnalytics } from "@/lib/portal/analytics";
import { KINDS, type Kind } from "@/lib/portal/analytics";
import type { loadInvoices, loadSettlements } from "@/lib/portal/finance";
import { CHANNELS } from "@/lib/portal/social";
import type { loadCalendar } from "@/lib/portal/social";
import type { Mode } from "@/components/portal/panels";

type Await<T> = T extends Promise<infer U> ? U : T;
const cents = (n: number, cur: string) => money(n, cur);

/* ───── invoices, receipts, test payments ───── */
export function Billing({ items, mode, ventureId, cur, cardEnabled = false }: { items: Await<ReturnType<typeof loadInvoices>>; mode: Mode; ventureId: string; cur: string; cardEnabled?: boolean }) {
  return (
    <Panel title="Invoices & receipts" kicker="Records only · no live charges">
      <p className="mb-4 text-xs text-taupe">Payments here are records entered by Hittica finance: MANUAL = a bank or processor receipt reconciled by staff (opens the portal once the onboarding invoice is covered), TEST = demo ventures only. Nothing on this page charges a real card or moves real money; the only card option is Stripe test mode on demo invoices.</p>
      {items.length === 0 ? <Empty>No invoices yet.</Empty> : (
        <ul className="grid gap-4">
          {items.map((inv) => {
            const lines = inv.lines as { description: string; quantity: number; unitCents: number }[];
            return (
              <li key={inv.id} className="border border-hairline bg-canvas p-4">
                <div className="flex flex-wrap items-center gap-3"><span className="font-display text-[10px] tracking-[0.2em] text-cognac">{inv.number}</span><Badge s={inv.kind} /><Badge s={inv.status} />{inv.isDemo && <Badge s="DEMO" />}<span className="ml-auto font-serif text-xl">{cents(inv.totalCents, inv.currency)}</span></div>
                <ul className="mt-2 text-xs text-taupe">{lines.map((l, i) => <li key={i}>{l.quantity} × {l.description} — {cents(l.unitCents, inv.currency)}</li>)}</ul>
                <p className="mt-2 text-sm">Paid {cents(inv.paidCents, inv.currency)} · due {cents(inv.totalCents - inv.paidCents, inv.currency)}{inv.dueAt ? ` · by ${when(inv.dueAt)}` : ""}</p>
                {inv.payments.length > 0 && <ul className="mt-2 grid gap-1 text-xs">{inv.payments.map((p) => <li key={p.id}>{when(p.receivedAt)} · {cents(p.amountCents, p.currency)} · {p.method}{p.reference ? ` · ${p.reference}` : ""} · <a className="text-cognac underline underline-offset-4" href={`/api/portal/receipts/${p.id}`} target="_blank" rel="noreferrer">Receipt {p.receiptNumber}</a></li>)}</ul>}
                {mode === "founder" && cardEnabled && inv.isDemo && ["ISSUED", "PART_PAID"].includes(inv.status) && <PayByCard invoiceId={inv.id} />}
                {mode === "staff" && (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {inv.status === "DRAFT" && <ActionForm action={A.issueInvoiceAction.bind(null, inv.id) as never} submit="Issue" />}
                    {["DRAFT", "ISSUED"].includes(inv.status) && inv.paidCents === 0 && <ActionForm action={A.voidInvoiceAction.bind(null, inv.id) as never} submit="Void" line confirm="Void this invoice?" />}
                    {["ISSUED", "PART_PAID"].includes(inv.status) && (
                      <details className="w-full"><summary className="cursor-pointer text-xs text-cognac">Record a manual / test payment…</summary>
                        <ActionForm action={A.recordPaymentAction.bind(null, inv.id)} submit="Record payment" className="mt-2 grid gap-2 sm:grid-cols-3">
                          <input type="hidden" name="key" value={randomUUID()} /><input type="hidden" name="currency" value={inv.currency} />
                          <div><label className={lab}>Amount ({inv.currency})</label><input name="amount" required defaultValue={((inv.totalCents - inv.paidCents) / 100).toFixed(2)} className={input} /></div>
                          <div><label className={lab}>Method</label><select name="method" className={input} defaultValue={inv.isDemo ? "TEST" : "MANUAL"}>{inv.isDemo && <option value="TEST">TEST (demo only, never activates)</option>}<option value="MANUAL">MANUAL (reconciled bank receipt)</option></select></div>
                          <div><label className={lab}>Reference (required for MANUAL)</label><input name="reference" className={input} /></div>
                        </ActionForm></details>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {mode === "staff" && (
        <>
          <ActionForm action={A.createInvoiceAction.bind(null, ventureId)} submit="Draft invoice" className="mt-6 grid gap-3 border-t border-hairline pt-5">
            <div className="grid gap-3 sm:grid-cols-3"><div><label className={lab}>Type</label><select name="kind" className={input}><option value="ONBOARDING">Onboarding (launch fee)</option><option value="REIMBURSEMENT">Inventory reimbursement</option><option value="OTHER">Other</option></select></div><div><label className={lab}>Currency</label><input name="currency" defaultValue={cur} className={input} /></div><div><label className={lab}>Due date</label><input name="dueAt" type="date" className={input} /></div></div>
            <div><label className={lab}>Lines — one per row: description, quantity, unit price</label><textarea name="lines" required rows={3} placeholder="Launch fee, 1, 999.00" className={input} /></div>
          </ActionForm>
          <ActionForm action={A.reconcileAction.bind(null, ventureId) as never} submit="Reconcile invoices with payment ledger" line className="mt-4" />
        </>
      )}
    </Panel>
  );
}

/* ───── settlements ───── */
type Ledger = { id: string; kind: string; occurredOn: Date; period: string; amountCents: number; taxCents: number; reference: string; label: string; confirmedAt: Date | null; settlementId: string | null; isDemo: boolean }[];

export function Settlements({ items, mode, ventureId, terms, ledger = [], currency = "USD", canAgreeTerms = true }: { items: Await<ReturnType<typeof loadSettlements>>; mode: Mode; ventureId: string; terms: { active: boolean; reserveBps: number | null }; ledger?: Ledger; currency?: string; canAgreeTerms?: boolean }) {
  return (
    <Panel title="Monthly settlements" kicker="Cash-close · equal split · agreed terms">
      <p className="mb-4 text-xs text-taupe">Built only from confirmed cash receipts (after indirect tax), refunds actually paid and confirmed eligible costs. Orders and shipments are not money. Losses carry forward; the agreed reserve is held back, the rest is split equally and any odd cent goes into the reserve. The $999 onboarding fee and inventory reimbursements are separate invoices. Recording a settlement pays nobody: payouts are not enabled.</p>
      {!terms.active && <p role="status" className="mb-4 border border-brass bg-cream p-3 text-sm">Settlements are not active yet: the agreed reserve and accounting terms have not been recorded for this venture.</p>}
      {items.length === 0 ? <Empty>{mode === "founder" ? "No signed-off settlements yet." : "No settlements prepared."}</Empty> : (
        <ul className="grid gap-4">
          {items.map((s) => (
            <li key={s.id} className="border border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-3"><span className="font-serif text-2xl">{s.period}</span><Badge s={s.status} />{s.isDemo && <Badge s="DEMO" />}</div>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
                {([["Net receipts", s.grossCents], ["Refunds", -s.refundsCents], ["Costs", -s.costsCents], ["Losses brought forward", -s.lossBroughtForwardCents], [`Reserve (${s.reserveBps / 100}%)`, -s.reserveCents], ["Loss carried forward", s.lossCarriedForwardCents]] as const).map(([l, v]) => <div key={l}><dt className="text-taupe">{l}</dt><dd className="tabular-nums">{cents(v, s.currency)}</dd></div>)}
                <div><dt className="text-taupe">Founder share</dt><dd className="font-medium tabular-nums">{cents(s.founderCents, s.currency)}</dd></div>
                <div><dt className="text-taupe">Hittica share</dt><dd className="font-medium tabular-nums">{cents(s.hitticaCents, s.currency)}</dd></div>
              </dl>
              {s.roundingNote && <p className="mt-1 text-xs text-taupe">{s.roundingNote}</p>}
              <p className="mt-1 text-xs text-taupe">{s.entryCount} ledger entr{s.entryCount === 1 ? "y" : "ies"}{s.signedOffAt ? ` · signed off ${when(s.signedOffAt)}` : ""}</p>
              {mode === "staff" && s.status === "DRAFT" && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <ActionForm action={A.prepareSettlementAction.bind(null, ventureId)} submit="Recalculate"><input type="hidden" name="period" value={s.period} /></ActionForm>
                  <ActionForm action={A.signOffAction.bind(null, s.id) as never} submit="Sign off" confirm="Sign off and freeze this settlement and its ledger entries? It cannot be changed afterwards." />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mode === "staff" && (
        <div className="mt-6 grid gap-8 border-t border-hairline pt-5">
          {!terms.active && !canAgreeTerms && <p className="border border-dashed border-hairline p-4 text-sm text-taupe">Settlements are inactive until an administrator records the agreed terms. Finance cannot set them.</p>}
          {!terms.active && canAgreeTerms && (
            <ActionForm action={A.confirmTermsAction.bind(null, ventureId)} submit="Record agreed terms" confirm="Record these as the agreed terms? They cannot change once a settlement exists." className="grid gap-3 sm:grid-cols-2">
              <div><label className={lab}>Agreed reserve %</label><input name="reserve" required inputMode="decimal" className={input} /></div>
              <div><label className={lab}>Where the agreement is recorded</label><input name="note" required minLength={10} className={input} /></div>
            </ActionForm>
          )}
          <div>
            <h3 className="font-display text-[10px] uppercase tracking-[0.26em] text-taupe">Cash-close ledger</h3>
            {ledger.length === 0 ? <div className="mt-3"><Empty>No entries yet.</Empty></div> : (
              <div className="mt-3 overflow-x-auto" data-lenis-prevent>
                <table className="w-full min-w-[40rem] text-left text-sm"><thead className="font-display text-[9px] uppercase tracking-[0.2em] text-taupe"><tr><th className="py-2">Date</th><th>Type</th><th>Label · reference</th><th className="text-right">Amount</th><th className="text-right">Tax</th><th>State</th><th /></tr></thead>
                  <tbody>{ledger.map((e) => (
                    <tr key={e.id} className="border-t border-hairline align-top">
                      <td className="py-2">{when(e.occurredOn)}</td><td>{e.kind}</td><td>{e.label}<br /><span className="text-xs text-taupe">{e.reference}</span></td>
                      <td className="text-right tabular-nums">{cents(e.amountCents, currency)}</td><td className="text-right tabular-nums">{cents(e.taxCents, currency)}</td>
                      <td>{e.settlementId ? <Badge s="SIGNED_OFF" /> : e.confirmedAt ? <Badge s="CONFIRMED" /> : <Badge s="UNCONFIRMED" />}{e.isDemo && <Badge s="DEMO" />}</td>
                      <td>{!e.confirmedAt && <div className="flex gap-2"><ActionForm action={A.confirmEntryAction.bind(null, e.id) as never} submit="Confirm" line /><ActionForm action={A.deleteEntryAction.bind(null, e.id) as never} submit="Delete" line confirm="Delete this unconfirmed entry?" /></div>}</td>
                    </tr>))}</tbody></table>
              </div>
            )}
            <ActionForm action={A.recordEntryAction.bind(null, ventureId)} submit="Add entry" className="mt-4 grid gap-3 sm:grid-cols-3">
              <div><label className={lab}>Type</label><select name="kind" className={input}><option value="RECEIPT">Receipt (cleared)</option><option value="REFUND">Refund paid</option><option value="COST">Eligible cost</option></select></div>
              <div><label className={lab}>Date cleared</label><input name="occurredOn" type="date" required className={input} /></div>
              <div><label className={lab}>Amount ({currency})</label><input name="amount" required className={input} /></div>
              <div><label className={lab}>Indirect tax included</label><input name="tax" placeholder="0.00" className={input} /></div>
              <div><label className={lab}>Reference (bank / processor / supplier)</label><input name="reference" required minLength={4} className={input} /></div>
              <div><label className={lab}>Label</label><input name="label" required className={input} /></div>
            </ActionForm>
            <p className="mt-2 text-xs text-taupe">Entries are unconfirmed until reconciled. Confirmed entries are permanent; correct them with an adjusting entry in an open month.</p>
          </div>
          {terms.active && (
            <ActionForm action={A.prepareSettlementAction.bind(null, ventureId)} submit="Calculate draft" className="grid gap-3 sm:grid-cols-2">
              <div><label className={lab}>Month (earliest unsettled first)</label><input name="period" required placeholder="2026-11" pattern="\d{4}-(0[1-9]|1[0-2])" className={input} /></div>
            </ActionForm>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ───── social calendar ───── */
export function SocialCalendar({ items, mode, ventureId, filters }: { items: Await<ReturnType<typeof loadCalendar>>; mode: Mode; ventureId: string; filters: { month?: string; channel?: string; status?: string } }) {
  return (
    <Panel title="Social calendar" kicker="Draft → approve → post">
      <form className="mb-5 flex flex-wrap items-end gap-3" method="get">
        <div><label className={lab}>Month</label><input name="month" type="month" defaultValue={filters.month} className={input} /></div>
        <div><label className={lab}>Channel</label><select name="channel" defaultValue={filters.channel ?? ""} className={input}><option value="">All</option>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className={lab}>Status</label><select name="status" defaultValue={filters.status ?? ""} className={input}><option value="">All</option>{["DRAFT", "IN_REVIEW", "APPROVED", "CHANGES_REQUESTED", "POSTED"].map((c) => <option key={c}>{c}</option>)}</select></div>
        <button className="border border-ink/25 px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] hover:border-cognac hover:text-cognac">Filter</button>
      </form>
      {items.length === 0 ? <Empty>No posts match.</Empty> : (
        <ul className="grid gap-3">
          {items.map((p) => (
            <li key={p.id} className="border border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-3"><Badge s={p.channel.toUpperCase()} /><span className="text-sm">{new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(p.scheduledFor)} UTC</span><Badge s={p.status} />{p.isDemo && <Badge s="DEMO" />}</div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{p.caption}</p>
              {p.comment && <p className="mt-1 text-xs text-cognac">Change requested: {p.comment}</p>}
              {mode === "founder" && p.status === "IN_REVIEW" && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <ActionForm action={A.decidePostAction.bind(null, p.id, "APPROVED")} submit="Approve" />
                  <ActionForm action={A.decidePostAction.bind(null, p.id, "CHANGES_REQUESTED")} submit="Request changes" line><label className={lab}>What should change?</label><input name="comment" required className={input} /></ActionForm>
                </div>
              )}
              {mode === "staff" && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {p.status === "DRAFT" && <ActionForm action={A.submitPostAction.bind(null, p.id) as never} submit="Send for approval" />}
                  {p.status === "APPROVED" && <ActionForm action={A.markPostedAction.bind(null, p.id) as never} submit="Mark as posted" />}
                  {["DRAFT", "CHANGES_REQUESTED"].includes(p.status) && (
                    <details className="w-full"><summary className="cursor-pointer text-xs text-cognac">Edit…</summary>
                      <ActionForm action={A.editPostAction.bind(null, p.id)} submit="Save" className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div><label className={lab}>Date & time (UTC)</label><input name="scheduledFor" type="datetime-local" defaultValue={p.scheduledFor.toISOString().slice(0, 16)} required className={input} /></div>
                        <div className="sm:col-span-2"><label className={lab}>Caption</label><textarea name="caption" defaultValue={p.caption} rows={3} required className={input} /></div>
                      </ActionForm></details>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mode === "staff" && (
        <ActionForm action={A.createPostAction.bind(null, ventureId)} submit="Draft post" className="mt-6 grid gap-3 border-t border-hairline pt-5 sm:grid-cols-2">
          <div><label className={lab}>Channel</label><select name="channel" className={input}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div><label className={lab}>Date & time (UTC)</label><input name="scheduledFor" type="datetime-local" required className={input} /></div>
          <div className="sm:col-span-2"><label className={lab}>Caption</label><textarea name="caption" required rows={3} className={input} /></div>
        </ActionForm>
      )}
      <p className="mt-4 text-xs text-taupe">Posts are published by hand on each channel. Nothing is sent to a social network from here.</p>
    </Panel>
  );
}

/* ───── analytics ───── */
const LABELS: Record<string, string> = { orders: "Orders", revenue_cents: "Revenue", spend_cents: "Spend", impressions: "Impressions", clicks: "Clicks", followers: "Followers", reach: "Reach", engagements: "Engagements" };
const fmt = (m: string, v: number, cur: string) => (m.endsWith("_cents") ? cents(v, cur) : new Intl.NumberFormat("en-US").format(v));

export function Analytics({ kind, data, ventureId, filters, cur, basePath }: { kind: Kind; data: Await<ReturnType<typeof loadAnalytics>>; ventureId: string; filters: { channel?: string; from?: string; to?: string }; cur: string; basePath: string }) {
  const spec = KINDS[kind];
  const metrics = spec.columns.slice(2).map((c) => (spec.money.includes(c) ? `${c}_cents` : c));
  const max = Math.max(1, ...data.days.map((d) => (d as unknown as Record<string, number>)[metrics[0]] ?? 0));
  return (
    <Panel title={`${spec.label} analytics`} kicker="CSV import · manual entry">
      <div className="mb-4 flex flex-wrap items-center gap-3 text-xs">
        <span className={`border px-2 py-1 font-display text-[9px] uppercase tracking-[0.2em] ${data.source ? "border-brass text-ink" : "border-hairline text-taupe"}`}>
          {data.source ? `Source: ${data.source.label} · last updated ${when(data.source.updatedAt)}${data.source.demo ? " · demo data" : ""}` : "No data loaded yet"}
        </span>
        <span className="text-taupe">Not a live channel connection: figures are only what was imported or typed in.</span>
      </div>
      <form method="get" action={basePath} className="mb-5 flex flex-wrap items-end gap-3">
        <div><label className={lab}>Channel</label><select name="channel" defaultValue={filters.channel ?? ""} className={input}><option value="">All</option>{data.channels.map((c) => <option key={c}>{c}</option>)}</select></div>
        <div><label className={lab}>From</label><input name="from" type="date" defaultValue={filters.from} className={input} /></div>
        <div><label className={lab}>To</label><input name="to" type="date" defaultValue={filters.to} className={input} /></div>
        <input type="hidden" name="kind" value={kind} />
        <button className="border border-ink/25 px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.24em] hover:border-cognac hover:text-cognac">Filter</button>
      </form>
      {data.days.length === 0 ? <Empty>No {spec.label.toLowerCase()} figures for this filter.</Empty> : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{metrics.map((m) => <div key={m} className="border border-hairline p-3"><dt className="font-display text-[9px] uppercase tracking-[0.22em] text-taupe">{LABELS[m] ?? m}</dt><dd className="mt-1 font-serif text-2xl tabular-nums">{fmt(m, data.totals[m] ?? 0, cur)}</dd></div>)}</dl>
          <div className="mt-5 overflow-x-auto" data-lenis-prevent>
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="font-display text-[9px] uppercase tracking-[0.24em] text-taupe"><tr><th className="py-2">Day</th>{metrics.map((m) => <th key={m} className="text-right">{LABELS[m] ?? m}</th>)}<th className="w-1/4" aria-hidden /></tr></thead>
              <tbody>{data.days.map((d) => { const r = d as unknown as Record<string, number | string>; return <tr key={d.date} className="border-t border-hairline"><td className="py-1.5">{d.date}</td>{metrics.map((m) => <td key={m} className="text-right tabular-nums">{fmt(m, Number(r[m] ?? 0), cur)}</td>)}<td aria-hidden><div className="h-1.5 bg-brass" style={{ width: `${Math.max(2, (Number(r[metrics[0]] ?? 0) / max) * 100)}%` }} /></td></tr>; })}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="mt-6 grid gap-6 border-t border-hairline pt-5 md:grid-cols-2">
        <ActionForm action={A.importCsvAction.bind(null, ventureId, kind)} submit="Validate & import">
          <label className={lab}>CSV file · columns: {spec.columns.join(", ")}</label><input name="file" type="file" accept=".csv,text/csv" required className={input} />
          <p className="mt-2 text-xs text-taupe">One bad row rejects the whole file; every problem is listed with its row number. Max 2,000 rows.</p>
        </ActionForm>
        <ActionForm action={A.manualMetricAction.bind(null, ventureId, kind)} submit="Save entry" line className="grid gap-2 sm:grid-cols-2">
          {spec.columns.map((c) => <div key={c}><label className={lab}>{c}{spec.money.includes(c) ? ` (${cur})` : ""}</label><input name={c} required placeholder={c === "date" ? "2026-12-01" : c === "channel" ? "instagram" : ""} className={input} /></div>)}
        </ActionForm>
      </div>
    </Panel>
  );
}

/* ───── sync adapters ───── */
export function Adapters() {
  const list = adapterStatuses();
  return (
    <Panel title="Channel, courier & payment sync" kicker="Adapter boundary">
      <p className="mb-4 text-xs text-taupe">Nothing syncs by itself. Only the read-only Shopify sales sync exists in code, and only runs when credentials, the flag and a pilot venture are set; until then use CSV or manual entry. Shipping, Meta, TikTok and card reconciliation are not built.</p>
      <ul className="grid gap-2 sm:grid-cols-2">{list.map((a) => <li key={a.id} className="border border-hairline p-3 text-sm"><div className="flex items-center gap-2"><span className="font-serif text-lg">{a.label}</span><Badge s={a.state === "ready" ? "READY · NOT SYNCED" : "NOT CONNECTED"} /></div><p className="mt-1 text-xs text-taupe">{a.detail}</p></li>)}</ul>
    </Panel>
  );
}
