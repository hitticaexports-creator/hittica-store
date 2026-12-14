import type { Metadata } from "next";
import ChromeGate from "@/components/shell/ChromeGate";
import Footer from "@/components/shell/Footer";
import Header from "@/components/shell/Header";
import Providers from "@/components/shell/Providers";
import { getAllProducts } from "@/lib/catalog";
import { retailOrigin } from "@/lib/partners/site";
import { getStoreSettings } from "@/lib/settings.server";
import { fontVariables } from "@/lib/fonts";
import "../globals.css";

export const metadata: Metadata = {
  // Retail canonicals resolve against the retail origin; partner pages set their own (see partners/layout).
  metadataBase: new URL(retailOrigin()),
  title: {
    default: "Hittica — Western Luxury Leather",
    template: "%s · Hittica",
  },
  description:
    "Hand-finished Western luxury leather: belts, wallets, bags, jackets, shoes and sandals.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [products, settings] = await Promise.all([getAllProducts(), getStoreSettings()]);

  return (
    <html
      lang="en"
      className={`${fontVariables} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <a
          href="#main"
          className="sr-only z-[90] bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Providers products={products} settings={settings}>
          <ChromeGate>
            <Header />
          </ChromeGate>
          {children}
          <ChromeGate>
            <Footer />
          </ChromeGate>
        </Providers>
      </body>
    </html>
  );
}
