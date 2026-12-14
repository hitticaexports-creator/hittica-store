import ActionForm from "@/components/portal/ActionForm";
import { Badge, Empty, Panel, input, lab, money, when } from "@/components/portal/ui";
import * as A from "@/lib/portal/actions";
import { carrierFor } from "@/lib/email-templates";
import { available } from "@/lib/portal/orders";
import type { loadApprovals, loadDocuments, loadMessages, loadOrders, loadStock, loadSupply } from "@/lib/portal/queries";
import { APPROVAL_KINDS, DOC_KINDS, MILESTONE_STATUSES, SUPPLY_KINDS } from "@/lib/portal/portal";

export type Mode = "founder" | "staff";
type Await<T> = T extends Promise<infer U> ? U : T;

/* ───── milestones ───── */
export function Milestones({ items, mode, ventureId }: { items: { id: string; title: string; detail: string | null; status: string; dueAt: Date | null; completedAt: Date | null }[]; mode: Mode; ventureId: string }) {
  return (
    <Panel title="Milestones" kicker="Timeline">
      <ol className="relative grid gap-0 border-l border-brass/60 pl-5">
        {items.map((m) => (
          <li key={m.id} className="relative pb-5 last:pb-0">
            <span aria-hidden className={`absolute -left-[26px] top-1.5 size-2.5 rounded-full border border-brass ${m.status === "DONE" ? "bg-brass" : "bg-cream"}`} />
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-serif text-xl leading-tight">{m.title}</p>
              <Badge s={m.status} />
              {mode === "staff" && (
                <div className="flex gap-1">
                  {MILESTONE_STATUSES.filter((s) => s !== m.status).map((s) => (
                    <ActionForm key={s} action={A.setMilestoneAction.bind(null, m.id, s) as never} submit={s.replace("_", " ").toLowerCase()} line className="[&>div]:mt-0" />
                  ))}
                </div>
              )}
            </div>
            {m.detail && <p className="mt-1 text-sm text-taupe">{m.detail}</p>}
            <p className="mt-1 text-xs text-taupe">{m.completedAt ? `Done ${when(m.completedAt)}` : m.dueAt ? `Due ${when(m.dueAt)}` : ""}</p>
          </li>
        ))}
      </ol>
      {mode === "staff" && (
        <ActionForm action={A.addMilestoneAction.bind(null, ventureId)} submit="Add milestone" className="mt-6 grid gap-3 border-t border-hairline pt-5 sm:grid-cols-3">
          <div><label className={lab}>Title</label><input name="title" aria-label="Milestone title" required className={input} /></div>
          <div><label className={lab}>Detail</label><input name="detail" aria-label="Milestone detail" className={input} /></div>
          <div><label className={lab}>Due</label><input name="dueAt" aria-label="Milestone due date" type="date" className={input} /></div>
        </ActionForm>
      )}
    </Panel>
  );
}

