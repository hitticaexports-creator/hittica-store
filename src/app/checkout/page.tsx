import type { Metadata } from "next";
import { Suspense } from "react";
import CheckoutFlow from "@/components/checkout/CheckoutFlow";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
};

/** Per-visitor data (session + saved addresses) — dynamic, so it streams inside <Suspense>. */
async function CheckoutLoader() {
  const user = await getCurrentUser();
  const addresses = user
    ? await prisma.address.findMany({
        where: { userId: user.id },
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          label: true,
          name: true,
          line1: true,
          line2: true,
          city: true,
          state: true,
          postalCode: true,
          country: true,
          phone: true,
          isDefault: true,
        },
      })
    : [];
  return (
    <CheckoutFlow user={user ? { name: user.name ?? null, email: user.email ?? "" } : null} addresses={addresses} />
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <CheckoutLoader />
    </Suspense>
  );
}
