import type { Metadata } from "next";
import { partnerCanonical } from "@/lib/partners/site";

/** Page metadata with a canonical on the partner origin (never the retail one). */
export const partnerMeta = (path: string, title: string, description: string): Metadata => ({
  title: { absolute: title.includes("Hittica Partners") ? title : `${title} · Hittica Partners` },
  description,
  alternates: { canonical: partnerCanonical(path) },
  openGraph: { title, description, url: partnerCanonical(path), siteName: "Hittica Partners", type: "website" },
});
