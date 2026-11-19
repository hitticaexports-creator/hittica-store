"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import CatalogProvider from "@/components/shell/CatalogProvider";
import CartDrawer from "@/components/shell/CartDrawer";
import Cursor from "@/components/shell/Cursor";
import QuickView from "@/components/shell/QuickView";
import SearchOverlay from "@/components/shell/SearchOverlay";
import SmoothScroll from "@/components/shell/SmoothScroll";
import type { ProductCardData } from "@/lib/types";

export default function Providers({
  products,
  children,
}: {
  products: ProductCardData[];
  children: ReactNode;
}) {
  return (
    <SessionProvider>
      <CatalogProvider products={products}>
        <SmoothScroll>
          {children}
          <CartDrawer />
          <SearchOverlay />
          <QuickView />
          <Cursor />
        </SmoothScroll>
      </CatalogProvider>
    </SessionProvider>
  );
}
