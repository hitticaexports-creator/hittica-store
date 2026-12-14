import Page from "@/components/partners/Page";
import { Suspense } from "react";
import RfqForm from "@/components/partners/RfqForm";
import { getB2BCounts } from "@/lib/b2b/catalog";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/trade/rfq", "Request a quote — B2B Trade", "Send one request for quote covering several Hittica trade products.");

async function Form() {
  const counts = await getB2BCounts();
  return <RfqForm liveCount={(counts.equestrian ?? 0) + (counts["pet-products"] ?? 0)} />;
}

export default function RfqPage() {
  return (
    <Page narrow kicker="B2B Trade" title={<>Request <em className="text-cognac">a quote.</em></>}
      intro="Add the quantity for each product, tell us where it is going and when you need it. This is a request, not an order — nothing is charged.">
      <Suspense fallback={<div className="min-h-96" />}><Form /></Suspense>
    </Page>
  );
}
