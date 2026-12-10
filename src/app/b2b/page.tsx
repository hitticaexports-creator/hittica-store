import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import B2BCard from "@/components/b2b/B2BCard";
import WhatsAppButton from "@/components/b2b/WhatsAppButton";
import { quoteBtn, waBtn } from "@/components/b2b/styles";
import { getB2BCounts, getB2BListings } from "@/lib/b2b/catalog";
import { B2B_CATEGORIES } from "@/lib/b2b/taxonomy";

export const metadata: Metadata = {
  title: "B2B & wholesale",
  description: "Wholesale and private-label leather, equestrian and pet products from Hittica. Request a quote.",
};

const STEPS = [
  ["Choose", "Browse the catalogue or tell us what you are looking for."],
  ["Request a quote", "Share quantity, destination and any branding or packaging needs."],
  ["Review", "We reply with a quote that confirms pricing, minimum quantities and timing."],
] as const;

async function Categories() {
  const counts = await getB2BCounts();
  return (
    <ul className="grid grid-cols-1 gap-px border border-hairline bg-hairline sm:grid-cols-2 lg:grid-cols-4">
      {B2B_CATEGORIES.map((c) => (
        <li key={c.slug} className="bg-canvas">
          <Link href={`/b2b/${c.slug}`} className="group flex h-full min-h-44 flex-col justify-between p-6 transition-colors hover:bg-cream">
            <span className="font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
              {counts[c.slug] ? `${counts[c.slug]} ${counts[c.slug] === 1 ? "listing" : "listings"}` : "On request"}
            </span>
            <span>
              <span className="block font-serif text-3xl font-light transition-colors group-hover:text-cognac">{c.label}</span>
              <span className="mt-2 block text-xs leading-relaxed text-taupe">{c.blurb}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function Latest() {
  const latest = await getB2BListings({ limit: 4 });
  if (!latest.length) return null;
  return (
    <section className="mx-auto w-full max-w-[1500px] px-5 pb-24 md:px-10">
      <h2 className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Latest in the catalogue</h2>
      <div className="mt-8 grid grid-cols-1 gap-x-6 gap-y-14 sm:grid-cols-2 lg:grid-cols-4">
        {latest.map((p, i) => <B2BCard key={p.slug} product={p} priority={i < 2} />)}
      </div>
    </section>
  );
}

export default function B2BPage() {
  return (
    <main id="main" className="flex-1">
      <header className="mx-auto w-full max-w-[1500px] px-5 pb-16 pt-32 md:px-10 md:pb-24 md:pt-44">
        <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Hittica B2B · Wholesale &amp; private label</p>
        <h1 className="mt-6 max-w-5xl font-serif text-[clamp(3rem,8.5vw,8rem)] font-light leading-[0.9] tracking-[-0.02em]">
          Leather, made to <em className="text-cognac">your range.</em>
        </h1>
        <p className="mt-8 max-w-xl text-base leading-relaxed text-taupe">
          Belts, wallets, bags, jackets, shoes, sandals, equestrian tack and pet products for retailers, stables and brands. Browse the catalogue, then request a quote for your quantity and specification.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/b2b/quote" className={quoteBtn}>Request a quote</Link>
          <WhatsAppButton className={waBtn} message={{}} />
        </div>
      </header>

      <section aria-labelledby="b2b-cats" className="mx-auto w-full max-w-[1500px] px-5 pb-24 md:px-10">
        <h2 id="b2b-cats" className="mb-8 font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Categories</h2>
        <Suspense fallback={<div className="min-h-64" />}>
          <Categories />
        </Suspense>
      </section>

      <Suspense fallback={null}>
        <Latest />
      </Suspense>

      <section className="mx-auto w-full max-w-[1500px] px-5 pb-32 md:px-10">
        <h2 className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">How it works</h2>
        <ol className="mt-8 grid gap-10 border-t border-hairline pt-10 md:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title}>
              <span className="font-serif text-5xl font-light italic text-brass">{i + 1}</span>
              <h3 className="mt-3 font-serif text-2xl">{title}</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-taupe">{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
