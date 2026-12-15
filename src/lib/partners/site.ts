/*
 * Hittica Partners — surface/host configuration. Client- and edge-safe (no server-only imports).
 *
 * The partner site is the SAME Next app as the retail store, isolated by host:
 *   - the proxy rewrites a partner host's clean URLs (/founders) to the internal /partners/* tree;
 *   - partner hosts never serve retail pages (shop, product, cart, checkout, account);
 *   - retail hosts never serve /partners/* directly (404). Local preview is host-based: http://partners.localhost:<port>.
 *
 * Defaults are deliberately safe: only `partners.localhost` is a partner host until the
 * release decision sets PARTNER_HOSTS (e.g. "hittica.store,www.hittica.store") on the server.
 */

import { CATALOGUE_PREPARATION, CATALOGUE_VIEWS } from "@/lib/catalogue-access";

export const PARTNER_PREFIX = "/partners";

const list = (v: string | undefined, fallback: string) =>
  (v?.trim() ? v : fallback)
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

export const partnerHosts = () => list(process.env.PARTNER_HOSTS, "partners.localhost");

const bare = (host: string) => host.toLowerCase().replace(/:\d+$/, "");

export const isPartnerHost = (host: string | null | undefined) => !!host && partnerHosts().includes(bare(host));

/**
 * The host a request was addressed to. Only the Host header is trusted by default: X-Forwarded-Host is
 * client-controllable unless the proxy in front overwrites it, so it counts only with TRUST_FORWARDED_HOST=1
 * (set that only behind a proxy that always overwrites it).
 */
export const requestHost = (req: { headers: Headers }) =>
  (process.env.TRUST_FORWARDED_HOST === "1" ? req.headers.get("x-forwarded-host") : null) ?? req.headers.get("host") ?? "";

/** Public routes of the partner site, as the visitor sees them on a partner host. */
export const PARTNER_ROUTES = ["/", "/founders", "/apply", "/portal", "/trade", "/about", "/contact", "/privacy", "/status"] as const;

/** Paths a partner host passes through untouched (partner APIs + auth endpoints for the Phase 2 portal). */
/** Staff admin and the retail login are NOT served on a partner host (they use the retail layout); use the retail host. */
export const PARTNER_PASSTHROUGH = ["/api/partners", "/api/auth", "/api/portal"] as const;

export const isPartnerRoute = (pathname: string) =>
  PARTNER_ROUTES.some((r) => (r === "/" ? pathname === "/" : pathname === r || pathname.startsWith(`${r}/`)));

export const isPassthrough = (pathname: string) =>
  PARTNER_PASSTHROUGH.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/**
 * Legacy `.store` retail URLs → their known equivalents. DISABLED by default (PARTNERS_LEGACY_REDIRECTS=1 turns it on at
 * the release decision); until then every one of these answers 404 on a partner host, as before. Only for partner hosts,
 * only for paths the partner site does not serve itself (the partner routes win any collision), and retail hosts never
 * redirect. `/b2b` and everything under it moves to the partner `/trade`.
 */
export const legacyRedirectsEnabled = () => process.env.PARTNERS_LEGACY_REDIRECTS === "1";

/*
 * Two kinds of moved path:
 *  - PUBLIC catalogue (shop, category, product): permanent 301, query string kept (filters are public).
 *  - PRIVATE / session paths (account, checkout, order confirmation): TEMPORARY 307 to the retail entry page, with the query
 *    string and any order number DROPPED (no reference tokens travel in a URL). Customer sessions and order-access cookies
 *    belong to the host that set them and do not travel from hittica.store to hittica.com: a visitor lands on the retail
 *    sign-in/home and has to sign in again, and an old order-confirmation link cannot be honoured (cutover limitation).
 */
const PUBLIC_RETAIL = [/^\/shop(\/[a-z0-9-]+)?$/, /^\/product\/[a-z0-9-]+$/];
const PRIVATE_RETAIL: [RegExp, string][] = [[/^\/account(\/[a-z0-9/-]*)?$/, "/account"], [/^\/checkout$/, "/checkout"], [/^\/order-confirmation\/[A-Za-z0-9-]+$/, "/account"]];

export type LegacyTarget = { url: string; sameHost: boolean; status: 301 | 307 };
export function legacyTarget(pathname: string, search = ""): LegacyTarget | null {
  if (!legacyRedirectsEnabled() || isPartnerRoute(pathname) || isPassthrough(pathname)) return null;
  if (pathname === "/b2b" || pathname.startsWith("/b2b/")) return { url: "/trade", sameHost: true, status: 301 };
  if (pathname === CATALOGUE_PREPARATION) {
    const url = new URL(CATALOGUE_PREPARATION, retailOrigin());
    const view = new URLSearchParams(search).get("view");
    if (view && CATALOGUE_VIEWS.some(([key]) => key === view)) url.searchParams.set("view", view);
    return { url: url.href, sameHost: false, status: 307 };
  }
  if (PUBLIC_RETAIL.some((r) => r.test(pathname))) return { url: `${retailOrigin()}${pathname}${pathname.startsWith("/shop") ? search : ""}`, sameHost: false, status: 301 };
  const hit = PRIVATE_RETAIL.find(([r]) => r.test(pathname));
  return hit ? { url: `${retailOrigin()}${hit[1]}`, sameHost: false, status: 307 } : null;
}

/** Canonical origins. Partner pages and retail pages never share one. */
export const partnersOrigin = () => (process.env.PARTNERS_SITE_URL?.trim() || "https://hittica.store").replace(/\/+$/, "");
export const retailOrigin = () => (process.env.RETAIL_SITE_URL?.trim() || "https://hittica.com").replace(/\/+$/, "");

/** Canonical for a partner page, always on the partner origin and always the clean path. */
export const partnerCanonical = (path: string) => `${partnersOrigin()}${path === "/" ? "" : path}`;

/** Indexing stays off until the release decision (PARTNERS_INDEXABLE=1). */
export const partnersIndexable = () => process.env.PARTNERS_INDEXABLE === "1";

/** Footer strip on retail pages. Off by default: its link must not land on the old .store retail site. */
export const FOUNDERS_URL = "https://hittica.store/founders";
