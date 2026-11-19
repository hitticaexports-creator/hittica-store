"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { signOut } from "next-auth/react";

const LINKS = [
  { href: "/account", label: "Overview" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/addresses", label: "Addresses" },
  { href: "/account/wishlist", label: "Wishlist" },
  { href: "/account/support", label: "Support" },
];

/** Active state needs the pathname, which streams in after prerender. */
export default function AccountNav() {
  return (
    <Suspense fallback={<NavList pathname="" />}>
      <LiveNav />
    </Suspense>
  );
}

function LiveNav() {
  return <NavList pathname={usePathname()} />;
}

function NavList({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Account" className="-mx-5 overflow-x-auto px-5 lg:mx-0 lg:overflow-visible lg:px-0">
      <ul className="flex gap-6 border-b border-hairline lg:flex-col lg:gap-0 lg:border-b-0">
        {LINKS.map((l) => {
          const active = l.href === "/account" ? pathname === l.href : pathname.startsWith(l.href);
          return (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={`relative block whitespace-nowrap py-3 font-display text-[11px] uppercase tracking-[0.3em] transition-colors lg:py-3.5 lg:pl-5 ${
                  active ? "text-ink" : "text-taupe hover:text-ink"
                }`}
              >
                <span
                  className={`absolute bottom-0 left-0 h-px w-full bg-brass transition-transform lg:top-1/2 lg:h-4 lg:w-px lg:-translate-y-1/2 ${
                    active ? "scale-100" : "scale-0"
                  }`}
                />
                {l.label}
              </Link>
            </li>
          );
        })}
        <li className="hidden lg:block">
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="mt-6 py-3.5 pl-5 font-display text-[11px] uppercase tracking-[0.3em] text-taupe/70 hover:text-cognac"
          >
            Sign out
          </button>
        </li>
      </ul>
    </nav>
  );
}
