"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Building2,
  ArrowUpLeft,
  Briefcase,
  Handshake,
  Inbox,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Package,
  PackagePlus,
  ReceiptText,
  Settings2,
  TicketPercent,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Suspense, useState, type ReactNode } from "react";
import Overlay from "@/components/ui/Overlay";

type Key = "dashboard" | "products" | "preparation" | "b2b" | "enquiries" | "partners" | "ventures" | "orders" | "support" | "coupons" | "settings" | "catalogue-staff";

const NAV: { key: Key; href: string; label: string; icon: LucideIcon }[] = [
  { key: "dashboard", href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { key: "products", href: "/admin/products", label: "Products", icon: Package },
  { key: "preparation", href: "/admin/catalogue-preparation", label: "Listing Preparation", icon: PackagePlus },
  { key: "b2b", href: "/admin/b2b", label: "B2B Catalogue", icon: Briefcase },
  { key: "enquiries", href: "/admin/b2b/enquiries", label: "B2B Enquiries", icon: Inbox },
  { key: "partners", href: "/admin/partners", label: "Partners", icon: Handshake },
  { key: "ventures", href: "/admin/ventures", label: "Founders", icon: Building2 },
  { key: "orders", href: "/admin/orders", label: "Orders", icon: ReceiptText },
  { key: "support", href: "/admin/support", label: "Support", icon: LifeBuoy },
  { key: "coupons", href: "/admin/coupons", label: "Coupons", icon: TicketPercent },
  { key: "settings", href: "/admin/settings", label: "Settings", icon: Settings2 },
  { key: "catalogue-staff", href: "/admin/catalogue-staff", label: "Catalogue Staff", icon: UsersRound },
];

export type BadgeSlots = Partial<Record<Key, ReactNode>>;

function isActive(href: string, pathname: string) {
  // "B2B Catalogue" must not light up on the enquiries queue nested under /admin/b2b.
  if (href === "/admin/b2b" && pathname.startsWith("/admin/b2b/enquiries")) return false;
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavList({ pathname, badges, onNavigate }: { pathname: string; badges: BadgeSlots; onNavigate?: () => void }) {
  return (
    <ul className="space-y-0.5">
      {NAV.map(({ key, href, label, icon: Icon }) => {
        const active = isActive(href, pathname);
        return (
          <li key={key}>
            <Link
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`group relative flex items-center gap-3.5 px-6 py-3 font-display text-[11px] uppercase tracking-[0.26em] transition-colors ${
                active ? "bg-stone/70 text-ink" : "text-taupe hover:bg-stone/35 hover:text-ink"
              }`}
            >
              <span
                aria-hidden
                className={`absolute inset-y-2 left-0 w-px bg-brass transition-transform duration-300 ${active ? "scale-y-100" : "scale-y-0"}`}
              />
              <Icon className={`size-4 ${active ? "text-cognac" : ""}`} strokeWidth={1.25} />
              <span className="flex-1">{label}</span>
              {badges[key]}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function LiveNav(props: { badges: BadgeSlots; onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} {...props} />;
}

function Nav(props: { badges: BadgeSlots; onNavigate?: () => void }) {
  return (
    <Suspense fallback={<NavList pathname="" {...props} />}>
      <LiveNav {...props} />
    </Suspense>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="block">
      <span className="font-serif text-[2rem] font-light italic leading-none tracking-tight text-ink">Hittica</span>
      <span className="mt-1.5 block font-display text-[9px] uppercase tracking-[0.42em] text-cognac">Atelier office</span>
    </Link>
  );
}

function Footer({ account }: { account: ReactNode }) {
  return (
    <div className="space-y-1 border-t border-hairline px-6 py-6">
      <Link href="/" className="flex items-center gap-3 py-2 font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac">
        <ArrowUpLeft className="size-4" strokeWidth={1.25} /> Back to store
      </Link>
      <button
        type="button"
        onClick={() => signOut({ callbackUrl: "/" })}
        className="flex w-full items-center gap-3 py-2 font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac"
      >
        <LogOut className="size-4" strokeWidth={1.25} /> Sign out
      </button>
      <div className="truncate pt-3 text-xs text-taupe/80">{account}</div>
    </div>
  );
}

/** Admin chrome: fixed cream sidebar on desktop, top bar + drawer on mobile. */
export default function AdminShell({
  badges,
  account,
  children,
}: {
  badges: BadgeSlots;
  /** Signed-in admin label (streamed). */
  account: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="min-h-svh bg-canvas lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-hairline bg-cream print:hidden lg:flex">
        <div className="px-6 pb-10 pt-9">
          <Brand />
        </div>
        <nav aria-label="Admin" className="flex-1 overflow-y-auto">
          <Nav badges={badges} />
        </nav>
        <Footer account={account} />
      </aside>

      <div className="sticky top-0 z-40 flex h-16 items-center justify-between border-b border-hairline bg-canvas/85 px-4 backdrop-blur-xl print:hidden lg:hidden">
        <Link href="/admin" className="flex items-baseline gap-3">
          <span className="font-serif text-2xl font-light italic">Hittica</span>
          <span className="font-display text-[9px] uppercase tracking-[0.35em] text-cognac">Office</span>
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open admin menu"
          className="grid size-10 place-items-center rounded-full text-ink/80 hover:text-cognac"
        >
          <Menu className="size-5" strokeWidth={1.25} />
        </button>
      </div>

      <Overlay open={open} onClose={() => setOpen(false)} label="Admin menu" variant="right" panelClassName="!max-w-[300px]">
        <div className="flex h-full flex-col">
          <div className="px-6 pb-8 pt-8">
            <Brand />
          </div>
          <nav aria-label="Admin" className="flex-1 overflow-y-auto">
            <Nav badges={badges} onNavigate={() => setOpen(false)} />
          </nav>
          <Footer account={account} />
        </div>
      </Overlay>

      <main id="main" className="mx-auto w-full max-w-[1400px] px-4 pb-24 pt-8 sm:px-6 md:px-10 md:pt-12 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}
