import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import ShopHeader from "@/components/shop/ShopHeader";
import ShopView from "@/components/shop/ShopView";
import ShopWithParams from "@/components/shop/ShopWithParams";
import { getAllProducts } from "@/lib/catalog";
import { CATEGORIES, categoryBySlug } from "@/lib/categories";

export function generateStaticParams() {
  return CATEGORIES.map((c) => ({ category: c.slug }));
}

export async function generateMetadata({ params }: PageProps<"/shop/[category]">): Promise<Metadata> {
  const c = categoryBySlug((await params).category);
  return c ? { title: c.long, description: c.blurb } : {};
}

async function CategoryContent({ params }: { params: PageProps<"/shop/[category]">["params"] }) {
  const { category } = await params;
  const meta = categoryBySlug(category);
  if (!meta) notFound();

  const products = (await getAllProducts()).filter((p) => p.category === meta.key);
  const [first, ...rest] = meta.long.split(" ");

  return (
    <>
      <ShopHeader
        eyebrow={`${products.length} pieces`}
        title={rest.length ? first : meta.long}
        italic={rest.length ? rest.join(" ") : undefined}
        blurb={meta.blurb}
        crumbs={[
          { href: "/", label: "Home" },
          { href: "/shop", label: "Shop" },
          { href: `/shop/${meta.slug}`, label: meta.long },
        ]}
      />
      <Suspense fallback={<ShopView products={products} fixedCategory={meta.key} initial={{ ...defaultFor(meta.key) }} />}>
        <ShopWithParams products={products} fixedCategory={meta.key} />
      </Suspense>
    </>
  );
}

function defaultFor(key: string) {
  return {
    q: "",
    sort: "featured" as const,
    categories: [key],
    colors: [],
    sizes: [],
    min: null,
    max: null,
    inStock: false,
  };
}

export default function CategoryPage(props: PageProps<"/shop/[category]">) {
  return (
    <main id="main" className="flex-1">
      <Suspense fallback={<div className="min-h-[60svh]" />}>
        <CategoryContent params={props.params} />
      </Suspense>
    </main>
  );
}
