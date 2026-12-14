"use client";

import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

/** Routes that render their own distraction-free chrome. */
const BARE_ROUTES = ["/checkout", "/admin", "/finance"];

function Gate({ routes, children }: { routes: string[]; children: ReactNode }) {
  const pathname = usePathname();
  if (routes.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;
  return <>{children}</>;
}

/**
 * Hides storefront chrome (header, footer…) on checkout and the admin portal.
 * Pass `routes` to hide something on a different set of paths.
 */
export default function ChromeGate({ children, routes = BARE_ROUTES }: { children: ReactNode; routes?: string[] }) {
  return (
    <Suspense fallback={children}>
      <Gate routes={routes}>{children}</Gate>
    </Suspense>
  );
}
