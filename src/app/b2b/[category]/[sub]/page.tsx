import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CategoryView from "@/components/b2b/CategoryView";
import { getB2BCounts, getB2BListings } from "@/lib/b2b/catalog";
import { b2bSubcategory, B2B_CATEGORIES } from "@/lib/b2b/taxonomy";

export function generateStaticParams() {
  return B2B_CATEGORIES.flatMap((c) => c.subcategories.map((s) => ({ category: c.slug, sub: s.slug })));
}

export async function generateMetadata({ params }: PageProps<"/b2b/[category]/[sub]">): Promise<Metadata> {
  const { category, sub } = await params;
  const s = b2bSubcategory(category, sub);
  return s ? { title: `${s.label} — B2B` } : {};
}

async function Content({ params }: { params: PageProps<"/b2b/[category]/[sub]">["params"] }) {
  const { category, sub } = await params;
  if (!b2bSubcategory(category, sub)) notFound();
  const [products, counts] = await Promise.all([getB2BListings({ category, subcategory: sub }), getB2BCounts()]);
  return <CategoryView category={category} sub={sub} products={products} counts={counts} />;
}

export default function B2BSubcategoryPage(props: PageProps<"/b2b/[category]/[sub]">) {
  return (
    <main id="main" className="flex-1">
      <Suspense fallback={<div className="min-h-[60svh]" />}>
        <Content params={props.params} />
      </Suspense>
    </main>
  );
}
