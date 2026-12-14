import { redirect } from "next/navigation";
import { Suspense } from "react";
import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import SignOutButton from "@/components/portal/SignOutButton";
import { ventureIdsOf } from "@/lib/portal/core";
import { currentActor } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = { ...partnerMeta("/portal/paused", "Workspace paused", "Your Hittica founder workspace is paused."), robots: { index: false, follow: false } };

/** Where a founder lands while Hittica has paused their venture. Names the contact; shows no venture data. */
async function Body() {
  const a = await currentActor();
  if (!a || a.role !== "FOUNDER") redirect("/portal/login");
  const [ventureId] = await ventureIdsOf(a);
  const v = ventureId ? await prisma.venture.findUnique({ where: { id: ventureId }, select: { suspendedAt: true, managerId: true } }) : null;
  if (!v?.suspendedAt) redirect("/portal"); // not paused (or no venture): the normal portal decides
  const manager = v.managerId ? await prisma.user.findUnique({ where: { id: v.managerId }, select: { name: true } }) : null;
  return (
    <div className="border border-hairline bg-cream p-6 md:p-8" role="status">
      <p className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Paused by Hittica</p>
      <p className="mt-3 max-w-xl text-sm leading-relaxed">
        Your workspace is paused for now, so orders, documents and billing are not available. Nothing has been deleted, and your launch progress and records are kept exactly as they were.
      </p>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-taupe">
        {manager?.name ? <>Please contact <strong className="font-medium text-ink">{manager.name}</strong> at Hittica</> : <>Please contact the Hittica team</>} to resume access, or write to us from the <PLink href="/contact" className="text-cognac underline underline-offset-4">contact page</PLink>.
      </p>
      <div className="mt-6"><SignOutButton to="/portal/login" /></div>
    </div>
  );
}

export default function PausedPage() {
  return (
    <Page narrow kicker="Founders Studio · Portal" title={<>Workspace <em className="text-cognac">paused.</em></>}>
      <Suspense fallback={<div className="min-h-40" />}><Body /></Suspense>
    </Page>
  );
}
