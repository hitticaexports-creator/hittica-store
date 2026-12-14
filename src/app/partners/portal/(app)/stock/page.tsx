import { Stock } from "@/components/portal/panels";
import { loadStock } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/stock", "Stock", "Available, reserved and inbound stock.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  return <Stock data={await loadStock(actor, ventureId)} mode="founder" ventureId={ventureId} />;
}
