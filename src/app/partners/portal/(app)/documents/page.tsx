import { Documents } from "@/components/portal/panels";
import { loadDocuments } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/documents", "Documents", "Your venture's documents.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal("onboarding");
  return <Documents items={await loadDocuments(actor, ventureId)} ventureId={ventureId} />;
}
