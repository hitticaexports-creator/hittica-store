import { Suspense, type ReactNode } from "react";
import PortalNav from "@/components/portal/PortalNav";
import { wrap } from "@/components/partners/styles";

/** Gated founder portal shell. Pages below call requirePortal(); nothing here reads the session. */
export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${wrap} pb-20 pt-8 md:pt-12`}>
      <PortalNav />
      <div className="mt-8 grid gap-6">
        <Suspense fallback={<div className="min-h-[50svh]" />}>{children}</Suspense>
      </div>
    </div>
  );
}
