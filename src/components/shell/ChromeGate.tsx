"use client";

import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";

/** Routes that render their own distraction-free chrome. */
const BARE_ROUTES = ["/checkout"];

function Gate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (BARE_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`))) return null;
  return <>{children}</>;
}

/** Hides the global header/footer on checkout so nothing competes with paying. */
export default function ChromeGate({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}
