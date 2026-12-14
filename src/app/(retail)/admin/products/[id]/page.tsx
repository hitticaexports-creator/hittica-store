import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ProductForm from "@/components/admin/products/ProductForm";
import { Skeleton } from "@/components/admin/ui";
import { getAdminProduct } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Edit product" };

async function Editor({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const product = await getAdminProduct(id);
  if (!product) notFound();
  return (
    <>
      <header className="border-b border-hairline pb-8">
        <p className="font-display text-[10px] uppercase tracking-[0.4em] text-cognac">Catalogue · {product.sku}</p>
        <h1 className="mt-3 font-serif text-[clamp(2.2rem,4vw,3.5rem)] font-light leading-[0.95]">{product.name}</h1>
        {sp.created && <p role="status" className="mt-3 text-sm text-ink">Created — it&rsquo;s live in the store{product.isActive ? "" : " once you switch it on"}.</p>}
      </header>
      <div className="mt-8">
        <ProductForm key={product.id} product={product} />
      </div>
    </>
  );
}

export default function EditProductPage(props: PageProps<"/admin/products/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[720px]" />}>
      <Editor {...props} />
    </Suspense>
  );
}
