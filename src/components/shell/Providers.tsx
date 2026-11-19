"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import CatalogProvider from "@/components/shell/CatalogProvider";
import CartDrawer from "@/components/shell/CartDrawer";
import CurrencyProvider from "@/components/shell/CurrencyProvider";
import Cursor from "@/components/shell/Cursor";
import QuickView from "@/components/shell/QuickView";
import SearchOverlay from "@/components/shell/SearchOverlay";
import SmoothScroll from "@/components/shell/SmoothScroll";
import type { ExchangeRates } from "@/lib/currency";
import type { ProductCardData } from "@/lib/types";

export default function Providers({
  products,
  rates,
  children,
}: {
  products: ProductCardData[];
  rates: ExchangeRates;
  children: ReactNode;
}) {
  return (
    <SessionProvider>
      <CurrencyProvider rates={rates}>
        <CatalogProvider products={products}>
          <SmoothScroll>
            {children}
            <CartDrawer />
            <SearchOverlay />
            <QuickView />
            <Cursor />
          </SmoothScroll>
        </CatalogProvider>
      </CurrencyProvider>
    </SessionProvider>
  );
}
