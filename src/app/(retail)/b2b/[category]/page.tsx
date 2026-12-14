import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CategoryView from "@/components/b2b/CategoryView";
import { getB2BCounts, getB2BListings } from "@/lib/b2b/catalog";
import { B2B_CATEGORIES, b2bCategory } from "@/lib/b2b/taxonomy";

export function generateStaticParams() {
  return B2B_CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/b2b/[category]">): Promise<Metadata> {
  const c = b2bCategory((await params).category);
  return c ? { title: `${c.label} — B2B`, description: c.blurb } : {};
}

async function Content({ params }: { params: PageProps<"/b2b/[category]">["params"] }) {
  const { category } = await params;
  if (!b2bCategory(category)) notFound();
  const [products, counts] = await Promise.all([getB2BListings({ category }), getB2BCounts()]);
  return <CategoryView category={category} products={products} counts={counts} />;
}

export default function B2BCategoryPage(props: PageProps<"/b2b/[category]">) {
  return (
    <main id="main" className="flex-1">
      <Suspense fallback={<div className="min-h-[60svh]" />}>
        <Content params={props.params} />
      </Suspense>
    </main>
  );
}
