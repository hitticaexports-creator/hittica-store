import { NextResponse, type NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";

/**
 * Optimistic auth gate (real checks still happen server-side in pages/APIs):
 * - /account/* requires a session
 * - /login and /register bounce signed-in users to /account
 */
export async function proxy(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });
  const { pathname, search } = req.nextUrl;

  // The wishlist lives on-device, so it stays open to guests.
  const guarded = pathname.startsWith("/account") && !pathname.startsWith("/account/wishlist");
  if (guarded && !token) {
    const url = new URL("/login", req.url);
    url.searchParams.set("callbackUrl", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  if ((pathname === "/login" || pathname === "/register") && token) {
    return NextResponse.redirect(new URL("/account", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/account/:path*", "/login", "/register"],
};
