import TradeCategory from "@/components/partners/TradeCategory";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/trade/equestrian", "Equestrian — B2B Trade", "Wholesale and private-label saddlery and tack. Request a quote.");

export default function Page() {
  return <TradeCategory slug="equestrian" />;
}
