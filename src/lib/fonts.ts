import { Cormorant_Garamond, Inter, Syne } from "next/font/google";

/** Shared by the retail and partner root layouts. */
export const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
  style: ["normal", "italic"],
});
export const syne = Syne({ variable: "--font-syne", subsets: ["latin"] });
export const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const fontVariables = `${cormorant.variable} ${syne.variable} ${inter.variable}`;
