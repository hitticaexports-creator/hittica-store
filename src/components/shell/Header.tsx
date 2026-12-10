"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { signOut, useSession } from "next-auth/react";
import { Check, ChevronDown, Heart, Menu, Search, ShoppingBag, User } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import AnnouncementBar from "@/components/shell/AnnouncementBar";
import Magnetic from "@/components/ui/Magnetic";
import Overlay from "@/components/ui/Overlay";
import { CATEGORIES } from "@/lib/categories";
import { cartCount, useCart } from "@/lib/client/cart";
import { currency, useCurrencyCode } from "@/lib/client/currency";
import { CURRENCIES, CURRENCY_CODES } from "@/lib/currency";
import { ui } from "@/lib/client/ui";
import { useWishlist } from "@/lib/client/wishlist";

const iconBtn =
  "relative grid size-10 place-items-center rounded-full text-ink/80 transition-colors hover:text-cognac focus-visible:text-cognac";

function Count({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-cognac px-1 font-display text-[9px] leading-none text-canvas">
      {n > 9 ? "9+" : n}
    </span>
  );
}

export default function Header() {
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { scrollY } = useScroll();
  const bagCount = useCart((s) => cartCount(s.lines));
  const wishCount = useWishlist((s) => s.slugs.length);

  useMotionValueEvent(scrollY, "change", (y) => {
    const prev = scrollY.getPrevious() ?? 0;
    setScrolled(y > 24);
    setHidden(y > 240 && y > prev && !menuOpen);
  });

  return (
    <>
      <motion.header
        initial={false}
        animate={{ y: hidden ? "-100%" : "0%" }}
        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className={`fixed inset-x-0 top-0 z-50 transition-[background-color,border-color,backdrop-filter] duration-500 ${
          scrolled
            ? `border-b border-hairline bg-canvas/70 backdrop-blur-xl backdrop-saturate-150 ${
                hidden ? "" : "shadow-[0_10px_30px_-24px_rgb(26_24_23/0.35)]"
              }`
            : "border-b border-transparent bg-transparent"
        }`}
      >
        <AnnouncementBar collapsed={scrolled} />
        <div className="mx-auto grid h-16 max-w-[1500px] grid-cols-[1fr_auto_1fr] items-center px-5 md:h-20 md:px-10">
          {/* Left: categories */}
          <nav aria-label="Categories" className="flex items-center">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className={`${iconBtn} -ml-2 lg:hidden`}
            >
              <Menu className="size-5" strokeWidth={1.25} />
            </button>
            <Suspense fallback={<CategoryLinks pathname="" />}>
              <LiveCategoryLinks />
            </Suspense>
          </nav>

          {/* Center: logo */}
          <Link href="/" aria-label="Hittica — home" className="justify-self-center">
            <span className="font-serif text-3xl font-light italic tracking-tight text-ink md:text-[2.1rem]">
              Hittica
            </span>
          </Link>

          {/* Right: utilities */}
          <div className="flex items-center justify-end gap-0.5 md:gap-1.5">
            <CurrencySwitcher />
            <Magnetic>
              <button type="button" onClick={ui.openSearch} aria-label="Search" className={iconBtn}>
                <Search className="size-[18px]" strokeWidth={1.25} />
              </button>
            </Magnetic>
            <AccountMenu />
            <Magnetic className="hidden sm:inline-flex">
              <Link href="/account/wishlist" aria-label={`Wishlist, ${wishCount} items`} className={iconBtn}>
                <Heart className="size-[18px]" strokeWidth={1.25} />
                <Count n={wishCount} />
              </Link>
            </Magnetic>
            <Magnetic>
              <button
                type="button"
                onClick={ui.openCart}
                aria-label={`Shopping bag, ${bagCount} items`}
                className={iconBtn}
              >
                <ShoppingBag className="size-[18px]" strokeWidth={1.25} />
                <Count n={bagCount} />
              </button>
            </Magnetic>
          </div>
        </div>
      </motion.header>

      {/* Mobile menu */}
      <Overlay open={menuOpen} onClose={() => setMenuOpen(false)} label="Menu" variant="full">
        <div className="flex min-h-full flex-col px-6 pb-10 pt-24">
          <p className="font-display text-[10px] uppercase tracking-[0.4em] text-cognac">The collection</p>
          <ul className="mt-6 space-y-1">
            <li>
              <Link href="/shop" onClick={() => setMenuOpen(false)} className="block py-1.5 font-serif text-5xl italic text-ink">
                Shop all
              </Link>
            </li>
            {CATEGORIES.map((c, i) => (
              <motion.li
                key={c.key}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  href={`/shop/${c.slug}`}
                  onClick={() => setMenuOpen(false)}
                  className="block py-1.5 font-serif text-5xl text-ink/80 transition-colors hover:text-cognac"
                >
                  {c.long}
                </Link>
              </motion.li>
            ))}
            <motion.li
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + CATEGORIES.length * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="mt-4 border-t border-hairline pt-4"
            >
              <Link
                href="/b2b"
                onClick={() => setMenuOpen(false)}
                className="block py-1.5 font-serif text-5xl italic text-cognac"
              >
                B2B
                <span className="ml-3 align-middle font-display text-[10px] not-italic uppercase tracking-[0.3em] text-taupe">Wholesale</span>
              </Link>
            </motion.li>
          </ul>
          <MobileCurrency />
          <div className="mt-auto flex gap-6 pt-12 font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
            <Link href="/account" onClick={() => setMenuOpen(false)}>Account</Link>
            <Link href="/account/wishlist" onClick={() => setMenuOpen(false)}>Wishlist ({wishCount})</Link>
          </div>
        </div>
      </Overlay>
    </>
  );
}

