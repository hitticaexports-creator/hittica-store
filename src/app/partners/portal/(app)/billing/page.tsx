import { Billing } from "@/components/portal/finance-panels";
import { checkoutGate } from "@/lib/payments/invoice-checkout";
import { loadInvoices } from "@/lib/portal/finance";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/billing", "Billing", "Invoices and receipts for your venture.");

export default async function Page() {
  const { actor, ventureId } = await requirePortal("onboarding");
  return <Billing items={await loadInvoices(actor, ventureId)} mode="founder" ventureId={ventureId} cur="USD" cardEnabled={checkoutGate().enabled} />;
}
