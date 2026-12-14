import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton, btnInk, btnLine, field, labelText } from "@/components/admin/ui";
import ActionForm from "@/components/portal/ActionForm";
import { Badge, Demo, Empty } from "@/components/portal/ui";
import { PAGE_SIZE, STATES, actionsOf, founderSummary, listFounders, parseFounderQuery, type FounderQuery } from "@/lib/admin/founders";
import { founderStatusLabel } from "@/lib/partners/journey";
import { createVentureAction, statusLinkAction } from "@/lib/portal/actions";
import { QUALIFIED, listManagerCandidates } from "@/lib/portal/ventures";
import { requireStaffPage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Founders" };

const STATE_LABEL: Record<string, string> = { onboarding: "Onboarding", active: "Active", paused: "Paused" };
const STATE_TONE: Record<string, string> = { onboarding: "border-brass text-taupe", active: "border-ink/30 text-ink", paused: "border-cognac/60 text-cognac" };

/** Same filters, one value changed (page resets): used by every count tile, chip and pager link. */
function href(q: FounderQuery, over: Partial<FounderQuery> & { page?: number }) {
  const m = { ...q, page: 1, ...over };
  const p = new URLSearchParams();
  if (m.q) p.set("q", m.q);
  if (m.state) p.set("state", m.state);
  if (m.manager) p.set("manager", m.manager);
  if (m.demo) p.set("demo", m.demo);
  if (m.attention) p.set("attention", "1");
  if (m.page && m.page > 1) p.set("page", String(m.page));
  const s = p.toString();
  return `/admin/ventures${s ? `?${s}` : ""}`;
}

function Tile({ label, n, to, on, hint }: { label: string; n: number; to: string; on: boolean; hint?: string }) {
  return (
    <Link href={to} aria-current={on ? "true" : undefined} title={hint}
      className={`group block border bg-cream px-4 py-3 transition duration-300 hover:-translate-y-0.5 hover:border-cognac motion-reduce:transition-none motion-reduce:hover:translate-y-0 ${on ? "border-ink" : "border-hairline"}`}>
      <span className="block font-serif text-3xl leading-none tabular-nums">{n}</span>
      <span className="mt-1.5 block font-display text-[9px] uppercase tracking-[0.24em] text-taupe group-hover:text-cognac">{label}</span>
    </Link>
  );
}

const chip = "inline-flex items-center gap-1 border px-1.5 py-0.5 font-display text-[9px] uppercase tracking-[0.16em] transition-colors hover:border-cognac hover:text-cognac";

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage();
  const q = parseFounderQuery(await searchParams);
  const [sum, list, managers, ventures, apps] = await Promise.all([
    founderSummary(staff), listFounders(staff, q), listManagerCandidates(staff),
    prisma.venture.findMany({ select: { applicationId: true } }),
    prisma.founderApplication.findMany({ where: { status: { in: [...QUALIFIED] } }, orderBy: { createdAt: "desc" }, omit: { ipHash: true, idempotencyKey: true } }),
  ]);
  const taken = new Set(ventures.map((v) => v.applicationId));
  const eligible = apps.filter((a) => !taken.has(a.id));
  const filtered = !!(q.q || q.state || q.manager || q.demo || q.attention);
  const from = list.count === 0 ? 0 : (list.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(list.count, list.page * PAGE_SIZE);
  return (
    <div className="grid gap-10">
      <section aria-label="Founders at a glance">
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <li><Tile label="All founders" n={sum.total} to="/admin/ventures" on={!filtered} /></li>
          <li><Tile label="Onboarding" n={sum.onboarding} to={href({}, { state: "onboarding" })} on={q.state === "onboarding"} hint="Portal not yet open (billing, messages, documents only)" /></li>
          <li><Tile label="Active" n={sum.active} to={href({}, { state: "active" })} on={q.state === "active"} /></li>
          <li><Tile label="Paused" n={sum.paused} to={href({}, { state: "paused" })} on={q.state === "paused"} hint="Founder access locked by an admin" /></li>
          <li><Tile label="Need action" n={sum.needAction} to={href({}, { attention: true })} on={!!q.attention} hint={`${sum.items} item${sum.items === 1 ? "" : "s"} waiting on Hittica`} /></li>
          <li><Tile label="No manager" n={sum.unassigned} to={href({}, { manager: "none" })} on={q.manager === "none"} /></li>
        </ul>
      </section>

      <section aria-labelledby="founders-list">
        <form method="get" action="/admin/ventures" role="search" aria-label="Filter founders" className="grid gap-3 border border-hairline bg-cream/60 p-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto_auto] lg:items-end">
          <div><label htmlFor="f-q" className={labelText}>Search</label><input id="f-q" name="q" defaultValue={q.q ?? ""} placeholder="Brand, founder, email or reference" className={field} maxLength={80} /></div>
          <div><label htmlFor="f-state" className={labelText}>Status</label>
            <select id="f-state" name="state" defaultValue={q.state ?? ""} className={field}><option value="">Any</option>{STATES.map((s) => <option key={s} value={s}>{STATE_LABEL[s]}</option>)}</select></div>
          <div><label htmlFor="f-manager" className={labelText}>Manager</label>
            <select id="f-manager" name="manager" defaultValue={q.manager ?? ""} className={field}><option value="">Anyone</option><option value="none">Unassigned</option>{managers.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.email}</option>)}</select></div>
          <div><label htmlFor="f-demo" className={labelText}>Data</label>
            <select id="f-demo" name="demo" defaultValue={q.demo ?? ""} className={field}><option value="">Real and demo</option><option value="real">Real only</option><option value="demo">Demo only</option></select></div>
          <label className="flex items-center gap-2 pb-2.5 text-xs"><input type="checkbox" name="attention" value="1" defaultChecked={!!q.attention} className="size-4 accent-ink" /> Needs action</label>
          <div className="flex gap-2"><button type="submit" className={btnInk}>Apply</button>{filtered && <Link href="/admin/ventures" className={btnLine}>Reset</Link>}</div>
        </form>

        <div className="mt-6 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="founders-list" className="font-display text-[11px] uppercase tracking-[0.3em] text-taupe">{filtered ? "Matching founders" : "Founders"}</h2>
          <p className="text-xs text-taupe" aria-live="polite">{list.count === 0 ? "None" : `${from}–${to} of ${list.count}`}</p>
        </div>

        {list.rows.length === 0 ? <div className="mt-3"><Empty>{filtered ? "No founder matches these filters." : "No founders yet. Create a venture from a qualified application below."}</Empty></div> : (
          <ul className="mt-3 divide-y divide-hairline border border-hairline bg-cream">
            <li aria-hidden className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] gap-4 px-4 py-2 font-display text-[9px] uppercase tracking-[0.26em] text-taupe lg:grid">
              <span>Founder</span><span>Launch</span><span>Manager</span><span>Waiting on</span><span />
            </li>
            {list.rows.map((v) => {
              const w = v.work, n = actionsOf(w), pct = v.progress.total ? Math.round((v.progress.done / v.progress.total) * 100) : 0;
              const base = `/admin/ventures/${v.id}`;
              return (
                <li key={v.id} className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto] lg:items-center lg:gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link href={base} className="font-serif text-xl leading-tight hover:text-cognac">{v.name}</Link>
                      <span className={`border px-2 py-0.5 font-display text-[8px] uppercase tracking-[0.2em] ${STATE_TONE[v.state]}`}>{STATE_LABEL[v.state]}</span>
                      {v.isDemo && <Demo />}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-taupe">{v.founder ? <>{v.founder.name ?? "Founder"} · {v.founder.email}</> : "No founder has accepted the invitation yet"}</p>
                    {v.state === "paused" && v.suspendedReason && <p className="mt-1 text-xs text-cognac">Paused: {v.suspendedReason}</p>}
                  </div>
                  <div>
                    <p className="text-xs tabular-nums text-taupe"><span className="lg:hidden">Launch </span>{v.progress.done}/{v.progress.total} milestones</p>
                    <div className="mt-1.5 h-1 w-full bg-hairline" role="img" aria-label={`${pct}% of launch milestones done`}><div className="h-full bg-brass" style={{ width: `${pct}%` }} /></div>
                  </div>
                  <p className="text-xs">{v.manager ? v.manager : <span className="text-cognac">Unassigned</span>}</p>
                  <ul className="flex flex-wrap gap-1.5" aria-label={`Open items for ${v.name}`}>
                    {w.quotesToGive > 0 && <li><Link href={`${base}/supply`} className={`${chip} border-cognac/50 text-cognac`}>{w.quotesToGive} to quote</Link></li>}
                    {w.supplyToStart > 0 && <li><Link href={`${base}/supply`} className={`${chip} border-cognac/50 text-cognac`}>{w.supplyToStart} to start</Link></li>}
                    {w.ordersToShip > 0 && <li><Link href={`${base}/fulfilment`} className={`${chip} border-cognac/50 text-cognac`}>{w.ordersToShip} to ship</Link></li>}
                    {w.returnsOpen > 0 && <li><Link href={`${base}/fulfilment`} className={`${chip} border-cognac/50 text-cognac`}>{w.returnsOpen} return{w.returnsOpen === 1 ? "" : "s"}</Link></li>}
                    {w.changesRequested > 0 && <li><Link href={`${base}/work`} className={`${chip} border-cognac/50 text-cognac`}>{w.changesRequested} revision{w.changesRequested === 1 ? "" : "s"}</Link></li>}
                    {w.awaitingReply && <li><Link href={`${base}/work`} className={`${chip} border-cognac/50 text-cognac`}>Reply due</Link></li>}
                    {w.unconfirmedLedger > 0 && <li><Link href={`${base}/finance`} className={`${chip} border-cognac/50 text-cognac`}>{w.unconfirmedLedger} to confirm</Link></li>}
                    {w.invoicesOpen > 0 && <li><Link href={`${base}/finance`} className={`${chip} ${w.invoicesOverdue ? "border-cognac/50 text-cognac" : "border-hairline text-taupe"}`}>{w.invoicesOpen} invoice{w.invoicesOpen === 1 ? "" : "s"}{w.invoicesOverdue ? ` · ${w.invoicesOverdue} overdue` : ""}</Link></li>}
                    {w.approvalsPending > 0 && <li><Link href={`${base}/work`} className={`${chip} border-hairline text-taupe`}>{w.approvalsPending} with founder</Link></li>}
                    {w.ordersOpen > 0 && w.ordersToShip === 0 && <li><Link href={`${base}/fulfilment`} className={`${chip} border-hairline text-taupe`}>{w.ordersOpen} order{w.ordersOpen === 1 ? "" : "s"} open</Link></li>}
                    {n === 0 && w.invoicesOpen === 0 && w.approvalsPending === 0 && w.ordersOpen === 0 && <li className="text-xs text-taupe">Nothing waiting</li>}
                  </ul>
                  <Link href={base} className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac lg:justify-self-end">Open<span className="sr-only"> {v.name}</span></Link>
                </li>
              );
            })}
          </ul>
        )}

        {list.pages > 1 && (
          <nav aria-label="Founders pages" className="mt-4 flex items-center justify-between text-xs">
            {list.page > 1 ? <Link href={href(q, { page: list.page - 1 })} rel="prev" className={btnLine}>Previous</Link> : <span />}
            <span className="text-taupe">Page {list.page} of {list.pages}</span>
            {list.page < list.pages ? <Link href={href(q, { page: list.page + 1 })} rel="next" className={btnLine}>Next</Link> : <span />}
          </nav>
        )}
      </section>

      <section>
        <h2 className="font-display text-[11px] uppercase tracking-[0.3em] text-taupe">Qualified applications without a venture</h2>
        <p className="mt-1 text-xs text-taupe">Proposal signed or later. Creating a venture does not give portal access; you invite the founder afterwards.</p>
        {eligible.length === 0 ? <div className="mt-4"><Empty>None waiting.</Empty></div> : (
          <ul className="mt-4 divide-y divide-hairline border border-hairline bg-cream">
            {eligible.map((a) => (
              <li key={a.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
                <div><p className="font-serif text-xl">{a.brandName || a.fullName} {a.isTest && <Demo />}</p><p className="text-xs text-taupe">{a.reference} · {a.email} · <Badge s={a.status} /> {founderStatusLabel(a.status)}</p></div>
                <ActionForm action={createVentureAction.bind(null, a.id) as never} submit="Create venture" />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h2 className="font-display text-[11px] uppercase tracking-[0.3em] text-taupe">Application status link</h2>
        <p className="mt-1 text-xs text-taupe">An opaque read-only link that shows one application&rsquo;s stage. Creating a new one revokes the previous link. Email is optional per link (dry-run unless live sending is on); otherwise copy it from the result.</p>
        <ul className="mt-4 divide-y divide-hairline border border-hairline bg-cream">
          {(await prisma.founderApplication.findMany({ orderBy: { createdAt: "desc" }, take: 20, select: { id: true, reference: true, fullName: true, status: true, isTest: true } })).map((a) => (
            <li key={a.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
              <p className="text-sm">{a.reference} · {a.fullName} <span className="text-taupe">· {founderStatusLabel(a.status)}</span> {a.isTest && <Demo />}</p>
              <ActionForm action={statusLinkAction.bind(null, a.id) as never} submit="New status link" line showData><label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" name="notify" value="1" /> Also email it to the applicant</label></ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function AdminVenturesPage(props: PageProps<"/admin/ventures">) {
  return (
    <>
      <PageHeader eyebrow="Hittica Partners" title="Founders" description="One workspace per founder. Each venture is its own tenant: founders only ever see their own." />
      <div className="mt-8"><Suspense fallback={<Skeleton className="h-96" />}><Content searchParams={props.searchParams} /></Suspense></div>
    </>
  );
}
