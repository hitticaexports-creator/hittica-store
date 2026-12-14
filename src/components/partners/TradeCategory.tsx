import { Suspense } from "react";
import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import TradeListing from "@/components/partners/TradeListing";
import { btnLine } from "@/components/partners/styles";
import { getB2BListings } from "@/lib/b2b/catalog";
import { b2bCategory } from "@/lib/b2b/taxonomy";

async function Listings({ category }: { category: string }) {
  const items = await getB2BListings({ category });
  if (!items.length) {
    return <p className="border border-dashed border-hairline p-8 text-sm leading-relaxed text-taupe">No products are published in this category yet. Tell us what you need in a general request instead.</p>;
  }
  return (
    <div className="grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
      {items.map((p, i) => <TradeListing key={p.slug} product={p} priority={i < 2} />)}
    </div>
  );
}

export default function TradeCategory({ slug }: { slug: string }) {
  const cat = b2bCategory(slug)!;
  return (
    <Page kicker="B2B Trade" title={<>{cat.label}</>} intro={cat.blurb}>
      <div className="mb-10"><PLink href="/trade/rfq" className={btnLine}>Review your quote request</PLink></div>
      <Suspense fallback={<div className="min-h-96" />}><Listings category={slug} /></Suspense>
    </Page>
  );
}
