import TradeCategory from "@/components/partners/TradeCategory";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/trade/pet", "Pet — B2B Trade", "Wholesale and private-label leather collars, leads, harnesses and coats. Request a quote.");

export default function Page() {
  return <TradeCategory slug="pet-products" />;
}
