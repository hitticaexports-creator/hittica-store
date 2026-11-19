import type { Metadata } from "next";
import { Suspense } from "react";
import CouponManager from "@/components/admin/coupons/CouponManager";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminCoupons } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Coupons" };

async function Coupons() {
  const coupons = await getAdminCoupons();
  return <CouponManager coupons={coupons} />;
}

export default function AdminCouponsPage() {
  return (
    <>
      <PageHeader eyebrow="Marketing" title="Promo" italic="codes" description="Percentage or fixed USD discounts with optional minimums, limits and dates. Codes are checked live at checkout." />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[420px]" />}>
          <Coupons />
        </Suspense>
      </div>
    </>
  );
}
