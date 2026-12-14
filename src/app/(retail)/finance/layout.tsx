import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import SignOutButton from "@/components/portal/SignOutButton";

export const metadata: Metadata = { title: { default: "Finance", template: "%s · Finance · Hittica" }, robots: { index: false, follow: false } };

/** Least-privilege console: invoices, payments, ledger and settlements only. No catalogue, orders, coupons or settings. */
export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 py-8 md:px-8">
      <header className="flex items-center justify-between border-b border-hairline pb-4">
        <Link href="/finance" className="font-serif text-2xl">Hittica <span className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Finance</span></Link>
        <SignOutButton to="/login" />
      </header>
      <main className="mt-8 grid gap-6">{children}</main>
    </div>
  );
}
