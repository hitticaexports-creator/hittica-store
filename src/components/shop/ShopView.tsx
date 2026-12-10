"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import ProductCard from "@/components/product/ProductCard";
import Overlay from "@/components/ui/Overlay";
import { Swatch } from "@/components/ui/atoms";
import { CATEGORIES, COLOR_SWATCH } from "@/lib/categories";
import { useMoney } from "@/lib/client/currency";
import { searchProducts } from "@/lib/search";
import type { ProductCardData } from "@/lib/types";

export type SortKey = "featured" | "price-asc" | "price-desc" | "newest";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "featured", label: "Featured" },
  { key: "price-asc", label: "Price: Low–High" },
  { key: "price-desc", label: "Price: High–Low" },
  { key: "newest", label: "Newest" },
];

const SIZE_ORDER = ["One Size", "XS", "S", "M", "L", "XL", "XXL"];
const sortSizes = (a: string, b: string) => {
  const ia = SIZE_ORDER.indexOf(a);
  const ib = SIZE_ORDER.indexOf(b);
  if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  return Number(a) - Number(b);
};

export interface ShopFilters {
  q: string;
  sort: SortKey;
  categories: string[];
  colors: string[];
  sizes: string[];
  min: number | null;
  max: number | null;
  inStock: boolean;
}

export const DEFAULT_FILTERS: ShopFilters = {
  q: "",
  sort: "featured",
  categories: [],
  colors: [],
  sizes: [],
  min: null,
  max: null,
  inStock: false,
};

export function filtersFromParams(p: URLSearchParams): ShopFilters {
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(",").filter(Boolean) : []);
  const num = (k: string) => (p.get(k) && !Number.isNaN(Number(p.get(k))) ? Number(p.get(k)) * 100 : null);
  const sort = p.get("sort") as SortKey | null;
  return {
    q: p.get("q") ?? "",
    sort: sort && SORTS.some((s) => s.key === sort) ? sort : "featured",
    categories: list("category").map((c) => c.toUpperCase()),
    colors: list("color"),
    sizes: list("size"),
    min: num("min"),
    max: num("max"),
    inStock: p.get("stock") === "1",
  };
}

