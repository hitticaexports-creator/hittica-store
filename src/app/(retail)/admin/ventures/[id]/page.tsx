import { notFound } from "next/navigation";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import ActionForm from "@/components/portal/ActionForm";
import { Milestones } from "@/components/portal/panels";
import { Badge, Demo, Panel, input, lab, when } from "@/components/portal/ui";
import { actionsOf, loadWork, stateOf, ventureAudit, workOf } from "@/lib/admin/founders";
import { founderStatusLabel } from "@/lib/partners/journey";
import { assignManagerAction, inviteAction, resumeVentureAction, revokeLinkAction, suspendVentureAction, waiveOnboardingAction } from "@/lib/portal/actions";
import { overview } from "@/lib/portal/portal";
import { listManagerCandidates } from "@/lib/portal/ventures";
import { requireStaffPage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

const STATE_LABEL: Record<string, string> = { onboarding: "Onboarding", active: "Active", paused: "Paused" };
const STATE_TONE: Record<string, string> = { onboarding: "border-brass text-taupe", active: "border-ink/30 text-ink", paused: "border-cognac/60 text-cognac" };
const stamp = (d: Date | string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
const human = (a: string) => a.replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const chip = "inline-flex items-center gap-1 border px-2 py-1 font-display text-[9px] uppercase tracking-[0.18em] transition-colors hover:border-cognac hover:text-cognac";
const dt = "font-display text-[9px] uppercase tracking-[0.26em] text-taupe";

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 border border-hairline bg-cream px-4 py-3"><p className={dt}>{label}</p><div className="mt-1.5 text-sm">{children}</div></div>;
}

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const sp = await searchParams;
  const auditPage = Number(Array.isArray(sp.audit) ? sp.audit[0] : sp.audit) || 1;
  const v = await prisma.venture.findUnique({ where: { id }, include: { members: { include: { user: { select: { email: true, name: true } } }, orderBy: { createdAt: "asc" } } } });
  if (!v) notFound();
  const [o, audit, links, staffUsers, app, work, manager] = await Promise.all([
    overview(staff, id), ventureAudit(staff, id, auditPage),
    prisma.accessLink.findMany({ where: { ventureId: id, kind: "INVITE" }, orderBy: { createdAt: "desc" }, take: 10 }),
    listManagerCandidates(staff),
    v.applicationId ? prisma.founderApplication.findUnique({ where: { id: v.applicationId }, select: { reference: true, status: true, fullName: true, email: true, country: true, track: true, createdAt: true } }) : null,
    loadWork([id]),
    v.managerId ? prisma.user.findUnique({ where: { id: v.managerId }, select: { name: true, email: true } }) : null,
  ]);
  const w = workOf(work, id), state = stateOf(v), owner = v.members[0];
  const done = o.milestones.filter((m) => m.status === "DONE").length, pct = o.milestones.length ? Math.round((done / o.milestones.length) * 100) : 0;
  const base = `/admin/ventures/${id}`;
  // [label, path, note, waiting-on-Hittica?]: only Hittica-side items are highlighted; items with the founder or unpaid invoices are informational.
  const j = (...p: (string | false)[]) => p.filter(Boolean).join(" · ") || null;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const mods: [string, string, string | null, boolean][] = [
    ["Approvals & documents", "/work", j(w.changesRequested > 0 && plural(w.changesRequested, "revision"), w.awaitingReply && "reply due", w.approvalsPending > 0 && `${w.approvalsPending} with founder`), w.changesRequested > 0 || w.awaitingReply],
    ["Supply orders", "/supply", j(w.quotesToGive > 0 && `${w.quotesToGive} to quote`, w.supplyToStart > 0 && `${w.supplyToStart} to start`), w.quotesToGive > 0 || w.supplyToStart > 0],
    ["Stock & orders", "/fulfilment", j(w.ordersToShip > 0 && `${w.ordersToShip} to ship`, w.returnsOpen > 0 && plural(w.returnsOpen, "return"), w.ordersToShip === 0 && w.ordersOpen > 0 && `${w.ordersOpen} open`), w.ordersToShip > 0 || w.returnsOpen > 0],
    ["Finance", "/finance", j(w.invoicesOpen > 0 && `${plural(w.invoicesOpen, "invoice")}${w.invoicesOverdue ? ` (${w.invoicesOverdue} overdue)` : ""}`, w.unconfirmedLedger > 0 && `${w.unconfirmedLedger} to confirm`), w.unconfirmedLedger > 0 || w.invoicesOverdue > 0],
    ["Social", "/social", null, false],
    ["Analytics", "/analytics", null, false],
  ];
  return (
    <>
      <PageHeader eyebrow="Founder workspace" title={v.name} description={v.isDemo ? "Demo venture: sample data only, no real customers or money." : "Everything for this founder in one place."}>
        <span className={`border px-2.5 py-1 font-display text-[9px] uppercase tracking-[0.22em] ${STATE_TONE[state]}`}>{STATE_LABEL[state]}</span>
        {v.isDemo && <Demo />}
      </PageHeader>

      {state === "paused" && (
        <p role="status" className="border border-cognac/50 bg-cream p-4 text-sm"><strong className="font-medium text-cognac">Founder access is paused</strong> since {v.suspendedAt ? stamp(v.suspendedAt) : ""}: {v.suspendedReason}. Records, onboarding state and finance/admin access are unchanged.</p>
      )}

      <section aria-label="Current state" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Founder">{owner ? <><p className="truncate font-medium">{owner.user.name ?? "Founder"}</p><p className="truncate text-xs text-taupe">{owner.user.email}</p></> : <p className="text-taupe">Invitation not accepted yet{links[0] && !links[0].usedAt && !links[0].revokedAt && links[0].expiresAt > new Date() ? ` (open until ${when(links[0].expiresAt)})` : ""}</p>}</Stat>
        <Stat label="Hittica manager">{manager ? <><p className="font-medium">{manager.name ?? manager.email}</p><p className="truncate text-xs text-taupe">{manager.email}</p></> : <p className="text-cognac">Unassigned</p>}</Stat>
        <Stat label="Application">{app ? <><p className="font-medium">{app.reference}</p><p className="text-xs text-taupe">{founderStatusLabel(app.status)} · {app.country}</p></> : <p className="text-taupe">Created without an application</p>}</Stat>
        <Stat label="Launch progress"><p className="tabular-nums">{done} of {o.milestones.length} milestones</p><div className="mt-2 h-1 bg-hairline" role="img" aria-label={`${pct}% done`}><div className="h-full bg-brass" style={{ width: `${pct}%` }} /></div></Stat>
      </section>

      <section aria-label="Modules and open items">
        <p className={dt}>{actionsOf(w) ? `${actionsOf(w)} item${actionsOf(w) === 1 ? "" : "s"} waiting on Hittica` : "Nothing waiting on Hittica"}</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {mods.map(([label, path, note, hot]) => <li key={path}><Link href={`${base}${path}`} className={`${chip} ${hot ? "border-cognac/50 text-cognac" : "border-hairline text-ink"}`}>{label}{note && <span className="normal-case tracking-normal"> · {note}</span>}</Link></li>)}
        </ul>
      </section>

      <Panel title="Founder access" kicker={state === "paused" ? "Paused" : "Lock / unlock"}>
        {state === "paused" ? (
          <>
            <p className="text-sm text-taupe">Founders of this venture cannot open the portal, documents, receipts or actions while paused. Nothing is deleted and the onboarding state ({v.accessState.toLowerCase()}) is kept.</p>
            <ActionForm action={resumeVentureAction.bind(null, id)} submit="Restore access" className="mt-4 max-w-xl" confirm="Restore founder access for this venture? This is audited.">
              <label className={lab} htmlFor="resume-reason">Reason (recorded in the audit trail)</label><input id="resume-reason" name="reason" required minLength={15} maxLength={300} className={input} />
            </ActionForm>
          </>
        ) : (
          <>
            <p className="text-sm text-taupe">Pausing locks every founder path (pages, documents, receipts, actions, existing sessions). Admin and finance access, records and onboarding state are untouched. You can restore access at any time.</p>
            <ActionForm action={suspendVentureAction.bind(null, id)} submit="Pause founder access" line className="mt-4 max-w-xl" confirm="Pause founder access for this venture? The founder is locked out immediately. This is audited.">
              <label className={lab} htmlFor="pause-reason">Reason (recorded in the audit trail)</label><input id="pause-reason" name="reason" required minLength={15} maxLength={300} className={input} />
            </ActionForm>
          </>
        )}
      </Panel>

      <Panel title="Portal access" kicker="Onboarding → operational">
        <p className="text-sm">State: <Badge s={v.accessState} /> {v.accessState === "ACTIVE" ? <span className="text-xs text-taupe">via {v.activationVia?.toLowerCase()} · {v.activatedAt ? when(v.activatedAt) : ""}{v.waiverReason ? ` · waiver: ${v.waiverReason}` : ""}</span> : <span className="text-xs text-taupe">Founder sees billing, messages and documents only. Opens when a MANUAL receipt covers the onboarding invoice, or by an audited waiver.</span>}</p>
        {v.accessState !== "ACTIVE" && <ActionForm action={waiveOnboardingAction.bind(null, id)} submit="Open by waiver" confirm="Open the operational portal without a confirmed onboarding payment? This is audited." className="mt-4 max-w-xl"><label className={lab}>Reason (recorded in the audit trail)</label><input name="reason" required minLength={15} className={input} /></ActionForm>}
      </Panel>

      <Panel title="Hittica manager" kicker="Founder's named contact">
        <p className="text-sm text-taupe">The founder sees this name (not the email) on their portal and in Support.</p>
        <ActionForm action={assignManagerAction.bind(null, id)} submit="Save manager" className="mt-4 max-w-sm">
          <label className={lab} htmlFor="mgr">Manager</label>
          <select id="mgr" name="managerId" defaultValue={v.managerId ?? ""} className={input}><option value="">None assigned</option>{staffUsers.map((u) => <option key={u.id} value={u.id}>{u.name ?? u.email} ({u.role})</option>)}</select>
        </ActionForm>
      </Panel>

      <Panel title="Account and invitations" kicker="Members · links">
        <div className="overflow-x-auto" data-lenis-prevent>
          <table className="w-full min-w-[34rem] border-collapse text-left text-sm">
            <caption className="sr-only">Portal members and invitation links</caption>
            <thead><tr className="border-b border-hairline"><th scope="col" className={`${dt} py-2 pr-4 font-normal`}>Who</th><th scope="col" className={`${dt} py-2 pr-4 font-normal`}>Role / status</th><th scope="col" className={`${dt} py-2 pr-4 font-normal`}>Date</th><th scope="col" className="py-2" /></tr></thead>
            <tbody className="divide-y divide-hairline">
              {v.members.map((m) => <tr key={m.id}><td className="py-2.5 pr-4"><span className="font-medium">{m.user.name ?? "Founder"}</span><span className="block text-xs text-taupe">{m.user.email}</span></td><td className="pr-4"><Badge s={m.role} /> <span className="text-xs text-taupe">account</span></td><td className="pr-4 text-xs text-taupe">Joined {when(m.createdAt)}</td><td /></tr>)}
              {links.map((l) => { const st = l.revokedAt ? "REVOKED" : l.usedAt ? "USED" : l.expiresAt < new Date() ? "EXPIRED" : "OPEN"; return (
                <tr key={l.id}><td className="py-2.5 pr-4"><span className="text-xs">{l.email}</span><span className="block text-xs text-taupe">Invitation link</span></td><td className="pr-4"><Badge s={st} /></td><td className="pr-4 text-xs text-taupe">{st === "OPEN" ? `Expires ${when(l.expiresAt)}` : `Created ${when(l.createdAt)}`}</td>
                  <td className="text-right">{st === "OPEN" && <ActionForm action={revokeLinkAction.bind(null, l.id) as never} submit="Revoke" line />}</td></tr>); })}
              {v.members.length === 0 && links.length === 0 && <tr><td colSpan={4} className="py-3 text-taupe">No founder account and no invitation yet.</td></tr>}
            </tbody>
          </table>
        </div>
        <ActionForm action={inviteAction.bind(null, id)} submit="Create invitation link" showData className="mt-5 border-t border-hairline pt-5">
          <label className={lab} htmlFor="inv-email">Founder email</label><input id="inv-email" name="email" type="email" required className={`${input} max-w-sm`} />
          <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" name="notify" value="1" /> Also email this link to the founder (dry-run unless live sending is switched on)</label>
          <p className="mt-2 text-xs text-taupe">Unticked, nothing is sent: copy the link (open it on the partner host). It works once, for that email, for 7 days. A new link revokes the previous open one.</p>
        </ActionForm>
      </Panel>

      <Milestones items={o.milestones} mode="staff" ventureId={id} />

      <Panel title="Audit trail" kicker="Immutable · newest first">
        <ol className="divide-y divide-hairline text-xs">
          {audit.events.map((e) => (
            <li key={e.id} className="grid gap-1 py-2.5 sm:grid-cols-[10.5rem_1fr]">
              <time dateTime={new Date(e.at).toISOString()} className="tabular-nums text-taupe">{stamp(e.at)}</time>
              <p><span className="font-medium">{human(e.action)}</span> <span className="text-taupe">· {e.actor ?? e.actorType.toLowerCase()}{e.actor ? ` (${e.actorType.toLowerCase()})` : ""}</span>{e.reason && <span className="block text-taupe">Reason: {e.reason}</span>}</p>
            </li>
          ))}
          {audit.events.length === 0 && <li className="py-3 text-taupe">No events yet.</li>}
        </ol>
        {audit.pages > 1 && (
          <nav aria-label="Audit trail pages" className="mt-4 flex items-center justify-between text-xs">
            {audit.page > 1 ? <Link href={`${base}?audit=${audit.page - 1}`} rel="prev" className="text-cognac underline underline-offset-4">Newer</Link> : <span />}
            <span className="text-taupe">Page {audit.page} of {audit.pages} · {audit.count} events</span>
            {audit.page < audit.pages ? <Link href={`${base}?audit=${audit.page + 1}`} rel="next" className="text-cognac underline underline-offset-4">Older</Link> : <span />}
          </nav>
        )}
      </Panel>
    </>
  );
}

export default function Page(props: PageProps<"/admin/ventures/[id]">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} searchParams={props.searchParams} /></Suspense>;
}
