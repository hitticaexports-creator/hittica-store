"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { ProductCardData } from "@/lib/types";

interface CatalogValue {
  products: ProductCardData[];
  bySlug: Map<string, ProductCardData>;
}

const CatalogContext = createContext<CatalogValue>({ products: [], bySlug: new Map() });

/** Makes the (small, cached) catalog available to search, quick-view and wishlist. */
export default function CatalogProvider({
  products,
  children,
}: {
  products: ProductCardData[];
  children: ReactNode;
}) {
  const value = useMemo(
    () => ({ products, bySlug: new Map(products.map((p) => [p.slug, p])) }),
    [products],
  );
  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  return useContext(CatalogContext);
}
