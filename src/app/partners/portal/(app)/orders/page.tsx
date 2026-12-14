import { Orders } from "@/components/portal/panels";
import { loadOrders } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/orders", "Customer orders", "Your customers' orders, shipments and returns.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  return <Orders data={await loadOrders(actor, ventureId)} mode="founder" ventureId={ventureId} cur="USD" />;
}
