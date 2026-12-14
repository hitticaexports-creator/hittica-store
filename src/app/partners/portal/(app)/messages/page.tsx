import { Messages } from "@/components/portal/panels";
import { loadMessages } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/messages", "Messages", "Message the Hittica team.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal("onboarding");
  return <Messages items={await loadMessages(actor, ventureId)} ventureId={ventureId} />;
}
