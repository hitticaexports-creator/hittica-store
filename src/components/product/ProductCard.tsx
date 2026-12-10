"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, Heart, Plus } from "lucide-react";
import { useState } from "react";
import { LeatherGrain, Price, Stars, Swatch } from "@/components/ui/atoms";
import ProductImage from "@/components/ui/ProductImage";
import { cart } from "@/lib/client/cart";
import { ui } from "@/lib/client/ui";
import { useWishlist, wishlist } from "@/lib/client/wishlist";
import { categoryLabel } from "@/lib/format";
import { COLOR_SWATCH } from "@/lib/categories";
import type { ProductCardData } from "@/lib/types";

export default function ProductCard({
  product,
  index = 0,
  priority = false,
  sizes = "(min-width: 1280px) 24vw, (min-width: 768px) 33vw, 50vw",
  preferColors = [],
}: {
  product: ProductCardData;
  index?: number;
  priority?: boolean;
  sizes?: string;
  /** e.g. active color filters — the first one this product offers is pre-selected */
  preferColors?: string[];
}) {
  const [color, setColor] = useState(
    preferColors.find((c) => product.colors.includes(c)) ?? product.colors[0] ?? "",
  );
  const [added, setAdded] = useState<string | null>(null);
  const saved = useWishlist((s) => s.slugs.includes(product.slug));

  const forColor = product.variants.filter((v) => v.color === color);
  const soldOut = product.stock <= 0;
  const oneSize = forColor.length === 1;
  const href = `/product/${product.slug}`;

  function quickAdd(variantId: string) {
    const v = product.variants.find((x) => x.id === variantId);
    if (!v || v.stock <= 0) return;
    cart.add({
      variantId: v.id,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      image: product.images[0] ?? "",
      color: v.color,
      size: v.size,
      price: product.price,
      maxQty: v.stock,
    });
    setAdded(v.size);
    window.setTimeout(() => setAdded(null), 1400);
    ui.openCart();
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 40 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: (index % 4) * 0.08 }}
      className="group relative"
    >
      <div className="relative aspect-[64/85] overflow-hidden bg-stone shadow-[0_24px_48px_-36px_rgb(26_24_23/0.5)]">
        <Link
          href={href}
          data-cursor="view"
          className="absolute inset-0 block"
          aria-label={product.name}
        >
          <ProductImage
            src={product.coverImage ?? product.images[0] ?? ""}
            alt={product.name}
            fill
            sizes={sizes}
            priority={priority}
            className="object-cover transition-transform duration-[1.6s] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.09]"
          />
          {/* Leather-grain reveal on hover */}
          <LeatherGrain
            id={`grain-${product.slug}`}
            tone={COLOR_SWATCH[color] ?? "#9A5B25"}
            className="pointer-events-none absolute inset-0 opacity-0 mix-blend-multiply transition-opacity duration-700 group-hover:opacity-[0.12]"
          />
          {/* Studio floor shadow */}
          <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_14%_at_50%_94%,rgb(26_24_23/0.16),transparent)]" />
        </Link>

        {/* Badges */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col items-start gap-1.5">
          {product.compareAt && product.compareAt > product.price && (
            <span className="bg-cognac px-2 py-1 font-display text-[9px] uppercase tracking-[0.25em] text-canvas">
              Atelier price
            </span>
          )}
          {soldOut && (
            <span className="bg-cream/90 px-2 py-1 font-display text-[9px] uppercase tracking-[0.25em] text-taupe">
              Sold out
            </span>
          )}
        </div>

        {/* Top-right actions */}
        <div className="absolute right-3 top-3 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => wishlist.toggle(product.slug)}
            aria-pressed={saved}
            aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className="grid size-9 place-items-center rounded-full bg-cream/85 text-ink backdrop-blur transition-colors hover:text-cognac"
          >
            <Heart className={`size-4 ${saved ? "fill-brass text-cognac" : ""}`} strokeWidth={1.25} />
          </button>
          <button
            type="button"
            onClick={() => ui.openQuickView(product.slug)}
            aria-label={`Quick view ${product.name}`}
            className="grid size-9 place-items-center rounded-full bg-cream/85 text-ink opacity-100 backdrop-blur transition-all hover:text-cognac md:translate-x-2 md:opacity-0 md:group-hover:translate-x-0 md:group-hover:opacity-100 md:focus-visible:translate-x-0 md:focus-visible:opacity-100"
          >
            <Eye className="size-4" strokeWidth={1.25} />
          </button>
        </div>

        {/* Slide-up Quick Add */}
        {!soldOut && (
          <div className="absolute inset-x-0 bottom-0 translate-y-full border-t border-hairline bg-cream/95 p-3 backdrop-blur-md transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-focus-within:translate-y-0 group-hover:translate-y-0">
            <AnimatePresence mode="wait">
              {added ? (
                <motion.p
                  key="added"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="py-2 text-center font-display text-[10px] uppercase tracking-[0.3em] text-cognac"
                >
                  Added · {added}
                </motion.p>
              ) : oneSize ? (
                <motion.button
                  key="one"
                  type="button"
                  onClick={() => quickAdd(forColor[0].id)}
                  disabled={forColor[0].stock <= 0}
                  className="flex w-full items-center justify-center gap-2 py-2 font-display text-[10px] uppercase tracking-[0.3em] text-ink transition-colors hover:text-cognac disabled:text-taupe/70"
                >
                  <Plus className="size-3.5" strokeWidth={1.5} />
                  {forColor[0].stock > 0 ? "Quick add" : "Sold out in " + color}
                </motion.button>
              ) : (
                <motion.div key="sizes" className="flex flex-col gap-2">
                  <p className="text-center font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
                    Quick add · {color}
                  </p>
                  <div className="flex flex-wrap justify-center gap-1">
                    {forColor.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        disabled={v.stock <= 0}
                        onClick={() => quickAdd(v.id)}
                        aria-label={`Add size ${v.size} to cart`}
                        className="min-w-9 border border-ink/20 px-2 py-1.5 font-display text-[10px] text-ink transition-colors hover:border-cognac hover:text-cognac disabled:border-transparent disabled:text-taupe/70 disabled:line-through"
                      >
                        {v.size}
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Meta */}
      <div className="mt-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
            {categoryLabel(product.category)}
          </p>
          <h3 className="mt-1.5 font-serif text-xl leading-tight text-ink">
            <Link href={href} className="transition-colors hover:text-cognac">
              {product.name}
            </Link>
          </h3>
          {product.rating !== null && (
            <div className="mt-1.5 flex items-center gap-2">
              <Stars rating={product.rating} size={10} />
              <span className="text-[11px] text-taupe">({product.reviewCount})</span>
            </div>
          )}
        </div>
        <Price
          price={product.price}
          compareAt={product.compareAt}
          className="shrink-0 font-display text-xs tracking-[0.1em] text-ink/80"
        />
      </div>
      {product.colors.length > 1 && (
        <div className="mt-3 flex items-center gap-2" role="group" aria-label="Colors">
          {product.colors.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={c}
              aria-pressed={c === color}
              className="p-0.5"
            >
              <Swatch color={c} hex={product.colorSwatches[c]} selected={c === color} />
            </button>
          ))}
          <span className="ml-1 text-[11px] text-taupe">{color}</span>
        </div>
      )}
    </motion.article>
  );
}
