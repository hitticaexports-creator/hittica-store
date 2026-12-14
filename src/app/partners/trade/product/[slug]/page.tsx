import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import AddToRfq from "@/components/partners/AddToRfq";
import PLink from "@/components/partners/PLink";
import { eyebrow, wrap } from "@/components/partners/styles";
import ProductImage from "@/components/ui/ProductImage";
import { getB2BProductBySlug } from "@/lib/b2b/catalog";
import { b2bCategory, b2bSubcategory } from "@/lib/b2b/taxonomy";
import { partnerCanonical } from "@/lib/partners/site";

export async function generateMetadata({ params }: PageProps<"/partners/trade/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getB2BProductBySlug(slug);
  if (!p) return { title: "Product not found", robots: { index: false } };
  return { title: `${p.title} — B2B Trade`, description: p.summary, alternates: { canonical: partnerCanonical(`/trade/product/${p.slug}`) } };
}

async function Detail({ params }: { params: PageProps<"/partners/trade/product/[slug]">["params"] }) {
  const p = await getB2BProductBySlug((await params).slug);
  if (!p) notFound();
  const cat = b2bCategory(p.category);
  const sub = p.subcategory ? b2bSubcategory(p.category, p.subcategory)?.label : null;
  const back = p.category === "equestrian" ? "/trade/equestrian" : p.category === "pet-products" ? "/trade/pet" : "/trade";
  return (
    <div className={`${wrap} grid gap-12 pb-24 pt-10 md:pt-16 lg:grid-cols-2 lg:gap-20`}>
      <div className="relative aspect-[64/85] overflow-hidden bg-stone shadow-studio">
        <ProductImage src={p.image} alt={p.title} fill priority sizes="(min-width:1024px) 50vw, 100vw" className="object-contain" />
      </div>
      <div>
        <PLink href={back} className="font-display text-[10px] uppercase tracking-[0.28em] text-taupe hover:text-cognac">← {cat?.label ?? "B2B Trade"}</PLink>
        <p className={`${eyebrow} mt-8`}>{[cat?.label, sub].filter(Boolean).join(" · ")}</p>
        <h1 className="mt-4 font-serif text-[clamp(2.4rem,5vw,4.2rem)] font-light leading-[0.98]">{p.title}</h1>
        <p className="mt-3 font-display text-[10px] uppercase tracking-[0.28em] text-taupe">Ref. {p.reference}</p>
        <p className="mt-6 text-base leading-relaxed text-taupe">{p.summary}</p>
        <div className="mt-8"><AddToRfq reference={p.reference} title={p.title} category={p.category} /></div>
        <p className="mt-4 text-xs text-taupe">Quote only: pricing, minimum quantities and timing are confirmed in your quote.</p>

        {p.description && p.description !== p.summary && <p className="mt-12 whitespace-pre-line text-sm leading-relaxed">{p.description}</p>}
        {p.highlights.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Highlights</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-taupe marker:text-brass">{p.highlights.map((h) => <li key={h}>{h}</li>)}</ul></section>
        )}
        {p.customization.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Customisation</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-taupe marker:text-brass">{p.customization.map((h) => <li key={h}>{h}</li>)}</ul></section>
        )}
        {p.specifications.length > 0 && (
          <section className="mt-10"><h2 className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Specifications</h2>
            <dl className="mt-4 divide-y divide-hairline border-y border-hairline text-sm">
              {p.specifications.map((s) => (<div key={s.label} className="grid grid-cols-[10rem_1fr] gap-4 py-3"><dt className="text-taupe">{s.label}</dt><dd>{s.value}</dd></div>))}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-taupe">Material, origin and care details are shown above where we hold them. Label requirements for your market are confirmed during quoting.</p></section>
        )}
      </div>
    </div>
  );
}

export default function TradeProductPage(props: PageProps<"/partners/trade/product/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-[60svh]" />}>
      <Detail params={props.params} />
    </Suspense>
  );
}
