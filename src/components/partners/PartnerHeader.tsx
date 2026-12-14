"use client";

import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import PLink from "@/components/partners/PLink";
import { btnInk } from "@/components/partners/styles";

const NAV = [
  { href: "/founders", label: "Founders Studio" },
  { href: "/trade", label: "B2B Trade" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/** Desktop nav link with an active state. usePathname is runtime data, so it streams inside Suspense. */
function NavLink({ href, label }: { href: string; label: string }) {
  const path = usePathname() ?? "/";
  const current = path === href || path.startsWith(`${href}/`);
  return (
    <PLink
      href={href}
      aria-current={current ? "page" : undefined}
      className={`group relative py-2 font-display text-[10px] uppercase tracking-[0.26em] transition-colors hover:text-cognac ${current ? "text-cognac" : "text-ink"}`}
    >
      {label}
      <span aria-hidden className={`absolute inset-x-0 -bottom-0.5 h-px origin-left bg-brass transition-transform duration-500 ${current ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"}`} />
    </PLink>
  );
}

export default function PartnerHeader() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-hairline bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center justify-between px-5 md:h-20 md:px-10">
        <PLink href="/" className="flex items-baseline gap-3" aria-label="Hittica Partners — home">
          <span className="font-serif text-3xl font-light italic leading-none tracking-tight">Hittica</span>
          <span className="font-display text-[9px] uppercase tracking-[0.34em] text-cognac">Partners</span>
        </PLink>

        <nav aria-label="Primary" className="hidden items-center gap-9 md:flex">
          {NAV.map((n) => (
            <Suspense
              key={n.href}
              fallback={<PLink href={n.href} className="py-2 font-display text-[10px] uppercase tracking-[0.26em]">{n.label}</PLink>}
            >
              <NavLink href={n.href} label={n.label} />
            </Suspense>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <PLink href="/portal" className="hidden font-display text-[10px] uppercase tracking-[0.26em] text-taupe transition-colors hover:text-cognac lg:inline">
            Founder login
          </PLink>
          <PLink href="/apply" className={`${btnInk} hidden !px-5 !py-3 sm:inline-flex`}>
            Apply
          </PLink>
          <button
            type="button"
            className="-mr-2 p-2 md:hidden"
            aria-expanded={open}
            aria-controls="partner-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div id="partner-menu" className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto bg-canvas px-5 pb-10 pt-8 md:hidden">
          <ul className="divide-y divide-hairline border-y border-hairline">
            {[{ href: "/", label: "Home" }, ...NAV, { href: "/portal", label: "Founder login" }].map((n) => (
              <li key={n.href}>
                <PLink href={n.href} onClick={() => setOpen(false)} className="flex items-center justify-between py-5 font-serif text-3xl font-light">
                  {n.label}
                </PLink>
              </li>
            ))}
          </ul>
          <div className="mt-8 grid gap-3">
            <PLink href="/apply" onClick={() => setOpen(false)} className={btnInk}>Apply as a founder</PLink>
            <PLink href="/trade/rfq" onClick={() => setOpen(false)} className="inline-flex items-center justify-center border border-ink/25 px-6 py-4 font-display text-[10px] uppercase tracking-[0.28em]">Request a trade quote</PLink>
          </div>
        </div>
      )}
    </header>
  );
}
