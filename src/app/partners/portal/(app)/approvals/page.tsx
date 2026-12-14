import { Approvals } from "@/components/portal/panels";
import { loadApprovals } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/approvals", "Approvals", "Branding, sample and store approvals.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  return <Approvals items={await loadApprovals(actor, ventureId)} mode="founder" ventureId={ventureId} docs={[]} />;
}
