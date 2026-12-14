import { headers } from "next/headers";
import { isPartnerHost, partnersIndexable, partnersOrigin } from "@/lib/partners/site";

/** Host-aware: only partner hosts get a robots.txt here. Retail keeps its current behaviour (404). Disallow-all until PARTNERS_INDEXABLE=1. */
export async function GET() {
  const host = (await headers()).get("host");
  if (!isPartnerHost(host)) return new Response("Not found", { status: 404 });
  const body = partnersIndexable()
    ? `User-agent: *\nAllow: /\nDisallow: /portal\nDisallow: /status\nDisallow: /api\n\nSitemap: ${partnersOrigin()}/sitemap.xml\n`
    : "User-agent: *\nDisallow: /\n";
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
