import { headers } from "next/headers";
import { isPartnerHost, partnerCanonical, partnersIndexable } from "@/lib/partners/site";

/** Public partner pages only (never /portal, /status or APIs). 404 on retail hosts and while PARTNERS_INDEXABLE is off. */
const PATHS = ["/", "/founders", "/apply", "/trade", "/trade/equestrian", "/trade/pet", "/trade/rfq", "/about", "/contact", "/privacy"];

export async function GET() {
  const host = (await headers()).get("host");
  if (!isPartnerHost(host) || !partnersIndexable()) return new Response("Not found", { status: 404 });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PATHS.map((p) => `  <url><loc>${partnerCanonical(p)}</loc></url>`).join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
