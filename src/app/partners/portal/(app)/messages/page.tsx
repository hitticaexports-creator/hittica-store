import { Messages } from "@/components/portal/panels";
import { loadMessages } from "@/lib/portal/queries";
import { loadManager } from "@/lib/portal/ventures";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/messages", "Messages", "Message the Hittica team.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal("onboarding");
  const [items, manager] = await Promise.all([loadMessages(actor, ventureId), loadManager(actor, ventureId)]);
  return <Messages items={items} ventureId={ventureId} manager={manager?.name ?? null} />;
}
