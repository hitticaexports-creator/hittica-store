"use client";

import { SessionProvider } from "next-auth/react";
import type { ReactNode } from "react";
import CatalogProvider from "@/components/shell/CatalogProvider";
import CartDrawer from "@/components/shell/CartDrawer";
import ChromeGate from "@/components/shell/ChromeGate";
import CurrencyProvider from "@/components/shell/CurrencyProvider";
import Cursor from "@/components/shell/Cursor";
import QuickView from "@/components/shell/QuickView";
import SearchOverlay from "@/components/shell/SearchOverlay";
import SettingsProvider from "@/components/shell/SettingsProvider";
import SmoothScroll from "@/components/shell/SmoothScroll";
import type { StoreSettings } from "@/lib/settings";
import type { ProductCardData } from "@/lib/types";

const ADMIN = ["/admin"];

export default function Providers({
  products,
  settings,
  children,
}: {
  products: ProductCardData[];
  settings: StoreSettings;
  children: ReactNode;
}) {
  return (
    <SessionProvider>
      <SettingsProvider settings={settings}>
        <CurrencyProvider rates={settings.rates}>
          <CatalogProvider products={products}>
            <SmoothScroll>
              {children}
              <CartDrawer />
              <SearchOverlay />
              <QuickView />
              {/* Dense admin tables keep the native cursor. */}
              <ChromeGate routes={ADMIN}>
                <Cursor />
              </ChromeGate>
            </SmoothScroll>
          </CatalogProvider>
        </CurrencyProvider>
      </SettingsProvider>
    </SessionProvider>
  );
}
