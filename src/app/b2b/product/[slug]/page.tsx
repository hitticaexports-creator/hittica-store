import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import B2BProductView from "@/components/b2b/B2BProductView";
import { getB2BProductBySlug } from "@/lib/b2b/catalog";

export async function generateMetadata({ params }: PageProps<"/b2b/product/[slug]">): Promise<Metadata> {
  const p = await getB2BProductBySlug((await params).slug);
  return p ? { title: `${p.title} — B2B`, description: p.summary } : { robots: { index: false } };
}

async function Content({ params }: { params: PageProps<"/b2b/product/[slug]">["params"] }) {
  const product = await getB2BProductBySlug((await params).slug);
  if (!product) notFound();
  return <B2BProductView product={product} />;
}

export default function B2BProductPage(props: PageProps<"/b2b/product/[slug]">) {
  return (
    <main id="main" className="flex-1">
      <Suspense fallback={<div className="min-h-[60svh]" />}>
        <Content params={props.params} />
      </Suspense>
    </main>
  );
}
