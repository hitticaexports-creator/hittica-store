import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import type { ProductCardData } from "@/lib/types";

export default function BestSellers({ products }: { products: ProductCardData[] }) {
  return (
    <section aria-labelledby="bestsellers-title" className="mx-auto w-full max-w-[1500px] px-5 py-28 md:px-10 md:py-40">
      <div className="flex flex-col justify-between gap-8 md:flex-row md:items-end">
        <div>
          <p className="font-display text-[11px] uppercase tracking-[0.4em] text-gold">Most collected</p>
          <h2 id="bestsellers-title" className="mt-4 font-serif text-[clamp(2.5rem,6vw,5.5rem)] font-light leading-[0.9]">
            Best <em className="text-cognac">sellers</em>
          </h2>
        </div>
        <div className="flex flex-col items-start gap-5 md:items-end">
          <p className="max-w-sm text-sm leading-relaxed text-bone/55 md:text-right">
            The pieces our clients come back for — re-cut in small runs each season, never mass produced.
          </p>
          <Link
            href="/shop"
            className="group inline-flex items-center gap-3 font-display text-[11px] uppercase tracking-[0.3em] text-bone"
          >
            View all
            <ArrowUpRight className="size-4 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" strokeWidth={1.25} />
          </Link>
        </div>
      </div>

      <div className="mt-16 grid grid-cols-2 gap-x-4 gap-y-14 md:grid-cols-3 md:gap-x-6 xl:grid-cols-4">
        {products.map((p, i) => (
          <div key={p.id} className={i % 4 === 1 || i % 4 === 3 ? "xl:mt-16" : ""}>
            <ProductCard product={p} index={i} />
          </div>
        ))}
      </div>
    </section>
  );
}
