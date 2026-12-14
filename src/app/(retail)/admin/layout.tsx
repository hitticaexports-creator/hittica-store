import type { Metadata } from "next";
import { Suspense } from "react";
import AdminShell from "@/components/admin/AdminShell";
import { getAdminBadges } from "@/lib/admin/queries";
import { needActionCount } from "@/lib/admin/founder-badge";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = {
  title: { default: "Atelier office", template: "%s · Admin · Hittica" },
  robots: { index: false, follow: false },
};

function Count({ n }: { n: number }) {
  if (!n) return null;
  return (
    <span className="grid h-[18px] min-w-[18px] place-items-center rounded-full bg-cognac px-1.5 font-sans text-[10px] tracking-normal text-canvas tabular-nums">
      {n > 99 ? "99+" : n}
    </span>
  );
}

async function Badge({ k }: { k: "orders" | "support" | "enquiries" }) {
  const counts = await getAdminBadges();
  return <Count n={counts[k]} />;
}

async function FounderBadge() {
  return <Count n={await needActionCount()} />;
}

async function Account() {
  const user = await requireAdmin();
  return <>{user.email}</>;
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <AdminShell
      badges={{
        orders: (
          <Suspense fallback={null}>
            <Badge k="orders" />
          </Suspense>
        ),
        support: (
          <Suspense fallback={null}>
            <Badge k="support" />
          </Suspense>
        ),
        ventures: (
          <Suspense fallback={null}>
            <FounderBadge />
          </Suspense>
        ),
        enquiries: (
          <Suspense fallback={null}>
            <Badge k="enquiries" />
          </Suspense>
        ),
      }}
      account={
        <Suspense fallback={null}>
          <Account />
        </Suspense>
      }
    >
      {children}
    </AdminShell>
  );
}