function LiveCategoryLinks() {
  return <CategoryLinks pathname={usePathname()} />;
}

function CategoryLinks({ pathname }: { pathname: string }) {
  return (
    <ul className="hidden items-center gap-3 xl:gap-7 lg:flex">
      {CATEGORIES.map((c) => {
        const active = pathname === `/shop/${c.slug}`;
        return (
          <li key={c.key}>
            <Link
              href={`/shop/${c.slug}`}
              className={`group relative font-display text-[10px] uppercase tracking-[0.2em] xl:tracking-[0.3em] transition-colors hover:text-ink ${
                active ? "text-ink" : "text-taupe"
              }`}
            >
              {c.label}
              <span
                className={`absolute -bottom-1.5 left-0 h-px w-full origin-left bg-brass transition-transform duration-500 ${
                  active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                }`}
              />
            </Link>
          </li>
        );
      })}
      <li className="border-l border-hairline pl-3 xl:pl-7">
        <Link
          href="/b2b"
          className={`group relative font-display text-[10px] uppercase tracking-[0.2em] xl:tracking-[0.3em] transition-colors hover:text-cognac ${
            pathname === "/b2b" || pathname.startsWith("/b2b/") ? "text-cognac" : "text-ink"
          }`}
        >
          B2B
          <span
            className={`absolute -bottom-1.5 left-0 h-px w-full origin-left bg-brass transition-transform duration-500 ${
              pathname === "/b2b" || pathname.startsWith("/b2b/") ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
            }`}
          />
        </Link>
      </li>
    </ul>
  );
}

