"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Star, Box } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import Toggle from "@/components/admin/Toggle";
import { field, Pill, td, th } from "@/components/admin/ui";
import ProductImage from "@/components/ui/ProductImage";
import { CATEGORIES } from "@/lib/categories";
import { adminFetch } from "@/lib/client/admin";
import { formatMoney } from "@/lib/currency";
import type { AdminProductRow } from "@/lib/admin/queries";

export type StockFilter = "all" | "in" | "low" | "out";
export type FeatureFilter = "all" | "featured" | "hero" | "archived";

const STOCK_OPTS: { value: StockFilter; label: string }[] = [
  { value: "all", label: "Any stock" },
  { value: "in", label: "In stock" },
  { value: "low", label: "Low / partly sold out" },
  { value: "out", label: "Sold out" },
];

const FEATURE_OPTS: { value: FeatureFilter; label: string }[] = [
  { value: "all", label: "All pieces" },
  { value: "featured", label: "Featured" },
  { value: "hero", label: "3D hero" },
  { value: "archived", label: "Hidden from store" },
];

function stockState(p: AdminProductRow): "out" | "low" | "in" {
  if (p.stock === 0) return "out";
  if (p.lowVariants > 0 || p.soldOutVariants > 0) return "low";
  return "in";
}

export default function ProductTable({
  products,
  initial,
}: {
  products: AdminProductRow[];
  initial: { q: string; category: string; stock: StockFilter; feature: FeatureFilter };
}) {
  const router = useRouter();
  const [q, setQ] = useState(initial.q);
  const [category, setCategory] = useState(initial.category);
  const [stock, setStock] = useState<StockFilter>(initial.stock);
  const [feature, setFeature] = useState<FeatureFilter>(initial.feature);
  const [rows, setRows] = useState(products);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((p) => {
      if (needle && !`${p.name} ${p.sku} ${p.slug}`.toLowerCase().includes(needle)) return false;
      if (category && p.category !== category) return false;
      if (stock !== "all" && stockState(p) !== stock) return false;
      if (feature === "featured" && !p.featured) return false;
      if (feature === "hero" && !p.heroFeatured) return false;
      if (feature === "archived" && p.isActive) return false;
      return true;
    });
  }, [rows, q, category, stock, feature]);

  async function flip(id: string, key: "featured" | "heroFeatured" | "isActive", value: boolean) {
    setError(null);
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [key]: value } : r)));
    const res = await adminFetch(`/api/admin/products/${id}`, { method: "PATCH", body: { [key]: value } });
    if (!res.ok) {
      setError(res.error);
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [key]: !value } : r)));
      return;
    }
    startTransition(() => router.refresh());
  }

  const filtered = q || category || stock !== "all" || feature !== "all";

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="relative min-w-[220px] flex-1">
          <span className="sr-only">Search products</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-taupe" strokeWidth={1.25} />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name or SKU"
            className={`${field} pl-9`}
          />
        </label>
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} w-auto!`}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.label}
            </option>
          ))}
        </select>
        <select aria-label="Stock status" value={stock} onChange={(e) => setStock(e.target.value as StockFilter)} className={`${field} w-auto!`}>
          {STOCK_OPTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select aria-label="Featured" value={feature} onChange={(e) => setFeature(e.target.value as FeatureFilter)} className={`${field} w-auto!`}>
          {FEATURE_OPTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4 text-xs text-taupe">
        <p aria-live="polite">
          {visible.length} of {rows.length} pieces
        </p>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setCategory("");
              setStock("all");
              setFeature("all");
            }}
            className="font-display text-[10px] uppercase tracking-[0.26em] text-cognac"
          >
            Clear filters
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-cognac">
          {error}
        </p>
      )}

      <div className="mt-4 overflow-x-auto border-y border-hairline" data-lenis-prevent>
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-hairline">
            <tr>
              <th className={th}>Piece</th>
              <th className={th}>Category</th>
              <th className={`${th} text-right`}>Price</th>
              <th className={th}>Stock</th>
              <th className={`${th} text-center`}>
                <span className="inline-flex items-center gap-1">
                  <Star className="size-3" strokeWidth={1.25} /> Featured
                </span>
              </th>
              <th className={`${th} text-center`}>
                <span className="inline-flex items-center gap-1">
                  <Box className="size-3" strokeWidth={1.25} /> 3D hero
                </span>
              </th>
              <th className={`${th} text-center`}>Live</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {visible.map((p) => {
              const s = stockState(p);
              return (
                <tr key={p.id} className={`transition-colors hover:bg-stone/30 ${p.isActive ? "" : "opacity-60"}`}>
                  <td className={td}>
                    <Link href={`/admin/products/${p.id}`} className="group flex items-center gap-4">
                      <span className="relative block aspect-[4/5] w-11 shrink-0 overflow-hidden bg-stone">
                        <ProductImage src={p.image} alt="" fill sizes="44px" className="object-cover" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-serif text-lg leading-tight group-hover:text-cognac">{p.name}</span>
                        <span className="font-display text-[10px] tracking-[0.14em] text-taupe">{p.sku}</span>
                      </span>
                    </Link>
                  </td>
                  <td className={`${td} text-taupe`}>{CATEGORIES.find((c) => c.key === p.category)?.label ?? p.category}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatMoney(p.price)}</td>
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums">{p.stock}</span>
                      {s === "out" && <Pill status="CANCELLED">Sold out</Pill>}
                      {s === "low" && (
                        <span className="text-xs text-cognac">
                          {[p.soldOutVariants && `${p.soldOutVariants} out`, p.lowVariants && `${p.lowVariants} low`].filter(Boolean).join(" · ")}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-taupe">
                      {p.variantCount} variant{p.variantCount === 1 ? "" : "s"}
                    </span>
                  </td>
                  <td className={`${td} text-center`}>
                    <span className="inline-flex">
                      <Toggle compact label={`Feature ${p.name}`} checked={p.featured} onChange={(v) => flip(p.id, "featured", v)} />
                    </span>
                  </td>
                  <td className={`${td} text-center`}>
                    <span className="inline-flex">
                      <Toggle compact label={`Show ${p.name} in 3D hero`} checked={p.heroFeatured} onChange={(v) => flip(p.id, "heroFeatured", v)} />
                    </span>
                  </td>
                  <td className={`${td} text-center`}>
                    <span className="inline-flex">
                      <Toggle compact label={`${p.name} visible in store`} checked={p.isActive} onChange={(v) => flip(p.id, "isActive", v)} />
                    </span>
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-16 text-center text-sm text-taupe">
                  No pieces match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
