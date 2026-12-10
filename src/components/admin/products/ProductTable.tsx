"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, Loader2, Pencil, Search, Star, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import Toggle from "@/components/admin/Toggle";
import { btnInk, btnLine, field, Pill, td, th } from "@/components/admin/ui";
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
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<null | "edit" | "delete" | "deleteAll" | { one: string }>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [edit, setEdit] = useState({ visibility: "", featured: "", hero: "", category: "", priceMode: "", priceValue: "" });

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

  const allVisibleSelected = visible.length > 0 && visible.every((p) => selected.has(p.id));
  const picked = rows.filter((p) => selected.has(p.id));

  function toggleAll() {
    setSelected((cur) => {
      const next = new Set(cur);
      if (allVisibleSelected) visible.forEach((p) => next.delete(p.id));
      else visible.forEach((p) => next.add(p.id));
      return next;
    });
  }
  function toggleOne(id: string) {
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulk(body: Record<string, unknown>, done: (data: Record<string, unknown>) => void) {
    setBusy(true);
    setError(null);
    const res = await adminFetch<Record<string, unknown>>("/api/admin/products/bulk", { method: "POST", body });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    done(res.data);
    startTransition(() => router.refresh());
  }

  const closePanel = () => {
    setPanel(null);
    setTyped("");
  };

  function removeLocal(ids: string[]) {
    const gone = new Set(ids);
    setRows((rs) => rs.filter((r) => !gone.has(r.id)));
    setSelected((cur) => new Set([...cur].filter((id) => !gone.has(id))));
  }

  function deleteIds(ids: string[]) {
    bulk({ action: "delete", ids }, (d) => {
      removeLocal(ids);
      setNotice(`Deleted ${d.deleted} product${d.deleted === 1 ? "" : "s"}.`);
      closePanel();
    });
  }

  function deleteEverything() {
    bulk({ action: "deleteAll", confirm: typed }, (d) => {
      setRows([]);
      setSelected(new Set());
      setNotice(`Deleted all ${d.deleted} products.`);
      closePanel();
    });
  }

  function applyEdit() {
    const changes: Record<string, unknown> = {};
    if (edit.visibility) changes.isActive = edit.visibility === "live";
    if (edit.featured) changes.featured = edit.featured === "yes";
    if (edit.hero) changes.heroFeatured = edit.hero === "yes";
    if (edit.category) changes.category = edit.category;
    if (edit.priceMode === "set") changes.price = { mode: "set", usd: edit.priceValue };
    if (edit.priceMode === "percent") changes.price = { mode: "percent", value: edit.priceValue };
    const ids = [...selected];
    bulk({ action: "update", ids, changes }, () => {
      const pct = edit.priceMode === "percent" ? Number(edit.priceValue) : 0;
      const usd = edit.priceMode === "set" ? Math.round(Number(edit.priceValue) * 100) : 0;
      setRows((rs) =>
        rs.map((r) =>
          selected.has(r.id)
            ? {
                ...r,
                ...(changes.isActive !== undefined ? { isActive: changes.isActive as boolean } : {}),
                ...(changes.featured !== undefined ? { featured: changes.featured as boolean } : {}),
                ...(changes.heroFeatured !== undefined ? { heroFeatured: changes.heroFeatured as boolean } : {}),
                ...(changes.category ? { category: changes.category as string } : {}),
                ...(pct ? { price: Math.max(100, Math.round(r.price * (1 + pct / 100))) } : {}),
                ...(usd ? { price: usd } : {}),
              }
            : r,
        ),
      );
      setNotice(`Updated ${ids.length} product${ids.length === 1 ? "" : "s"}.`);
      setEdit({ visibility: "", featured: "", hero: "", category: "", priceMode: "", priceValue: "" });
      closePanel();
    });
  }

  const editEmpty = !edit.visibility && !edit.featured && !edit.hero && !edit.category && !(edit.priceMode && edit.priceValue.trim());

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
      {notice && (
        <p role="status" className="mt-3 text-sm text-ink">
          {notice}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3 border border-hairline bg-cream/60 px-4 py-3">
        <p className="mr-2 text-xs text-taupe" aria-live="polite">
          {selected.size ? `${selected.size} selected` : "Tick pieces to edit or delete several at once."}
        </p>
        <button type="button" className={btnLine} disabled={!selected.size || busy} onClick={() => setPanel("edit")}>
          <Pencil className="size-3.5" strokeWidth={1.5} /> Edit selected
        </button>
        <button type="button" className={btnLine} disabled={!selected.size || busy} onClick={() => setPanel("delete")}>
          <Trash2 className="size-3.5" strokeWidth={1.5} /> Delete selected
        </button>
        {selected.size > 0 && (
          <button type="button" className="font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac" onClick={() => setSelected(new Set())}>
            Clear selection
          </button>
        )}
        <button type="button" className="ml-auto font-display text-[10px] uppercase tracking-[0.26em] text-cognac" disabled={!rows.length || busy} onClick={() => setPanel("deleteAll")}>
          Delete all {rows.length} products…
        </button>
      </div>

      {panel === "edit" && (
        <div className="mt-3 border border-hairline bg-cream p-5" role="group" aria-label="Edit selected products">
          <p className="font-display text-[10px] uppercase tracking-[0.3em] text-cognac">Edit {selected.size} selected — leave a field as “No change” to keep it</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block"><span className="mb-1 block text-xs text-taupe">Store visibility</span>
              <select className={field} value={edit.visibility} onChange={(e) => setEdit({ ...edit, visibility: e.target.value })}>
                <option value="">No change</option><option value="live">Live in store</option><option value="hidden">Hidden from store</option>
              </select></label>
            <label className="block"><span className="mb-1 block text-xs text-taupe">Featured</span>
              <select className={field} value={edit.featured} onChange={(e) => setEdit({ ...edit, featured: e.target.value })}>
                <option value="">No change</option><option value="yes">Featured</option><option value="no">Not featured</option>
              </select></label>
            <label className="block"><span className="mb-1 block text-xs text-taupe">3D hero</span>
              <select className={field} value={edit.hero} onChange={(e) => setEdit({ ...edit, hero: e.target.value })}>
                <option value="">No change</option><option value="yes">Show in hero</option><option value="no">Remove from hero</option>
              </select></label>
            <label className="block"><span className="mb-1 block text-xs text-taupe">Category</span>
              <select className={field} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })}>
                <option value="">No change</option>
                {CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select></label>
            <label className="block"><span className="mb-1 block text-xs text-taupe">Price (USD)</span>
              <select className={field} value={edit.priceMode} onChange={(e) => setEdit({ ...edit, priceMode: e.target.value, priceValue: "" })}>
                <option value="">No change</option><option value="set">Set every price to…</option><option value="percent">Raise / lower by %…</option>
              </select></label>
            {edit.priceMode && (
              <label className="block"><span className="mb-1 block text-xs text-taupe">{edit.priceMode === "set" ? "New price, $" : "Percent, e.g. -10 or 15"}</span>
                <input inputMode="decimal" className={field} value={edit.priceValue} onChange={(e) => setEdit({ ...edit, priceValue: e.target.value })} />
              </label>
            )}
          </div>
          <div className="mt-5 flex gap-3">
            <button type="button" className={btnInk} disabled={busy || editEmpty} onClick={applyEdit}>
              {busy && <Loader2 className="size-3.5 animate-spin" />} Apply to {selected.size}
            </button>
            <button type="button" className={btnLine} onClick={closePanel}>Cancel</button>
          </div>
        </div>
      )}

      {panel === "delete" && (
        <div className="mt-3 border border-cognac/40 bg-cream p-5" role="alertdialog" aria-label="Confirm delete">
          <p className="text-sm">Permanently delete <strong>{selected.size}</strong> selected product{selected.size === 1 ? "" : "s"}? This cannot be undone. Past orders keep their details.</p>
          <ul className="mt-2 max-h-28 overflow-y-auto text-xs text-taupe">{picked.slice(0, 50).map((p) => <li key={p.id}>{p.name}</li>)}</ul>
          <div className="mt-4 flex gap-3">
            <button type="button" className={btnInk} disabled={busy} onClick={() => deleteIds([...selected])}>{busy && <Loader2 className="size-3.5 animate-spin" />} Delete {selected.size}</button>
            <button type="button" className={btnLine} onClick={closePanel}>Keep them</button>
          </div>
        </div>
      )}

      {panel === "deleteAll" && (
        <div className="mt-3 border border-cognac/40 bg-cream p-5" role="alertdialog" aria-label="Confirm delete all">
          <p className="text-sm">This permanently deletes <strong>all {rows.length} products</strong> from the store, including hidden ones. It cannot be undone. Past orders keep their details.</p>
          <label className="mt-3 block max-w-xs"><span className="mb-1 block text-xs text-taupe">Type DELETE ALL to confirm</span>
            <input className={field} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /></label>
          <div className="mt-4 flex gap-3">
            <button type="button" className={btnInk} disabled={busy || typed !== "DELETE ALL"} onClick={deleteEverything}>{busy && <Loader2 className="size-3.5 animate-spin" />} Delete everything</button>
            <button type="button" className={btnLine} onClick={closePanel}>Cancel</button>
          </div>
        </div>
      )}

      <div className="mt-4 overflow-x-auto border-y border-hairline" data-lenis-prevent>
        <table className="w-full min-w-[1000px] text-sm">
          <thead className="border-b border-hairline">
            <tr>
              <th className={`${th} w-10`}>
                <input type="checkbox" aria-label="Select all shown pieces" checked={allVisibleSelected} onChange={toggleAll} className="size-4 accent-[var(--color-cognac)]" />
              </th>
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
              <th className={`${th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {visible.map((p) => {
              const s = stockState(p);
              return (
                <tr key={p.id} className={`transition-colors hover:bg-stone/30 ${p.isActive ? "" : "opacity-60"}`}>
                  <td className={td}>
                    <input type="checkbox" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={() => toggleOne(p.id)} className="size-4 accent-[var(--color-cognac)]" />
                  </td>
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
                  <td className={`${td} text-right`}>
                    {panel && typeof panel === "object" && panel.one === p.id ? (
                      <span className="inline-flex items-center gap-2 text-xs">
                        Delete?
                        <button type="button" className="text-cognac underline underline-offset-4" disabled={busy} onClick={() => deleteIds([p.id])}>Yes</button>
                        <button type="button" className="text-taupe underline underline-offset-4" onClick={closePanel}>No</button>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-3">
                        <Link href={`/admin/products/${p.id}`} aria-label={`Edit ${p.name}`} className="text-taupe hover:text-cognac"><Pencil className="size-4" strokeWidth={1.25} /></Link>
                        <button type="button" aria-label={`Delete ${p.name}`} className="text-taupe hover:text-cognac" onClick={() => setPanel({ one: p.id })}><Trash2 className="size-4" strokeWidth={1.25} /></button>
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-16 text-center text-sm text-taupe">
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