function AccountMenu() {
  const { data, status } = useSession();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (status !== "authenticated") {
    return (
      <Magnetic>
        <Link href="/login" aria-label="Sign in" className={iconBtn}>
          <User className="size-[18px]" strokeWidth={1.25} />
        </Link>
      </Magnetic>
    );
  }

  const user = data.user;
  const links = [
    { href: "/account", label: "Overview" },
    { href: "/account/orders", label: "Orders" },
    { href: "/account/addresses", label: "Addresses" },
    { href: "/account/wishlist", label: "Wishlist" },
    { href: "/account/support", label: "Support" },
  ];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className={iconBtn}
      >
        <span className="grid size-7 place-items-center rounded-full border border-cognac/60 font-serif text-sm italic text-cognac">
          {(user.name ?? user.email ?? "H").charAt(0).toUpperCase()}
        </span>
      </button>
      {open && (
        <motion.div
          role="menu"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute right-0 top-12 w-60 border border-hairline bg-cream p-2 shadow-studio"
        >
          <div className="border-b border-hairline px-3 pb-3 pt-2">
            <p className="font-serif text-lg leading-tight">{user.name ?? "Welcome"}</p>
            <p className="truncate text-[11px] text-taupe">{user.email}</p>
          </div>
          <ul className="py-1">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  role="menuitem"
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="block px-3 py-2 text-sm text-ink/80 transition-colors hover:bg-stone/70 hover:text-cognac"
                >
                  {l.label}
                </Link>
              </li>
            ))}
            {user.role === "ADMIN" && (
              <li>
                <Link role="menuitem" href="/admin" onClick={() => setOpen(false)} className="block px-3 py-2 text-sm text-cognac hover:bg-stone/70">
                  Admin console
                </Link>
              </li>
            )}
          </ul>
          <button
            role="menuitem"
            type="button"
            onClick={() => signOut({ callbackUrl: "/" })}
            className="w-full border-t border-hairline px-3 py-2.5 text-left font-display text-[10px] uppercase tracking-[0.3em] text-taupe hover:text-cognac"
          >
            Sign out
          </button>
        </motion.div>
      )}
    </div>
  );
}

/** Currency picker — manual choice is persisted (localStorage + cookie) and beats auto-detection. */
function CurrencySwitcher() {
  const code = useCurrencyCode();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative mr-1 hidden md:block">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Currency: ${CURRENCIES[code].name}. Change currency`}
        className="inline-flex h-10 items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.25em] text-taupe transition-colors hover:text-cognac"
      >
        <span className="font-serif text-sm normal-case tracking-normal text-ink">{CURRENCIES[code].symbol}</span>
        {code}
        <ChevronDown className={`size-3 transition-transform duration-300 ${open ? "rotate-180" : ""}`} strokeWidth={1.25} />
      </button>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          className="absolute right-0 top-12 w-64 border border-hairline bg-cream p-2 shadow-studio"
        >
          <p className="border-b border-hairline px-3 pb-3 pt-2 font-display text-[9px] uppercase tracking-[0.35em] text-taupe">
            Shop in
          </p>
          <ul role="listbox" aria-label="Currency" className="py-1">
            {CURRENCY_CODES.map((c) => {
              const active = c === code;
              return (
                <li key={c} role="option" aria-selected={active}>
                  <button
                    type="button"
                    onClick={() => {
                      currency.choose(c);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-stone/70 ${
                      active ? "text-cognac" : "text-ink/80 hover:text-cognac"
                    }`}
                  >
                    <span className="w-7 font-serif text-base">{CURRENCIES[c].symbol}</span>
                    <span className="flex-1">{CURRENCIES[c].name}</span>
                    <span className="font-display text-[9px] tracking-[0.25em] text-taupe">{c}</span>
                    {active && <Check className="size-3.5" strokeWidth={1.5} />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="border-t border-hairline px-3 pb-1 pt-3 text-[11px] leading-relaxed text-taupe">
            Converted from USD at our house rate. You&rsquo;ll be charged in the currency shown.
          </p>
        </motion.div>
      )}
    </div>
  );
}

/** Compact currency chips for the full-screen mobile menu. */
function MobileCurrency() {
  const code = useCurrencyCode();
  return (
    <div className="pt-10">
      <p className="font-display text-[10px] uppercase tracking-[0.4em] text-taupe">Currency</p>
      <div role="radiogroup" aria-label="Currency" className="mt-4 flex flex-wrap gap-2">
        {CURRENCY_CODES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === code}
            onClick={() => currency.choose(c)}
            className={`border px-3 py-2 font-display text-[10px] uppercase tracking-[0.25em] transition-colors ${
              c === code ? "border-ink bg-ink text-canvas" : "border-hairline text-taupe hover:border-cognac hover:text-cognac"
            }`}
          >
            {CURRENCIES[c].symbol} {c}
          </button>
        ))}
      </div>
    </div>
  );
}
