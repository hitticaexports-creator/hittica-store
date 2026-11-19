"use client";

import { Heart, Minus, Plus, Ruler } from "lucide-react";
import { useMemo, useState } from "react";
import { btnGhost, btnPrimary, Swatch } from "@/components/ui/atoms";
import SizeGuide, { hasSizeGuide } from "@/components/product/SizeGuide";
import { cart } from "@/lib/client/cart";
import { ui } from "@/lib/client/ui";
import { useWishlist, wishlist } from "@/lib/client/wishlist";
import type { ProductCardData } from "@/lib/types";

const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL"];
const sortSizes = (a: string, b: string) => {
  const ia = SIZE_ORDER.indexOf(a);
  const ib = SIZE_ORDER.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  return Number(a) - Number(b) || a.localeCompare(b);
};

/** Color + size selection with per-variant stock, quantity, cart & wishlist. */
export default function VariantPicker({
  product,
  onAdded,
}: {
  product: ProductCardData;
  onAdded?: () => void;
}) {
  const [color, setColor] = useState(product.colors[0] ?? "");
  const sizes = useMemo(
    () => [...new Set(product.variants.map((v) => v.size))].sort(sortSizes),
    [product.variants],
  );
  const oneSize = sizes.length === 1;
  const [size, setSize] = useState<string | null>(oneSize ? sizes[0] : null);
  const [qty, setQty] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = useWishlist((s) => s.slugs.includes(product.slug));

  const variant = product.variants.find((v) => v.color === color && v.size === size);
  const stockFor = (s: string) =>
    product.variants.find((v) => v.color === color && v.size === s)?.stock ?? 0;
  const colorStock = (c: string) =>
    product.variants.filter((v) => v.color === c).reduce((n, v) => n + v.stock, 0);

  const stock = variant?.stock ?? 0;
  const status = !size
    ? { tone: "text-bone/50", text: "Select a size to see availability" }
    : stock <= 0
      ? { tone: "text-bone/50", text: `Sold out in ${color} / ${size}` }
      : stock <= 3
        ? { tone: "text-cognac", text: `Only ${stock} left — made in small runs` }
        : { tone: "text-gold", text: "In stock · Ships in 1–2 business days" };

  function add() {
    if (!size) {
      setError("Please choose a size.");
      return;
    }
    if (!variant || variant.stock <= 0) return;
    cart.add(
      {
        variantId: variant.id,
        productId: product.id,
        slug: product.slug,
        name: product.name,
        image: product.images[0] ?? "",
        color: variant.color,
        size: variant.size,
        price: product.price,
        maxQty: variant.stock,
      },
      qty,
    );
    setQty(1);
    onAdded?.();
    ui.openCart();
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Color */}
      <fieldset>
        <legend className="flex w-full items-center justify-between font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">
          Color <span className="normal-case tracking-normal text-bone">{color}</span>
        </legend>
        <div className="mt-4 flex flex-wrap gap-3">
          {product.colors.map((c) => {
            const out = colorStock(c) <= 0;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  setQty(1);
                  setError(null);
                }}
                aria-pressed={c === color}
                className={`flex items-center gap-2.5 border px-3.5 py-2.5 text-xs transition-colors ${
                  c === color ? "border-gold text-bone" : "border-bone/15 text-bone/60 hover:border-bone/40"
                } ${out ? "opacity-40" : ""}`}
              >
                <Swatch color={c} size={14} selected={c === color} />
                {c}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Size */}
      {!oneSize && (
        <fieldset>
          <legend className="flex w-full items-center justify-between font-display text-[10px] uppercase tracking-[0.3em] text-bone/50">
            Size
            {hasSizeGuide(product.category) && (
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="inline-flex items-center gap-1.5 normal-case tracking-normal text-bone/70 underline decoration-gold/50 underline-offset-4 hover:text-gold"
              >
                <Ruler className="size-3.5" strokeWidth={1.25} /> Size guide
              </button>
            )}
          </legend>
          <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {sizes.map((s) => {
              const n = stockFor(s);
              const active = s === size;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={n <= 0}
                  onClick={() => {
                    setSize(s);
                    setQty(1);
                    setError(null);
                  }}
                  aria-pressed={active}
                  aria-label={n <= 0 ? `${s}, sold out` : s}
                  className={`relative py-3 font-display text-xs transition-colors ${
                    active
                      ? "bg-bone text-obsidian"
                      : "border border-bone/15 text-bone hover:border-gold"
                  } disabled:border-bone/[0.06] disabled:text-bone/25 disabled:line-through`}
                >
                  {s}
                  {n > 0 && n <= 3 && !active && (
                    <span className="absolute right-1 top-1 size-1 rounded-full bg-cognac" />
                  )}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      <p className={`flex items-center gap-2 text-xs ${status.tone}`} aria-live="polite">
        <span className="size-1.5 rounded-full bg-current" />
        {error ?? status.text}
      </p>

      {/* Quantity + actions */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="flex items-center justify-between border border-bone/15 sm:w-36">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            aria-label="Decrease quantity"
            className="grid size-12 place-items-center text-bone/70 hover:text-gold"
          >
            <Minus className="size-3.5" />
          </button>
          <span className="font-display text-sm tabular-nums" aria-live="polite">
            {qty}
          </span>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(Math.max(stock, 1), q + 1))}
            aria-label="Increase quantity"
            className="grid size-12 place-items-center text-bone/70 hover:text-gold"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        <button
          type="button"
          onClick={add}
          disabled={!!size && stock <= 0}
          className={`${btnPrimary} flex-1`}
        >
          {size && stock <= 0 ? "Sold out" : "Add to cart"}
        </button>
        <button
          type="button"
          onClick={() => wishlist.toggle(product.slug)}
          aria-pressed={saved}
          aria-label={saved ? "Remove from wishlist" : "Add to wishlist"}
          className={`${btnGhost} px-5`}
        >
          <Heart className={`size-4 ${saved ? "fill-gold text-gold" : ""}`} strokeWidth={1.25} />
          <span className="sm:sr-only">{saved ? "Saved" : "Wishlist"}</span>
        </button>
      </div>

      <SizeGuide category={product.category} open={guideOpen} onClose={() => setGuideOpen(false)} />
    </div>
  );
}
