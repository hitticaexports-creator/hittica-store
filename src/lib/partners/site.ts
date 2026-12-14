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
 * Legacy `.store` retail URLs, kept for review (see docs/partners-build-state.md). They are NOT redirected:
 * on a partner host they answer 404 until the release decision picks a mapping per path.
 */
export const LEGACY_RETAIL_MAP: ReadonlyArray<{ from: string; to: string }> = [
  { from: "/shop", to: "https://hittica.com/shop" },
  { from: "/shop/:category", to: "https://hittica.com/shop/:category" },
  { from: "/product/:slug", to: "https://hittica.com/product/:slug" },
  { from: "/account", to: "https://hittica.com/account" },
  { from: "/checkout", to: "https://hittica.com/checkout" },
  { from: "/order-confirmation/:orderNumber", to: "https://hittica.com/order-confirmation/:orderNumber" },
  { from: "/b2b", to: "https://hittica.store/trade (partner site, not retail)" },
];

/** Canonical origins. Partner pages and retail pages never share one. */
export const partnersOrigin = () => (process.env.PARTNERS_SITE_URL?.trim() || "https://hittica.store").replace(/\/+$/, "");
export const retailOrigin = () => (process.env.RETAIL_SITE_URL?.trim() || "https://hittica.com").replace(/\/+$/, "");

/** Canonical for a partner page, always on the partner origin and always the clean path. */
export const partnerCanonical = (path: string) => `${partnersOrigin()}${path === "/" ? "" : path}`;

/** Indexing stays off until the release decision (PARTNERS_INDEXABLE=1). */
export const partnersIndexable = () => process.env.PARTNERS_INDEXABLE === "1";

/** Footer strip on retail pages. Off by default: its link must not land on the old .store retail site. */
export const FOUNDERS_URL = "https://hittica.store/founders";
