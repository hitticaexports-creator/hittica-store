import { Settlements } from "@/components/portal/finance-panels";
import { loadSettlements } from "@/lib/portal/finance";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/settlements", "Settlements", "Signed-off monthly settlements.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  return <Settlements items={await loadSettlements(actor, ventureId)} mode="founder" ventureId={ventureId} />;
}
