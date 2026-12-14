import { Supply } from "@/components/portal/panels";
import { loadSupply } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/supply", "Supply orders", "Request and approve samples, custom work, packaging and reorders.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal();
  return <Supply items={await loadSupply(actor, ventureId)} mode="founder" ventureId={ventureId} cur="USD" />;
}
