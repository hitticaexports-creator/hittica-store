"use client";

import { useSearchParams } from "next/navigation";
import ShopView, { filtersFromParams } from "@/components/shop/ShopView";
import type { ProductCardData } from "@/lib/types";

/** Reads URL filters (needs a Suspense boundary for static prerendering). */
export default function ShopWithParams({
  products,
  fixedCategory = null,
}: {
  products: ProductCardData[];
  fixedCategory?: string | null;
}) {
  const params = useSearchParams();
  const initial = filtersFromParams(new URLSearchParams(params.toString()));
  if (fixedCategory) initial.categories = [fixedCategory];
  return <ShopView products={products} initial={initial} fixedCategory={fixedCategory} />;
}
