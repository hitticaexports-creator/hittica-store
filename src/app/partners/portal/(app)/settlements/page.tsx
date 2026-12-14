import { Settlements } from "@/components/portal/finance-panels";
import { loadSettlements, settlementTerms } from "@/lib/portal/finance";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/settlements", "Settlements", "Signed-off monthly settlements.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  const [items, terms] = await Promise.all([loadSettlements(actor, ventureId), settlementTerms(actor, ventureId)]);
  return <Settlements items={items} mode="founder" ventureId={ventureId} terms={terms} />;
}
