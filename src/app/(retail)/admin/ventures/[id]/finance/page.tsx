import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { Adapters, Billing, Settlements } from "@/components/portal/finance-panels";
import { loadInvoices, loadSettlements } from "@/lib/portal/finance";
import { requireStaffPage } from "@/lib/portal/session";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const [inv, set] = await Promise.all([loadInvoices(staff, id), loadSettlements(staff, id)]);
  return <><Billing items={inv} mode="staff" ventureId={id} cur="USD" /><Settlements items={set} mode="staff" ventureId={id} /><Adapters /></>;
}
export default function Page(props: PageProps<"/admin/ventures/[id]/finance">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} /></Suspense>;
}
