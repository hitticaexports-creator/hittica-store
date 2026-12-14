import type { Metadata } from "next";
import AccountNav from "@/components/account/AccountNav";

export const metadata: Metadata = { title: { default: "Your account", template: "%s · Account · Hittica" } };

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1500px] flex-1 px-5 pb-32 pt-32 md:px-10 md:pt-40">
      <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Client portal</p>
      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-[220px_1fr] lg:gap-16">
        <aside className="min-w-0 lg:sticky lg:top-32 lg:self-start">
          <AccountNav />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </main>
  );
}
