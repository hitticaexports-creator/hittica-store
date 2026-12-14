import type { Metadata } from "next";
import { Suspense } from "react";
import ProductForm from "@/components/admin/products/ProductForm";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: "New product" };

async function Gate() {
  await requireAdmin();
  return <ProductForm />;
}

export default function NewProductPage() {
  return (
    <>
      <PageHeader eyebrow="Catalogue" title="New" italic="piece" />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[720px]" />}>
          <Gate />
        </Suspense>
      </div>
    </>
  );
}
