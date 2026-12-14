import type { Metadata } from "next";
import PartnerFooter from "@/components/partners/PartnerFooter";
import PartnerHeader from "@/components/partners/PartnerHeader";
import { fontVariables } from "@/lib/fonts";
import { partnersIndexable, partnersOrigin } from "@/lib/partners/site";
import "../globals.css";

/*
 * Hittica Partners (hittica.store) — its own ROOT layout, fully separate from retail (app/(retail)):
 * no cart, catalogue, session or smooth-scroll providers. Served at clean URLs on partner hosts (proxy
 * rewrite) and at /partners/* in local preview.
 */
export const metadata: Metadata = {
  metadataBase: new URL(partnersOrigin()),
  title: { default: "Hittica Partners — Founders Studio & B2B Trade", template: "%s · Hittica Partners" },
  description: "Launch a leather brand with Hittica, or source wholesale leather, equestrian and pet products through B2B Trade.",
  robots: partnersIndexable() ? { index: true, follow: true } : { index: false, follow: false },
};

export default function PartnersLayout({ children }: LayoutProps<"/partners">) {
  return (
    <html lang="en" className={`${fontVariables} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-canvas text-ink">
        <a href="#main" className="sr-only z-[90] bg-ink px-4 py-2 text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
          Skip to content
        </a>
        <PartnerHeader />
        <main id="main" className="flex flex-1 flex-col">
          {children}
        </main>
        <PartnerFooter />
      </body>
    </html>
  );
}
