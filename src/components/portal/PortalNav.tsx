"use client";

import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { Suspense } from "react";

const ITEMS = [
  ["/portal", "Overview"], ["/portal/approvals", "Approvals"], ["/portal/documents", "Documents"], ["/portal/messages", "Messages"],
  ["/portal/supply", "Supply"], ["/portal/stock", "Stock"], ["/portal/orders", "Orders"], ["/portal/billing", "Billing"], ["/portal/settlements", "Settlements"], ["/portal/social", "Social"], ["/portal/analytics", "Analytics"],
] as const;

function Item({ href, label }: { href: string; label: string }) {
  const path = usePathname() ?? "";
  const on = href === "/portal" ? path === href : path.startsWith(href);
  return <Link href={href} aria-current={on ? "page" : undefined} className={`whitespace-nowrap px-3 py-3 font-display text-[10px] uppercase tracking-[0.22em] transition-colors hover:text-cognac ${on ? "border-b border-brass text-ink" : "text-taupe"}`}>{label}</Link>;
}

const ONBOARDING = new Set(["/portal", "/portal/billing", "/portal/messages", "/portal/documents"]);

export default function PortalNav({ limited = false }: { limited?: boolean }) {
  const router = useRouter();
  return (
    <nav aria-label="Portal" className="-mx-5 flex items-center overflow-x-auto border-b border-hairline px-5 md:mx-0 md:px-0" data-lenis-prevent>
      {ITEMS.filter(([h]) => !limited || ONBOARDING.has(h)).map(([h, l]) => <Suspense key={h} fallback={<Link href={h} className="px-3 py-3 font-display text-[10px] uppercase tracking-[0.22em] text-taupe">{l}</Link>}><Item href={h} label={l} /></Suspense>)}
      <button type="button" onClick={async () => { await signOut({ redirect: false }); router.push("/portal/login"); router.refresh(); }} className="ml-auto whitespace-nowrap px-3 py-3 font-display text-[10px] uppercase tracking-[0.22em] text-taupe hover:text-cognac">Sign out</button>
    </nav>
  );
}