/* ───── approvals ───── */
export function Approvals({ items, mode, ventureId, docs }: { items: Await<ReturnType<typeof loadApprovals>>; mode: Mode; ventureId: string; docs: { id: string; title: string }[] }) {
  return (
    <Panel title="Approvals" kicker="Branding · samples · store">
      {items.length === 0 ? <Empty>Nothing to approve yet.</Empty> : (
        <ul className="grid gap-4">
          {items.map((a) => (
            <li key={a.id} className="border border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-3"><Badge s={a.kind} /><p className="font-serif text-xl">{a.title}</p><Badge s={a.status} /></div>
              {a.detail && <p className="mt-2 text-sm text-taupe">{a.detail}</p>}
              {a.documentId && <p className="mt-2 text-xs"><a className="text-cognac underline underline-offset-4" href={`/api/portal/documents/${a.documentId}`}>Open attached file</a></p>}
              {a.comment && <p className="mt-2 text-sm"><span className="text-taupe">Comment: </span>{a.comment}</p>}
              {a.decidedAt && <p className="mt-1 text-xs text-taupe">Decided {when(a.decidedAt)}</p>}
              {mode === "founder" && a.status === "PENDING" && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <ActionForm action={A.decideApprovalAction.bind(null, a.id, "APPROVED")} submit="Approve"><label className={lab}>Note (optional)</label><input name="comment" className={input} /></ActionForm>
                  <ActionForm action={A.decideApprovalAction.bind(null, a.id, "CHANGES_REQUESTED")} submit="Request changes" line><label className={lab}>What should change?</label><input name="comment" className={input} /></ActionForm>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {mode === "staff" && (
        <ActionForm action={A.requestApprovalAction.bind(null, ventureId)} submit="Request approval" className="mt-6 grid gap-3 border-t border-hairline pt-5 sm:grid-cols-2">
          <div><label className={lab}>Kind</label><select name="kind" className={input}>{APPROVAL_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
          <div><label className={lab}>Title</label><input name="title" required className={input} /></div>
          <div><label className={lab}>Detail</label><input name="detail" className={input} /></div>
          <div><label className={lab}>Attach document</label><select name="documentId" className={input}><option value="">None</option>{docs.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}</select></div>
        </ActionForm>
      )}
    </Panel>
  );
}

/* ───── documents ───── */
export function Documents({ items, ventureId }: { items: Await<ReturnType<typeof loadDocuments>>; ventureId: string }) {
  return (
    <Panel title="Documents" kicker="Private to your venture">
      {items.length === 0 ? <Empty>No documents yet.</Empty> : (
        <ul className="divide-y divide-hairline border-y border-hairline">
          {items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-serif text-xl leading-tight">{d.title}</p><p className="text-xs text-taupe">{d.kind} · {(d.size / 1024).toFixed(0)} KB · {when(d.createdAt)}</p></div>
              <a href={`/api/portal/documents/${d.id}`} className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac underline underline-offset-4">Download</a>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={A.uploadDocumentAction.bind(null, ventureId)} submit="Upload" className="mt-6 grid gap-3 border-t border-hairline pt-5 sm:grid-cols-3">
        <div><label className={lab}>Title</label><input name="title" className={input} /></div>
        <div><label className={lab}>Type</label><select name="kind" className={input}>{DOC_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
        <div><label className={lab}>PDF, PNG or JPEG · 8 MB</label><input name="file" type="file" accept="application/pdf,image/png,image/jpeg" required className={input} /></div>
      </ActionForm>
    </Panel>
  );
}

/* ───── messages ───── */
/** Public carrier tracking page when the number's format identifies UPS / FedEx / DHL / USPS (a link only: no carrier API is called). */
const trackLink = (tracking: string) => { const c = carrierFor(tracking); return c.url ? <> · <a href={c.url} target="_blank" rel="noreferrer" className="text-cognac underline underline-offset-4">Track ({c.carrier}, guessed from the number)</a></> : null; };

export function Messages({ items, ventureId, manager = null }: { items: Await<ReturnType<typeof loadMessages>>; ventureId: string; manager?: string | null }) {
  return (
    <Panel title="Support" kicker={manager ? `Private · ${manager}` : "Private · Hittica team"}>
      <p className="mb-4 text-xs text-taupe">Only you and the Hittica team can see this conversation. Please do not send passwords or card numbers here.</p>
      {items.length === 0 ? <Empty>No messages yet. Ask us anything about your brand.</Empty> : (
        <ul className="grid max-h-[28rem] gap-3 overflow-y-auto" data-lenis-prevent>
          {items.map((m) => (
            <li key={m.id} className={`max-w-[85%] border border-hairline p-3 text-sm ${m.fromStaff ? "bg-canvas" : "ml-auto bg-stone"}`}>
              <p className="whitespace-pre-wrap">{m.body}</p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.2em] text-taupe">{m.fromStaff ? "Hittica" : "You"} · {when(m.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={A.postMessageAction.bind(null, ventureId)} submit="Send" className="mt-5 border-t border-hairline pt-5">
        <label className={lab}>Message</label><textarea name="body" required rows={3} maxLength={4000} className={input} />
      </ActionForm>
    </Panel>
  );
}

/* ───── supply orders ───── */
export function Supply({ items, mode, ventureId, cur }: { items: Await<ReturnType<typeof loadSupply>>; mode: Mode; ventureId: string; cur: string }) {
  return (
    <Panel title="Supply orders" kicker="Samples · custom · packaging · reorders">
      {items.length === 0 ? <Empty>No supply orders yet.</Empty> : (
        <ul className="grid gap-4">
          {items.map((o) => (
            <li key={o.id} className="border border-hairline bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-3"><span className="font-display text-[10px] tracking-[0.2em] text-cognac">{o.reference}</span><Badge s={o.kind} /><Badge s={o.status} />{o.isDemo && <Badge s="DEMO" />}</div>
              <p className="mt-2 text-sm">{o.brief}</p>
              <p className="mt-2 text-xs text-taupe">{o.lines.map((l) => `${l.quantity} × ${l.name} (${l.sku})`).join(" · ")}</p>
              {o.quoteCents != null && <p className="mt-2 font-serif text-xl">Quote {money(o.quoteCents, o.currency)}{o.quoteNote ? <span className="ml-2 text-sm text-taupe">{o.quoteNote}</span> : null}</p>}
              {mode === "founder" && o.status === "QUOTED" && (
                <div className="mt-3 flex flex-wrap gap-3">
                  <ActionForm action={A.decideQuoteAction.bind(null, o.id, true) as never} submit="Approve quote" />
                  <ActionForm action={A.decideQuoteAction.bind(null, o.id, false) as never} submit="Decline" line confirm="Decline this quote?" />
                </div>
              )}
              {mode === "staff" && (
                <div className="mt-3 flex flex-wrap items-end gap-3">
                  {["REQUESTED", "QUOTED"].includes(o.status) && (
                    <ActionForm action={A.quoteAction.bind(null, o.id)} submit={o.status === "QUOTED" ? "Re-quote" : "Send quote"} className="flex flex-wrap items-end gap-2">
                      <div><label className={lab}>Amount ({cur})</label><input name="amount" required className={`${input} w-28`} /></div>
                      <div><label className={lab}>Note</label><input name="note" className={input} /></div>
                    </ActionForm>
                  )}
                  {o.status === "APPROVED" && <ActionForm action={A.supplyStepAction.bind(null, o.id, "start") as never} submit="Start production" />}
                  {o.status === "IN_PRODUCTION" && <ActionForm action={A.supplyStepAction.bind(null, o.id, "ready") as never} submit="Mark ready" />}
                  {o.status === "READY" && <ActionForm action={A.supplyStepAction.bind(null, o.id, "receive") as never} submit="Receive into stock" />}
                </div>
              )}
              <details className="mt-3 text-xs text-taupe"><summary className="cursor-pointer">Production history ({o.history.length})</summary>
                <ol className="mt-2 grid gap-1">{o.history.map((h) => <li key={h.id}>{when(h.at)} · {h.action.replace("supply.", "").replace("_", " ")}</li>)}</ol></details>
            </li>
          ))}
        </ul>
      )}
      {mode === "founder" && (
        <ActionForm action={A.requestSupplyAction.bind(null, ventureId)} submit="Request" className="mt-6 grid gap-3 border-t border-hairline pt-5">
          <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
            <div><label className={lab}>Type</label><select name="kind" className={input}>{SUPPLY_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
            <div><label className={lab}>Brief</label><input name="brief" required minLength={10} className={input} /></div>
          </div>
          <div><label className={lab}>Lines — one per row: SKU, quantity, name</label><textarea name="lines" required rows={3} placeholder={"BELT-COG-34, 20, Cognac belt 34"} className={input} /></div>
        </ActionForm>
      )}
    </Panel>
  );
}

/* ───── stock ───── */
export function Stock({ data, mode, ventureId }: { data: Await<ReturnType<typeof loadStock>>; mode: Mode; ventureId: string }) {
  return (
    <Panel title="Stock" kicker="Available = on hand − reserved">
      {data.items.length === 0 ? <Empty>No stock recorded yet. Stock appears when your first supply order is received.</Empty> : (
        <div className="overflow-x-auto" data-lenis-prevent>
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="font-display text-[9px] uppercase tracking-[0.24em] text-taupe"><tr><th className="py-2">SKU</th><th>Item</th><th className="text-right">Available</th><th className="text-right">Reserved</th><th className="text-right">Inbound</th><th className="text-right">On hand</th></tr></thead>
            <tbody>{data.items.map((i) => <tr key={i.id} className="border-t border-hairline"><td className="py-2 font-mono text-xs">{i.sku}</td><td>{i.name}</td><td className="text-right tabular-nums font-medium">{available(i)}</td><td className="text-right tabular-nums">{i.reserved}</td><td className="text-right tabular-nums">{i.inbound}</td><td className="text-right tabular-nums">{i.onHand}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <details className="mt-5 text-xs text-taupe"><summary className="cursor-pointer">Recent movements ({data.movements.length})</summary>
        <ul className="mt-2 grid gap-1">{data.movements.map((m) => <li key={m.id}>{when(m.createdAt)} · {m.type.replace("_", " ")} · {m.quantity > 0 ? "+" : ""}{m.quantity} · {m.refType}</li>)}</ul></details>
      {mode === "staff" && (
        <ActionForm action={A.adjustStockAction.bind(null, ventureId)} submit="Adjust" className="mt-6 grid gap-3 border-t border-hairline pt-5 sm:grid-cols-3">
          <div><label className={lab}>SKU</label><input name="sku" required className={input} /></div>
          <div><label className={lab}>Name (new SKU)</label><input name="name" className={input} /></div>
          <div><label className={lab}>Change (+/−)</label><input name="delta" required className={input} /></div>
        </ActionForm>
      )}
    </Panel>
  );
}

/* ───── customer orders, shipments, returns ───── */
export function Orders({ data, mode, ventureId, cur }: { data: Await<ReturnType<typeof loadOrders>>; mode: Mode; ventureId: string; cur: string }) {
  return (
    <>
      <Panel title="Customer orders" kicker="Your customers — separate from supply orders">
        {data.orders.length === 0 ? <Empty>No customer orders yet.</Empty> : (
          <ul className="grid gap-4">
            {data.orders.map((o) => (
              <li key={o.id} className="border border-hairline bg-canvas p-4">
                <div className="flex flex-wrap items-center gap-3"><span className="font-display text-[10px] tracking-[0.2em] text-cognac">{o.reference}</span><Badge s={o.status} />{o.isDemo && <Badge s="DEMO" />}<span className="ml-auto font-serif text-xl">{money(o.totalCents, o.currency)}</span></div>
                <p className="mt-1 text-sm">{o.customer} <span className="text-taupe">· {o.channel} · {when(o.orderedAt)}</span></p>
                <ul className="mt-2 text-xs text-taupe">{o.lines.map((l) => <li key={l.id}>{l.quantity} × {l.name} ({l.sku}) — shipped {l.shippedQty}, returned {l.returnedQty}</li>)}</ul>
                {o.shipments.length > 0 && <ul className="mt-2 text-xs">{o.shipments.map((s) => <li key={s.id}>📦 {s.carrier} · {s.tracking}{trackLink(s.tracking)} · {when(s.shippedAt)} ({s.lines.reduce((n, l) => n + l.quantity, 0)} items)</li>)}</ul>}
                <div className="mt-3 flex flex-wrap gap-3">
                  {o.status === "PLACED" && <ActionForm action={A.approveOrderAction.bind(null, o.id) as never} submit="Approve & reserve stock" />}
                  {mode === "staff" && ["APPROVED", "PARTIALLY_SHIPPED"].includes(o.status) && (
                    <details className="w-full"><summary className="cursor-pointer text-xs text-cognac">Ship items…</summary>
                      <ActionForm action={A.shipAction.bind(null, o.id)} submit="Record shipment" className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div><label className={lab}>Carrier</label><input name="carrier" required className={input} /></div>
                        <div><label className={lab}>Tracking</label><input name="tracking" required className={input} /></div>
                        {o.lines.filter((l) => l.quantity > l.shippedQty).map((l) => <div key={l.id}><label className={lab}>{l.sku} — qty (max {l.quantity - l.shippedQty})</label><input name={`qty_${l.id}`} inputMode="numeric" className={input} /></div>)}
                      </ActionForm></details>
                  )}
                  {["SHIPPED", "PARTIALLY_SHIPPED"].includes(o.status) && o.lines.some((l) => l.shippedQty > l.returnedQty) && (
                    <details className="w-full"><summary className="cursor-pointer text-xs text-cognac">Record a return…</summary>
                      <ActionForm action={A.requestReturnAction.bind(null, o.id)} submit="Record return" className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div className="sm:col-span-2"><label className={lab}>Reason</label><input name="reason" className={input} /></div>
                        {o.lines.filter((l) => l.shippedQty > l.returnedQty).map((l) => <div key={l.id}><label className={lab}>{l.sku} — qty (max {l.shippedQty - l.returnedQty})</label><input name={`qty_${l.id}`} inputMode="numeric" className={input} /></div>)}
                      </ActionForm></details>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <ActionForm action={A.createOrderAction.bind(null, ventureId)} submit="Record order" className="mt-6 grid gap-3 border-t border-hairline pt-5">
          <div className="grid gap-3 sm:grid-cols-2"><div><label className={lab}>Customer</label><input name="customer" required className={input} /></div><div><label className={lab}>Channel</label><input name="channel" placeholder="WEBSITE" className={input} /></div></div>
          <div><label className={lab}>Lines — one per row: SKU, quantity, unit price ({cur})</label><textarea name="lines" required rows={3} placeholder="BELT-COG-34, 2, 95.00" className={input} /></div>
        </ActionForm>
      </Panel>

      <Panel title="Returns" kicker="Tracked separately · restocked once">
        {data.returns.length === 0 ? <Empty>No returns recorded.</Empty> : (
          <ul className="grid gap-3">
            {data.returns.map((r) => (
              <li key={r.id} className="border border-hairline bg-canvas p-4">
                <div className="flex flex-wrap items-center gap-3"><span className="font-display text-[10px] tracking-[0.2em] text-cognac">{r.reference}</span><Badge s={r.status} />{r.refundCents > 0 && <span className="text-sm">Refund {money(r.refundCents, cur)}</span>}</div>
                <p className="mt-1 text-xs text-taupe">{r.reason ?? "No reason given"} · {r.lines.reduce((n, l) => n + l.quantity, 0)} items · {when(r.createdAt)}</p>
                {mode === "staff" && (
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {r.status === "REQUESTED" && <ActionForm action={A.returnStepAction.bind(null, r.id, "receive") as never} submit="Mark received" className="flex items-end gap-2"><div><label className={lab}>Refund ({cur})</label><input name="refund" className={`${input} w-24`} /></div></ActionForm>}
                    {r.status === "RECEIVED" && <ActionForm action={A.returnStepAction.bind(null, r.id, "restock") as never} submit="Restock" confirm="Restock these items? This can only be done once." />}
                    {["REQUESTED", "RECEIVED"].includes(r.status) && <ActionForm action={A.returnStepAction.bind(null, r.id, "reject") as never} submit="Reject" line confirm="Reject this return?" />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
