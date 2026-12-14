import Page from "@/components/partners/Page";
import RfqForm from "@/components/partners/RfqForm";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/trade/rfq", "Request a quote — B2B Trade", "Send one request for quote covering several Hittica trade products.");

export default function RfqPage() {
  return (
    <Page narrow kicker="B2B Trade" title={<>Request <em className="text-cognac">a quote.</em></>}
      intro="Add the quantity for each product, tell us where it is going and when you need it. This is a request, not an order — nothing is charged.">
      <RfqForm />
    </Page>
  );
}