function filtersToQuery(f: ShopFilters, fixedCategory: boolean) {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set("q", f.q.trim());
  if (f.sort !== "featured") p.set("sort", f.sort);
  if (!fixedCategory && f.categories.length) p.set("category", f.categories.map((c) => c.toLowerCase()).join(","));
  if (f.colors.length) p.set("color", f.colors.join(","));
  if (f.sizes.length) p.set("size", f.sizes.join(","));
  if (f.min !== null) p.set("min", String(f.min / 100));
  if (f.max !== null) p.set("max", String(f.max / 100));
  if (f.inStock) p.set("stock", "1");
  const s = p.toString();
  return s ? `?${s}` : "";
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function ShopView({
  products,
  initial = DEFAULT_FILTERS,
  fixedCategory = null,
}: {
  products: ProductCardData[];
  initial?: ShopFilters;
  fixedCategory?: string | null;
}) {
  const router = useRouter();
  const [f, setF] = useState<ShopFilters>(initial);
  const [drawer, setDrawer] = useState(false);

  // Bounds for the price slider
  const bounds = useMemo(() => {
    const prices = products.map((p) => p.price);
    const lo = Math.floor(Math.min(...prices) / 1000) * 1000;
    const hi = Math.ceil(Math.max(...prices) / 1000) * 1000;
    return { lo: Number.isFinite(lo) ? lo : 0, hi: Number.isFinite(hi) ? hi : 100000 };
  }, [products]);

  const allColors = useMemo(() => [...new Set(products.flatMap((p) => p.colors))].sort(), [products]);
  // First approved swatch per color name across the catalogue (house palette as fallback).
  const swatches = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of products) for (const [c, hex] of Object.entries(p.colorSwatches)) map[c] ??= hex;
    return map;
  }, [products]);
  const scoped = useMemo(
    () => (f.categories.length ? products.filter((p) => f.categories.includes(p.category)) : products),
    [products, f.categories],
  );
  const allSizes = useMemo(
    () => [...new Set(scoped.flatMap((p) => p.variants.map((v) => v.size)))].sort(sortSizes),
    [scoped],
  );

  const results = useMemo(() => {
    let list = f.q.trim() ? searchProducts(scoped, f.q) : [...scoped];
    list = list.filter((p) => {
      if (f.min !== null && p.price < f.min) return false;
      if (f.max !== null && p.price > f.max) return false;
      const variants = p.variants.filter(
        (v) =>
          (!f.colors.length || f.colors.includes(v.color)) &&
          (!f.sizes.length || f.sizes.includes(v.size)) &&
          (!f.inStock || v.stock > 0),
      );
      return variants.length > 0;
    });
    if (f.sort === "price-asc") list.sort((a, b) => a.price - b.price);
    else if (f.sort === "price-desc") list.sort((a, b) => b.price - a.price);
    else if (f.sort === "newest") list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    else if (!f.q.trim()) list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.salesCount - a.salesCount);
    return list;
  }, [scoped, f]);

  // Keep the URL shareable without adding history entries per keystroke.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = `${window.location.pathname}${filtersToQuery(f, !!fixedCategory)}`;
      if (next !== `${window.location.pathname}${window.location.search}`) {
        router.replace(next, { scroll: false });
      }
    }, 300);
    return () => window.clearTimeout(t);
  }, [f, router, fixedCategory]);

  const activeCount =
    (fixedCategory ? 0 : f.categories.length) +
    f.colors.length +
    f.sizes.length +
    (f.min !== null || f.max !== null ? 1 : 0) +
    (f.inStock ? 1 : 0);

  const clear = () => setF((s) => ({ ...DEFAULT_FILTERS, q: s.q, sort: s.sort }));

  const panel = (
    <FilterPanel
      f={f}
      setF={setF}
      bounds={bounds}
      colors={allColors}
      swatches={swatches}
      sizes={allSizes}
      fixedCategory={fixedCategory}
      clear={clear}
      activeCount={activeCount}
    />
  );

  return (
    <div className="mx-auto w-full max-w-[1500px] px-5 pb-32 md:px-10">
      {/* Toolbar */}
      <div className="sticky top-0 z-30 -mx-5 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline bg-canvas/80 px-5 py-4 backdrop-blur-xl md:-mx-10 md:px-10">
        <label className="flex min-w-0 basis-full items-center gap-3 border-b border-ink/20 py-1.5 focus-within:border-cognac sm:max-w-sm sm:flex-1 sm:basis-auto">
          <Search className="size-4 shrink-0 text-cognac" strokeWidth={1.25} />
          <span className="sr-only">Search the collection</span>
          <input
            type="search"
            value={f.q}
            onChange={(e) => setF((s) => ({ ...s, q: e.target.value }))}
            placeholder="Search the collection"
            className="w-full bg-transparent text-sm text-ink placeholder:text-taupe/70 focus:outline-none"
          />
        </label>
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-ink/80 hover:text-cognac lg:hidden"
        >
          <SlidersHorizontal className="size-4" strokeWidth={1.25} />
          Filters{activeCount ? ` (${activeCount})` : ""}
        </button>
        <div className="ml-auto flex items-center gap-3">
          <p className="hidden font-display text-[10px] uppercase tracking-[0.3em] text-taupe sm:block" aria-live="polite">
            {results.length} {results.length === 1 ? "piece" : "pieces"}
          </p>
          <label className="flex items-center gap-2">
            <span className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Sort</span>
            <select
              value={f.sort}
              onChange={(e) => setF((s) => ({ ...s, sort: e.target.value as SortKey }))}
              className="cursor-pointer border-0 bg-transparent py-1 pr-6 font-display text-[11px] uppercase tracking-[0.2em] text-ink focus:outline-none focus:ring-0 [&>option]:bg-canvas"
            >
              {SORTS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-12 lg:grid-cols-[240px_1fr]">
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-28">{panel}</div>
        </aside>

        <div>
          {activeCount > 0 && (
            <ActiveChips f={f} setF={setF} fixedCategory={fixedCategory} clear={clear} swatches={swatches} />
          )}
          {results.length === 0 ? (
            <div className="flex flex-col items-start gap-6 py-24">
              <p className="font-serif text-4xl italic text-ink/70">Nothing in the atelier matches.</p>
              <button
                type="button"
                onClick={() => setF((s) => ({ ...DEFAULT_FILTERS, sort: s.sort }))}
                className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac underline underline-offset-8"
              >
                Reset search &amp; filters
              </button>
            </div>
          ) : (
            <motion.ul layout className="grid grid-cols-2 gap-x-4 gap-y-14 md:grid-cols-3 md:gap-x-6">
              <AnimatePresence mode="popLayout">
                {results.map((p, i) => (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ opacity: 0, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.97 }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <ProductCard product={p} index={i} priority={i < 3} preferColors={f.colors} sizes="(min-width: 1024px) 26vw, (min-width: 768px) 33vw, 50vw" />
                  </motion.li>
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </div>
      </div>

      <Overlay open={drawer} onClose={() => setDrawer(false)} label="Filters" variant="right">
        <div className="flex-1 overflow-y-auto px-6 pb-10 pt-16" data-lenis-prevent>
          {panel}
        </div>
        <div className="border-t border-hairline p-5">
          <button
            type="button"
            onClick={() => setDrawer(false)}
            className="w-full bg-ink py-4 font-display text-[11px] uppercase tracking-[0.3em] text-canvas"
          >
            Show {results.length} {results.length === 1 ? "piece" : "pieces"}
          </button>
        </div>
      </Overlay>
    </div>
  );
}

/* ───────────────────────── filter panel ───────────────────────── */

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  const id = `filter-${title.toLowerCase()}`;
  return (
    <div role="group" aria-labelledby={id} className="border-t border-hairline py-6 first:border-t-0 first:pt-0">
      <p id={id} className="mb-4 font-display text-[10px] uppercase tracking-[0.35em] text-taupe">
        {title}
      </p>
      {children}
    </div>
  );
}

function FilterPanel({
  f,
  setF,
  bounds,
  colors,
  swatches,
  sizes,
  fixedCategory,
  clear,
  activeCount,
}: {
  f: ShopFilters;
  setF: React.Dispatch<React.SetStateAction<ShopFilters>>;
  bounds: { lo: number; hi: number };
  colors: string[];
  swatches: Record<string, string>;
  sizes: string[];
  fixedCategory: string | null;
  clear: () => void;
  activeCount: number;
}) {
  const { format: formatPrice } = useMoney();
  const min = f.min ?? bounds.lo;
  const max = f.max ?? bounds.hi;
  const span = Math.max(1, bounds.hi - bounds.lo);

  return (
    <div>
      <Group title="Category">
        <ul className="space-y-2.5">
          {CATEGORIES.map((c) =>
            fixedCategory ? (
              <li key={c.key}>
                <Link
                  href={`/shop/${c.slug}`}
                  className={`text-sm transition-colors hover:text-cognac ${
                    fixedCategory === c.key ? "text-cognac" : "text-taupe"
                  }`}
                >
                  {c.long}
                </Link>
              </li>
            ) : (
              <li key={c.key}>
                <label className="group flex cursor-pointer items-center gap-3 text-sm text-ink/70 hover:text-ink">
                  <input
                    type="checkbox"
                    checked={f.categories.includes(c.key)}
                    onChange={() => setF((s) => ({ ...s, categories: toggle(s.categories, c.key), sizes: [] }))}
                    className="peer sr-only"
                  />
                  <span className="grid size-3.5 place-items-center border border-ink/35 peer-checked:border-ink peer-checked:bg-ink peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-cognac" />
                  {c.long}
                </label>
              </li>
            ),
          )}
        </ul>
      </Group>

      <Group title="Price">
        <div className="flex justify-between font-display text-xs tabular-nums text-ink/80">
          <span>{formatPrice(min)}</span>
          <span>{formatPrice(max)}</span>
        </div>
        <div className="relative mt-4 h-5">
          <div className="absolute top-1/2 h-px w-full -translate-y-1/2 bg-ink/10" />
          <div
            className="absolute top-1/2 h-px -translate-y-1/2 bg-brass"
            style={{ left: `${((min - bounds.lo) / span) * 100}%`, right: `${100 - ((max - bounds.lo) / span) * 100}%` }}
          />
          <input
            type="range"
            aria-label="Minimum price"
            min={bounds.lo}
            max={bounds.hi}
            step={500}
            value={min}
            onChange={(e) => {
              const v = Math.min(Number(e.target.value), max - 500);
              setF((s) => ({ ...s, min: v <= bounds.lo ? null : v }));
            }}
            className="range-thumb pointer-events-none absolute inset-0 w-full appearance-none bg-transparent"
          />
          <input
            type="range"
            aria-label="Maximum price"
            min={bounds.lo}
            max={bounds.hi}
            step={500}
            value={max}
            onChange={(e) => {
              const v = Math.max(Number(e.target.value), min + 500);
              setF((s) => ({ ...s, max: v >= bounds.hi ? null : v }));
            }}
            className="range-thumb pointer-events-none absolute inset-0 w-full appearance-none bg-transparent"
          />
        </div>
      </Group>

      <Group title="Color">
        <div className="flex flex-col gap-2.5">
          {colors.map((c) => {
            const on = f.colors.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                onClick={() => setF((s) => ({ ...s, colors: toggle(s.colors, c) }))}
                className={`flex items-center gap-3 text-left text-sm transition-colors ${on ? "text-ink" : "text-taupe hover:text-ink"}`}
              >
                <Swatch color={c} hex={swatches[c]} size={14} selected={on} />
                {c}
                {on && <span className="ml-auto size-1 rounded-full bg-brass" />}
              </button>
            );
          })}
        </div>
      </Group>

      <Group title="Size">
        <div className="flex flex-wrap gap-1.5">
          {sizes.map((s) => {
            const on = f.sizes.includes(s);
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setF((x) => ({ ...x, sizes: toggle(x.sizes, s) }))}
                className={`min-w-10 px-2.5 py-2 font-display text-[11px] transition-colors ${
                  on ? "bg-ink text-canvas" : "border border-ink/20 text-ink/70 hover:border-cognac"
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>
      </Group>

      <Group title="Availability">
        <label className="flex cursor-pointer items-center justify-between text-sm text-ink/70">
          In stock only
          <input
            type="checkbox"
            checked={f.inStock}
            onChange={(e) => setF((s) => ({ ...s, inStock: e.target.checked }))}
            className="peer sr-only"
          />
          <span className="relative h-5 w-9 rounded-full border border-ink/35 transition-colors after:absolute after:left-0.5 after:top-1/2 after:size-3.5 after:-translate-y-1/2 after:rounded-full after:bg-taupe after:transition-transform peer-checked:border-ink peer-checked:bg-ink peer-checked:after:translate-x-4 peer-checked:after:bg-canvas peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-cognac" />
        </label>
      </Group>

      {activeCount > 0 && (
        <button
          type="button"
          onClick={clear}
          className="mt-2 font-display text-[10px] uppercase tracking-[0.3em] text-cognac underline underline-offset-8"
        >
          Clear all ({activeCount})
        </button>
      )}
    </div>
  );
}

function ActiveChips({
  f,
  setF,
  fixedCategory,
  clear,
  swatches,
}: {
  f: ShopFilters;
  setF: React.Dispatch<React.SetStateAction<ShopFilters>>;
  fixedCategory: string | null;
  clear: () => void;
  swatches: Record<string, string>;
}) {
  const { format: formatPrice } = useMoney();
  const chips: { label: React.ReactNode; remove: () => void; key: string }[] = [];
  if (!fixedCategory)
    f.categories.forEach((c) =>
      chips.push({
        key: `c-${c}`,
        label: CATEGORIES.find((x) => x.key === c)?.long ?? c,
        remove: () => setF((s) => ({ ...s, categories: s.categories.filter((x) => x !== c) })),
      }),
    );
  f.colors.forEach((c) =>
    chips.push({
      key: `col-${c}`,
      label: (
        <>
          <span className="size-2 rounded-full" style={{ background: swatches[c] ?? COLOR_SWATCH[c] }} /> {c}
        </>
      ),
      remove: () => setF((s) => ({ ...s, colors: s.colors.filter((x) => x !== c) })),
    }),
  );
  f.sizes.forEach((z) =>
    chips.push({ key: `s-${z}`, label: `Size ${z}`, remove: () => setF((s) => ({ ...s, sizes: s.sizes.filter((x) => x !== z) })) }),
  );
  if (f.min !== null || f.max !== null)
    chips.push({
      key: "price",
      label: `${f.min !== null ? formatPrice(f.min) : "Any"} – ${f.max !== null ? formatPrice(f.max) : "Any"}`,
      remove: () => setF((s) => ({ ...s, min: null, max: null })),
    });
  if (f.inStock) chips.push({ key: "stock", label: "In stock", remove: () => setF((s) => ({ ...s, inStock: false })) });

  return (
    <div className="mb-8 flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.remove}
          className="inline-flex items-center gap-2 border border-ink/20 px-3 py-1.5 text-xs text-ink/80 transition-colors hover:border-cognac hover:text-cognac"
        >
          {c.label}
          <X className="size-3" strokeWidth={1.5} aria-hidden />
          <span className="sr-only">Remove filter</span>
        </button>
      ))}
      <button type="button" onClick={clear} className="ml-2 text-xs text-taupe underline underline-offset-4 hover:text-cognac">
        Clear all
      </button>
    </div>
  );
}
