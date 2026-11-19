import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Suspense } from "react";
import BulkUpload from "@/components/admin/products/BulkUpload";
import ProductTable, { type FeatureFilter, type StockFilter } from "@/components/admin/products/ProductTable";
import { btnInk, PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminProducts } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Products" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  const [products, sp] = await Promise.all([getAdminProducts(), searchParams]);
  const stock = one(sp.stock);
  const feature = one(sp.feature);
  return (
    <ProductTable
      products={products}
      initial={{
        q: one(sp.q),
        category: one(sp.category).toUpperCase(),
        stock: (["in", "low", "out"].includes(stock) ? stock : "all") as StockFilter,
        feature: (["featured", "hero", "archived"].includes(feature) ? feature : "all") as FeatureFilter,
      }}
    />
  );
}

export default function AdminProductsPage(props: PageProps<"/admin/products">) {
  return (
    <>
      <PageHeader eyebrow="Catalogue" title="Products" description="Search, filter and toggle what the storefront shows. Open a piece to edit photos, pricing and variant stock.">
        <BulkUpload />
        <Link href="/admin/products/new" className={btnInk}>
          <Plus className="size-3.5" strokeWidth={1.5} /> New product
        </Link>
      </PageHeader>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[560px]" />}>
          <Products searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
