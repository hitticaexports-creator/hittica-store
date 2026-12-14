import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import ActionForm from "@/components/portal/ActionForm";
import { Milestones } from "@/components/portal/panels";
import { Badge, Demo, Panel, input, lab, when } from "@/components/portal/ui";
import { assignManagerAction, inviteAction, revokeLinkAction, waiveOnboardingAction } from "@/lib/portal/actions";
import { overview } from "@/lib/portal/portal";
import { listManagerCandidates } from "@/lib/portal/ventures";
import { loadTimeline } from "@/lib/portal/queries";
import { requireStaffPage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const v = await prisma.venture.findUnique({ where: { id }, include: { members: { include: { user: { select: { email: true, name: true } } } } } });
  if (!v) notFound();
  const [o, events, links, staffUsers] = await Promise.all([
    overview(staff, id), loadTimeline(staff, id, 25),
    prisma.accessLink.findMany({ where: { ventureId: id, kind: "INVITE" }, orderBy: { createdAt: "desc" }, take: 10 }),
    listManagerCandidates(staff),
  ]);
  return (
    <>
      <PageHeader eyebrow="Venture" title={v.name} description={v.isDemo ? "Demo venture: local fixture data, no real customers." : "Founder workspace."} />
      <Panel title="Portal access" kicker="Onboarding → operational">
        <p className="text-sm">State: <Badge s={v.accessState} /> {v.accessState === "ACTIVE" ? <span className="text-xs text-taupe">via {v.activationVia?.toLowerCase()} · {v.activatedAt ? when(v.activatedAt) : ""}{v.waiverReason ? ` · waiver: ${v.waiverReason}` : ""}</span> : <span className="text-xs text-taupe">Founder sees billing, messages and documents only. Opens when a MANUAL receipt covers the onboarding invoice, or by an audited waiver.</span>}</p>
        {v.accessState !== "ACTIVE" && <ActionForm action={waiveOnboardingAction.bind(null, id)} submit="Open by waiver" confirm="Open the operational portal without a confirmed onboarding payment? This is audited." className="mt-4 max-w-xl"><label className={lab}>Reason (recorded in the audit trail)</label><input name="reason" required minLength={15} className={input} /></ActionForm>}
      </Panel>
      <Panel title="Hittica manager" kicker="Founder's named contact">
        <p className="text-sm text-taupe">The founder sees this name (not the email) on their portal and in Support.</p>
        <ActionForm action={assignManagerAction.bind(null, id)} submit="Save manager" className="mt-4 max-w-sm">
          <label className={lab}>Manager</label>
          <select name="managerId" defaultValue={v.managerId ?? ""} className={input}><option value="">None assigned</option>{staffUsers.map((u) => <option key={u.id} value={u.id}>{u.name ?? u.email} ({u.role})</option>)}</select>
        </ActionForm>
      </Panel>
      <Panel title="Members and invitations" kicker="Invite · members">
        <ul className="grid gap-2 text-sm">{v.members.map((m) => <li key={m.id}>{m.user.name ?? m.user.email} <span className="text-taupe">· {m.user.email} · {m.role}</span></li>)}{v.members.length === 0 && <li className="text-taupe">No founder has accepted yet.</li>}</ul>
        <ActionForm action={inviteAction.bind(null, id)} submit="Create invitation link" showData className="mt-5 border-t border-hairline pt-5">
          <label className={lab}>Founder email</label><input name="email" type="email" required className={`${input} max-w-sm`} />
          <label className="mt-3 flex items-center gap-2 text-xs"><input type="checkbox" name="notify" value="1" /> Also email this link to the founder (dry-run unless live sending is switched on)</label>
          <p className="mt-2 text-xs text-taupe">Unticked, nothing is sent: copy the link (open it on the partner host). It works once, for that email, for 7 days.</p>
        </ActionForm>
        {links.length > 0 && <ul className="mt-5 grid gap-2 text-xs">{links.map((l) => <li key={l.id} className="flex flex-wrap items-center gap-3"><span>{l.email}</span><Badge s={l.revokedAt ? "REVOKED" : l.usedAt ? "USED" : l.expiresAt < new Date() ? "EXPIRED" : "OPEN"} /><span className="text-taupe">{when(l.createdAt)}</span>{!l.revokedAt && !l.usedAt && <ActionForm action={revokeLinkAction.bind(null, l.id) as never} submit="Revoke" line className="[&>div]:mt-0" />}</li>)}</ul>}
      </Panel>
      <Milestones items={o.milestones} mode="staff" ventureId={id} />
      <Panel title="Audit trail" kicker="Immutable">
        <ul className="grid gap-1 text-xs">{events.map((e) => <li key={e.id}>{when(e.at)} · <Badge s={e.actorType} /> {e.action}</li>)}</ul>
      </Panel>
      {v.isDemo && <p className="text-xs"><Demo /></p>}
    </>
  );
}

export default function Page(props: PageProps<"/admin/ventures/[id]">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} /></Suspense>;
}
