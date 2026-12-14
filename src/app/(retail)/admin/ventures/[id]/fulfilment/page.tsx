import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { Orders, Stock } from "@/components/portal/panels";
import { loadOrders, loadStock } from "@/lib/portal/queries";
import { requireStaffPage } from "@/lib/portal/session";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const [stock, orders] = await Promise.all([loadStock(staff, id), loadOrders(staff, id)]);
  return <><Stock data={stock} mode="staff" ventureId={id} /><Orders data={orders} mode="staff" ventureId={id} cur="USD" /></>;
}
export default function Page(props: PageProps<"/admin/ventures/[id]/fulfilment">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} /></Suspense>;
}
