"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import Overlay from "@/components/ui/Overlay";
import ProductImage from "@/components/ui/ProductImage";
import { Price } from "@/components/ui/atoms";
import { useCatalog } from "@/components/shell/CatalogProvider";
import { CATEGORIES } from "@/lib/categories";
import { ui, useUI } from "@/lib/client/ui";
import { categoryLabel } from "@/lib/format";
import { searchProducts } from "@/lib/search";

export default function SearchOverlay() {
  const open = useUI((s) => s.searchOpen);
  return (
    <Overlay open={open} onClose={ui.closeSearch} label="Search" variant="top">
      {open && <SearchPanel />}
    </Overlay>
  );
}

function SearchPanel() {
  const { products } = useCatalog();
  const router = useRouter();
  const [q, setQ] = useState("");
  const results = useMemo(() => (q.trim() ? searchProducts(products, q).slice(0, 6) : []), [products, q]);

  return (
    <div className="mx-auto w-full max-w-[1500px] px-5 pb-12 pt-20 md:px-10">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          ui.closeSearch();
          router.push(`/shop?q=${encodeURIComponent(q.trim())}`);
        }}
        className="flex items-center gap-4 border-b border-bone/20 pb-4 focus-within:border-gold"
      >
        <Search className="size-6 text-gold" strokeWidth={1} />
        <input
          data-autofocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search belts, boots, cognac…"
          aria-label="Search products"
          className="w-full bg-transparent font-serif text-3xl italic text-bone placeholder:text-bone/25 focus:outline-none md:text-5xl"
        />
      </form>

      {!q.trim() ? (
        <div className="mt-10 flex flex-wrap gap-3">
          {CATEGORIES.map((c) => (
            <Link
              key={c.key}
              href={`/shop/${c.slug}`}
              onClick={ui.closeSearch}
              className="border border-bone/15 px-4 py-2 font-display text-[10px] uppercase tracking-[0.3em] text-bone/70 transition-colors hover:border-gold hover:text-gold"
            >
              {c.long}
            </Link>
          ))}
        </div>
      ) : results.length === 0 ? (
        <p className="mt-10 font-serif text-2xl italic text-bone/50" aria-live="polite">
          Nothing matches “{q}”.
        </p>
      ) : (
        <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
          {results.map((p) => (
            <li key={p.id}>
              <Link
                href={`/product/${p.slug}`}
                onClick={ui.closeSearch}
                className="group flex items-center gap-4"
              >
                <span className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden bg-espresso/30">
                  <ProductImage src={p.images[0] ?? ""} alt="" fill sizes="80px" className="object-cover transition-transform duration-700 group-hover:scale-110" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-[10px] uppercase tracking-[0.3em] text-bone/40">
                    {categoryLabel(p.category)}
                  </span>
                  <span className="mt-1 block truncate font-serif text-xl group-hover:text-gold">{p.name}</span>
                  <Price price={p.price} className="mt-1 text-xs text-bone/60" />
                </span>
                <ArrowUpRight className="size-4 text-bone/30 group-hover:text-gold" strokeWidth={1.25} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
