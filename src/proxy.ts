import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { CATALOGUE_PREPARATION, isCatalogueEndpoint } from "@/lib/catalogue-access";
import {
  PARTNER_PREFIX,
  isPartnerHost,
  partnerHosts,
  isPartnerRoute,
  isPassthrough,
  legacyTarget,
  requestHost,
} from "@/lib/partners/site";

const AUTH_GATED = /^\/(account|admin|finance|api\/admin|login|register)(\/|$)/;
const MISSING = `${PARTNER_PREFIX}/unavailable`;

/**
 * Host isolation for Hittica Partners. A partner host serves only the partner tree (rewritten to
 * /partners/*, URL unchanged) plus staff admin/auth/partner APIs; retail paths answer 404 (no redirect).
 * Retail hosts never serve /partners/* directly either (404).
 */
function surface(req: NextRequest): NextResponse | null {
  const { pathname } = req.nextUrl;
  const host = requestHost(req);
  const direct = pathname === PARTNER_PREFIX || pathname.startsWith(`${PARTNER_PREFIX}/`);

  if (isPartnerHost(host)) {
    if (direct) return rewrite(req, MISSING); // the internal prefix is not a public URL
    if (isPassthrough(pathname)) return null;
    if (isPartnerRoute(pathname)) return rewrite(req, pathname === "/" ? PARTNER_PREFIX : `${PARTNER_PREFIX}${pathname}`);
    const catalogueWrite = pathname === CATALOGUE_PREPARATION && req.method !== "GET" && req.method !== "HEAD";
    const legacy = catalogueWrite ? null : legacyTarget(pathname, req.nextUrl.search);
    if (legacy) return NextResponse.redirect(legacy.sameHost ? new URL(legacy.url, req.url) : legacy.url, legacy.status);
    return rewrite(req, MISSING);
  }
  if (direct) return rewrite(req, MISSING); // internal tree; not reachable from retail hosts
  return null;
}

function rewrite(req: NextRequest, to: string) {
  const url = req.nextUrl.clone();
  url.pathname = to;
  return NextResponse.rewrite(url);
}

/**
 * Optimistic auth gate (real checks still happen server-side in pages/APIs):
 * - /account/* requires a session
 * - /admin/* requires an ADMIN session; everyone else goes to /login
 * - /login and /register bounce signed-in users to /account
 *   (except /login?reason=admin, so a customer can switch to an admin account)
 */
export async function proxy(req: NextRequest) {
  // Optimistic portal gate on partner hosts (pages and actions re-check membership server-side).
  const p = req.nextUrl.pathname;
  if (isPartnerHost(requestHost(req)) && /^\/portal(\/|$)/.test(p) && !/^\/portal\/(login|accept)(\/|$)/.test(p)) {
    if (!(await getToken({ req, secret: process.env.NEXTAUTH_SECRET }))) return NextResponse.redirect(new URL("/portal/login", req.url));
  }
  const isolated = surface(req);
  if (isolated) return isolated;
  if (!AUTH_GATED.test(req.nextUrl.pathname)) return NextResponse.next();

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const { pathname, search, searchParams } = req.nextUrl;

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    // The catalogue workspace checks the current database role, including grants made after sign-in.
    if (pathname === CATALOGUE_PREPARATION && token) return NextResponse.next();
    if (pathname === "/admin" && token?.role === "CATALOGUE_STAFF") {
      return NextResponse.redirect(new URL(CATALOGUE_PREPARATION, req.url));
    }
    if (token?.role !== "ADMIN") {
      const url = new URL("/login", req.url);
      url.searchParams.set("callbackUrl", `${pathname}${search}`);
      if (pathname !== CATALOGUE_PREPARATION) url.searchParams.set("reason", "admin");
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (pathname === "/finance" || pathname.startsWith("/finance/")) {
    if (token?.role !== "ADMIN" && token?.role !== "FINANCE") {
      const url = new URL("/login", req.url);
      url.searchParams.set("callbackUrl", `${pathname}${search}`);
      url.searchParams.set("reason", "admin");
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/admin/") && token?.role !== "ADMIN" && !(token && isCatalogueEndpoint(pathname))) {
    return NextResponse.json({ error: "Administrator access required." }, { status: token ? 403 : 401 });
  }

  // The wishlist lives on-device, so it stays open to guests.
  const guarded = pathname.startsWith("/account") && !pathname.startsWith("/account/wishlist");
  if (guarded && !token) {
    const url = new URL("/login", req.url);
    url.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const switchingToAdmin = pathname === "/login" && searchParams.get("reason") === "admin";
  if ((pathname === "/login" || pathname === "/register") && token && !switchingToAdmin) {
    // Founders belong on the partner host: keep them on the host that serves the portal, never on retail /account.
    if (token.role === "FOUNDER") {
      const host = partnerHosts()[0];
      const port = host.endsWith("localhost") && req.nextUrl.port ? `:${req.nextUrl.port}` : "";
      return NextResponse.redirect(`${req.nextUrl.protocol}//${host}${port}/portal`);
    }
    const home = token.role === "CATALOGUE_STAFF" ? CATALOGUE_PREPARATION : token.role === "FINANCE" ? "/finance" : "/account";
    return NextResponse.redirect(new URL(home, req.url));
  }

  return NextResponse.next();
}

export const config = {
  // Everything except Next internals and static files (host isolation needs every page request).
  matcher: ["/((?!_next/|favicon\\.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
