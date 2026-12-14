import type { Metadata } from "next";
import { Suspense } from "react";
import ShopHeader from "@/components/shop/ShopHeader";
import ShopView from "@/components/shop/ShopView";
import ShopWithParams from "@/components/shop/ShopWithParams";
import { getAllProducts } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Shop the collection",
  description: "Belts, wallets, bags, jackets, shoes and sandals in full-grain leather.",
};

export default async function ShopPage() {
  const products = await getAllProducts();
  return (
    <main id="main" className="flex-1">
      <ShopHeader
        eyebrow="The collection"
        title="All"
        italic="pieces"
        blurb="Eighteen pieces across six disciplines, each cut, stitched and burnished by one pair of hands."
        crumbs={[
          { href: "/", label: "Home" },
          { href: "/shop", label: "Shop" },
        ]}
      />
      {/* Fallback = full, unfiltered grid so the static shell is complete. */}
      <Suspense fallback={<ShopView products={products} />}>
        <ShopWithParams products={products} />
      </Suspense>
    </main>
  );
}
