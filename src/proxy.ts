import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { CATALOGUE_PREPARATION, isCatalogueEndpoint } from "@/lib/catalogue-access";

/**
 * Optimistic auth gate (real checks still happen server-side in pages/APIs):
 * - /account/* requires a session
 * - /admin/* requires an ADMIN session; everyone else goes to /login
 * - /login and /register bounce signed-in users to /account
 *   (except /login?reason=admin, so a customer can switch to an admin account)
 */
export async function proxy(req: NextRequest) {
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
    const home = token.role === "CATALOGUE_STAFF" ? CATALOGUE_PREPARATION : "/account";
    return NextResponse.redirect(new URL(home, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*", "/admin", "/api/admin/:path*", "/login", "/register"],
};
