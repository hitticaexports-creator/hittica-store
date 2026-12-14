import type { Metadata } from "next";
import { Suspense } from "react";
import PartnerQueue from "@/components/admin/partners/PartnerQueue";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminPartners } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Partners submissions" };

async function Queue() {
  const { founders, rfqs } = await getAdminPartners();
  return <PartnerQueue founders={founders} rfqs={rfqs} />;
}

export default function AdminPartnersPage() {
  return (
    <>
      <PageHeader eyebrow="Hittica Partners" title="Submissions" description="Founder applications and B2B quote requests from the partner site. Advance each one along its journey and keep internal notes." />
      <div className="mt-8"><Suspense fallback={<Skeleton className="h-96" />}><Queue /></Suspense></div>
    </>
  );
}
