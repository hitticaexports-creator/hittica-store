import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import ActionForm from "@/components/portal/ActionForm";
import { Badge, Demo, Empty, when } from "@/components/portal/ui";
import { founderStatusLabel } from "@/lib/partners/journey";
import { createVentureAction, statusLinkAction } from "@/lib/portal/actions";
import { QUALIFIED } from "@/lib/portal/ventures";
import { requireStaffPage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Ventures" };

async function Content() {
  await requireStaffPage();
  const [ventures, apps] = await Promise.all([
    prisma.venture.findMany({ orderBy: { createdAt: "desc" }, include: { members: true } }),
    prisma.founderApplication.findMany({ where: { status: { in: [...QUALIFIED] } }, orderBy: { createdAt: "desc" }, omit: { ipHash: true, idempotencyKey: true } }),
  ]);
  const taken = new Set(ventures.map((v) => v.applicationId));
  const eligible = apps.filter((a) => !taken.has(a.id));
  return (
    <div className="grid gap-10">
      <section>
        <h2 className="font-display text-[11px] uppercase tracking-[0.3em] text-taupe">Ventures</h2>
        {ventures.length === 0 ? <div className="mt-4"><Empty>No ventures yet.</Empty></div> : (
          <ul className="mt-4 divide-y divide-hairline border border-hairline bg-cream">
            {ventures.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div><Link href={`/admin/ventures/${v.id}`} className="font-serif text-2xl hover:text-cognac">{v.name}</Link>{v.isDemo && <Demo />}<p className="text-xs text-taupe">{v.members.length} member{v.members.length === 1 ? "" : "s"} · created {when(v.createdAt)}</p></div>
                <Link href={`/admin/ventures/${v.id}`} className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac">Open</Link>
              </li>
            ))}
          </ul>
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
        <p className="mt-1 text-xs text-taupe">An opaque read-only link that shows one application&rsquo;s stage. Creating a new one revokes the previous link. Email is optional per link (dry-run unless live sending is on); otherwise copy it to the applicant yourself.</p>
        <ul className="mt-4 divide-y divide-hairline border border-hairline bg-cream">
          {(await prisma.founderApplication.findMany({ orderBy: { createdAt: "desc" }, take: 20, select: { id: true, reference: true, fullName: true, status: true, isTest: true } })).map((a) => (
            <li key={a.id} className="grid gap-2 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
              <p className="text-sm">{a.reference} · {a.fullName} <span className="text-taupe">· {founderStatusLabel(a.status)}</span> {a.isTest && <Demo />}</p>
              <ActionForm action={statusLinkAction.bind(null, a.id) as never} submit="New status link" line showData><label className="mt-2 flex items-center gap-2 text-xs"><input type="checkbox" name="notify" value="1" /> Also email it to the applicant (dry-run unless live)</label></ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function AdminVenturesPage() {
  return (
    <>
      <PageHeader eyebrow="Hittica Partners" title="Ventures" description="Founder workspaces. Each venture is its own tenant: founders only ever see their own." />
      <div className="mt-8"><Suspense fallback={<Skeleton className="h-96" />}><Content /></Suspense></div>
    </>
  );
}
