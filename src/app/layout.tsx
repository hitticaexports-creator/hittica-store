import type { Metadata } from "next";
import { Cormorant_Garamond, Inter, Syne } from "next/font/google";
import Footer from "@/components/shell/Footer";
import Header from "@/components/shell/Header";
import Providers from "@/components/shell/Providers";
import { getAllProducts } from "@/lib/catalog";
import "./globals.css";

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
});

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Hittica — Western Luxury Leather",
    template: "%s · Hittica",
  },
  description:
    "Hand-finished Western luxury leather: belts, wallets, bags, jackets, shoes and sandals.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const products = await getAllProducts();

  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${syne.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-obsidian text-bone">
        <a
          href="#main"
          className="sr-only z-[90] bg-gold px-4 py-2 text-obsidian focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <Providers products={products}>
          <Header />
          {children}
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
