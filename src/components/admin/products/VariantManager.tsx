"use client";

import { Minus, Plus, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { btnLine, field, labelText } from "@/components/admin/ui";
import { Swatch } from "@/components/ui/atoms";
import { COLOR_SWATCH } from "@/lib/categories";
import { LOW_STOCK } from "@/lib/admin/constants";

export interface VariantRow {
  /** Stable client key */
  key: string;
  id: string | null;
  color: string;
  size: string;
  sku: string;
  stock: number;
}

export const SIZE_PRESETS: Record<string, string[]> = {
  BELTS: ["30", "32", "34", "36", "38", "40", "42"],
  WALLETS: ["One Size"],
  BAGS: ["One Size"],
  JACKETS: ["XS", "S", "M", "L", "XL", "XXL"],
  SHOES: ["7", "8", "9", "10", "11", "12"],
  SANDALS: ["7", "8", "9", "10", "11", "12"],
};

const PALETTE = Object.keys(COLOR_SWATCH);

const colorCode = (c: string) =>
  c
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/gi, ""))
    .join("")
    .slice(0, 3)
    .toUpperCase() || "CLR";

export function variantSku(base: string, color: string, size: string) {
  const s = size.replace(/\s+/g, "").toUpperCase() || "OS";
  return `${base || "HT"}-${colorCode(color)}-${s}`.replace(/[^A-Z0-9-]/gi, "").toUpperCase();
}

let seq = 0;
export const newKey = () => `v${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Color × size × stock grid with a combination generator. */
export default function VariantManager({
  rows,
  onChange,
  baseSku,
  category,
}: {
  rows: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
  baseSku: string;
  category: string;
}) {
  const presetSizes = SIZE_PRESETS[category] ?? ["One Size"];
  const [genColors, setGenColors] = useState<string[]>([]);
  const [genSizes, setGenSizes] = useState<string[]>(presetSizes);
  const [genStock, setGenStock] = useState(5);
  const [showGen, setShowGen] = useState(rows.length === 0);

  const total = rows.reduce((n, r) => n + (Number.isFinite(r.stock) ? r.stock : 0), 0);
  const dupes = new Set<string>();
  const seen = new Set<string>();
  for (const r of rows) {
    const k = `${r.color.trim().toLowerCase()}|${r.size.trim().toLowerCase()}`;
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }

  const update = (key: string, patch: Partial<VariantRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  /** Color/size edits keep the SKU in sync while it is blank or still the generated one. */
  const updateCombo = (r: VariantRow, patch: { color?: string; size?: string }) => {
    const next = { ...r, ...patch };
    const auto = !r.sku || r.sku === variantSku(baseSku, r.color, r.size || "One Size");
    update(r.key, auto ? { ...patch, sku: variantSku(baseSku, next.color, next.size || "One Size") } : patch);
  };

  function generate() {
    const existing = new Set(rows.map((r) => `${r.color.toLowerCase()}|${r.size.toLowerCase()}`));
    const added: VariantRow[] = [];
    for (const color of genColors) {
      for (const size of genSizes) {
        if (existing.has(`${color.toLowerCase()}|${size.toLowerCase()}`)) continue;
        added.push({ key: newKey(), id: null, color, size, sku: variantSku(baseSku, color, size), stock: genStock });
      }
    }
    onChange([...rows, ...added]);
    setShowGen(false);
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-taupe">
          <span className="text-ink tabular-nums">{rows.length}</span> variants ·{" "}
          <span className="text-ink tabular-nums">{total}</span> units in stock
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShowGen((s) => !s)} className={btnLine}>
            <Wand2 className="size-3.5" strokeWidth={1.5} /> Generate combinations
          </button>
          <button
            type="button"
            onClick={() =>
              onChange([
                ...rows,
                {
                  key: newKey(),
                  id: null,
                  color: rows.at(-1)?.color ?? "Cognac",
                  size: "",
                  sku: "",
                  stock: 0,
                },
              ])
            }
            className={btnLine}
          >
            <Plus className="size-3.5" strokeWidth={1.5} /> Add row
          </button>
        </div>
      </div>

      {showGen && (
        <div className="mt-4 border border-hairline bg-cream p-5">
          <div className="grid gap-5 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <div>
              <span className={labelText}>Colors</span>
              <div className="flex flex-wrap gap-2">
                {PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={genColors.includes(c)}
                    onClick={() => setGenColors((l) => toggle(l, c))}
                    className={`inline-flex items-center gap-2 border px-3 py-1.5 text-xs transition-colors ${
                      genColors.includes(c) ? "border-ink bg-ink text-canvas" : "border-hairline text-ink hover:border-cognac"
                    }`}
                  >
                    <Swatch color={c} size={10} /> {c}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={labelText}>Sizes</span>
              <div className="flex flex-wrap gap-2">
                {presetSizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={genSizes.includes(s)}
                    onClick={() => setGenSizes((l) => toggle(l, s))}
                    className={`min-w-10 border px-2.5 py-1.5 text-xs transition-colors ${
                      genSizes.includes(s) ? "border-ink bg-ink text-canvas" : "border-hairline text-ink hover:border-cognac"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-end gap-3">
              <label>
                <span className={labelText}>Stock each</span>
                <input type="number" min={0} value={genStock} onChange={(e) => setGenStock(Math.max(0, Math.floor(Number(e.target.value) || 0)))} className={`${field} w-24!`} />
              </label>
              <button type="button" onClick={generate} disabled={!genColors.length || !genSizes.length} className={btnLine}>
                Add {genColors.length * genSizes.length || ""}
              </button>
            </div>
          </div>
          <p className="mt-3 text-xs text-taupe">Combinations that already exist are skipped. Custom colors can be typed into any row.</p>
        </div>
      )}

      <datalist id="variant-colors">
        {PALETTE.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <datalist id="variant-sizes">
        {presetSizes.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="mt-4 overflow-x-auto border-y border-hairline" data-lenis-prevent>
        <table className="w-full min-w-[660px] text-sm">
          <thead className="border-b border-hairline">
            <tr className="text-left font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
              <th className="px-2 py-3 font-normal">Color</th>
              <th className="px-2 py-3 font-normal">Size</th>
              <th className="px-2 py-3 font-normal">SKU</th>
              <th className="px-2 py-3 font-normal">Stock</th>
              <th className="px-3 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline">
            {rows.map((r) => {
              const dup = dupes.has(`${r.color.trim().toLowerCase()}|${r.size.trim().toLowerCase()}`);
              return (
                <tr key={r.key} className={dup ? "bg-cognac/5" : ""}>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <Swatch color={r.color} size={12} />
                      <input
                        list="variant-colors"
                        value={r.color}
                        onChange={(e) => updateCombo(r, { color: e.target.value })}
                        aria-label="Color"
                        className={`${field} w-32! py-2`}
                      />
                    </div>
                  </td>
                  <td className="px-2 py-2">
                    <input
                      list="variant-sizes"
                      value={r.size}
                      onChange={(e) => updateCombo(r, { size: e.target.value })}
                      aria-label="Size"
                      placeholder="One Size"
                      className={`${field} w-28! py-2`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <input
                      value={r.sku}
                      onChange={(e) => update(r.key, { sku: e.target.value.toUpperCase() })}
                      aria-label="Variant SKU"
                      className={`${field} w-48! py-2 font-display text-[11px] tracking-[0.06em]`}
                    />
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex items-center">
                      <button
                        type="button"
                        aria-label="Decrease stock"
                        onClick={() => update(r.key, { stock: Math.max(0, r.stock - 1) })}
                        className="grid size-8 place-items-center border border-hairline text-taupe hover:text-cognac"
                      >
                        <Minus className="size-3" strokeWidth={1.5} />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={r.stock}
                        onChange={(e) => update(r.key, { stock: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                        aria-label="Stock"
                        className="h-8 w-12 border-y border-hairline bg-cream text-center text-sm tabular-nums focus:border-cognac focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Increase stock"
                        onClick={() => update(r.key, { stock: r.stock + 1 })}
                        className="grid size-8 place-items-center border border-hairline text-taupe hover:text-cognac"
                      >
                        <Plus className="size-3" strokeWidth={1.5} />
                      </button>
                      <span className={`ml-2 w-9 font-display text-[9px] uppercase tracking-[0.2em] ${r.stock === 0 ? "text-cognac" : r.stock <= LOW_STOCK ? "text-ink" : "text-taupe/0"}`}>
                        {r.stock === 0 ? "Out" : r.stock <= LOW_STOCK ? "Low" : "·"}
                      </span>
                    </div>
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      aria-label={`Remove ${r.color} ${r.size}`}
                      onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                      className="grid size-8 place-items-center text-taupe hover:text-cognac"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.25} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-10 text-center text-sm text-taupe">
                  No variants yet — generate color × size combinations or add a row.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {dupes.size > 0 && <p className="mt-2 text-xs text-cognac">Highlighted rows repeat the same color and size.</p>}
    </div>
  );
}
