"use client";

import { ChevronDown, ClipboardPaste, Layers, Minus, Plus, Trash2, Wand2 } from "lucide-react";
import { useMemo, useState } from "react";
import { btnInk, btnLine, field, labelText } from "@/components/admin/ui";
import { Swatch } from "@/components/ui/atoms";
import { COLOR_SWATCH } from "@/lib/categories";
import { LOW_STOCK } from "@/lib/admin/constants";
import { applyPlan, parseQty, planPasteBySku, planSetAll, type StockPlan } from "@/lib/admin/stock-bulk";
import { normalizeHex, swatchHex } from "@/lib/swatch";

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

type Scope = { kind: "all" } | { kind: "color"; color: string } | { kind: "selected" };
type Panel = null | { mode: "set"; scope: Scope; qty: string; plan: StockPlan | null } | { mode: "paste"; text: string; plan: StockPlan | null };

/** Before/after review of a bulk stock change; nothing changes until "Apply". */
function PlanReview({ plan, onApply, onCancel }: { plan: StockPlan; onApply: () => void; onCancel: () => void }) {
  const issues = [...plan.errors.map((e) => ({ ...e, error: true })), ...plan.skipped.map((s) => ({ ...s, error: false }))];
  return (
    <div className="mt-4 border-t border-hairline pt-4" role="region" aria-label="Stock change preview">
      <p className="text-sm">
        <span className="text-ink tabular-nums">{plan.changes.length}</span> variant{plan.changes.length === 1 ? "" : "s"} will change · total stock{" "}
        <span className="tabular-nums text-ink">{plan.totalBefore}</span> → <span className="tabular-nums text-cognac">{plan.totalAfter}</span>
      </p>
      {plan.changes.length > 0 && (
        <ul className="mt-3 max-h-48 divide-y divide-hairline overflow-y-auto border-y border-hairline text-xs" data-lenis-prevent>
          {plan.changes.map((c) => (
            <li key={c.key} className="flex items-center justify-between gap-4 py-1.5">
              <span className="min-w-0 truncate">
                <span className="font-display tracking-[0.06em] text-taupe">{c.sku}</span> · {c.color} · {c.size}
              </span>
              <span className="shrink-0 tabular-nums">
                {c.from} → <span className={c.to === 0 ? "text-cognac" : "text-ink"}>{c.to === 0 ? "0 (out of stock)" : c.to}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {issues.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {issues.map((i) => (
            <li key={`${i.line}-${i.reason}`} className={i.error ? "text-cognac" : "text-taupe"}>
              {i.line > 0 && <span className="font-display tracking-[0.12em]">Line {i.line}: </span>}
              {i.text && <span className="text-ink/70">{i.text} — </span>}
              {i.reason}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={onApply} disabled={!plan.changes.length} className={btnInk}>
          Apply to {plan.changes.length} variant{plan.changes.length === 1 ? "" : "s"}
        </button>
        <button type="button" onClick={onCancel} className={btnLine}>
          Cancel
        </button>
      </div>
      {plan.errors.length > 0 && plan.changes.length > 0 && (
        <p className="mt-2 text-xs text-taupe">Only the valid lines above are applied; fix the reported lines and paste them again.</p>
      )}
      <p className="mt-2 text-xs text-taupe">Applied changes are saved with the rest of the product when you press Save changes.</p>
    </div>
  );
}

function SwatchEditor({ color, value, onChange }: { color: string; value: string | undefined; onChange: (hex: string | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value ?? "";
  const valid = shown === "" || normalizeHex(shown) !== null;
  const preview = normalizeHex(shown) ?? swatchHex(color);
  return (
    <span className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
      <input
        type="color"
        aria-label={`${color} swatch color`}
        value={preview.toLowerCase()}
        onChange={(e) => {
          setDraft(null);
          onChange(normalizeHex(e.target.value));
        }}
        className="h-7 w-9 cursor-pointer border border-hairline bg-cream p-0.5"
      />
      <input
        aria-label={`${color} swatch hex`}
        value={shown}
        placeholder="#A36A3A"
        spellCheck={false}
        onChange={(e) => {
          setDraft(e.target.value);
          const hex = normalizeHex(e.target.value);
          if (hex) onChange(hex);
          else if (!e.target.value.trim()) onChange(null);
        }}
        onBlur={() => setDraft(null)}
        className={`${field} w-24! py-1.5 font-display text-[11px] tracking-[0.06em] ${valid ? "" : "border-cognac!"}`}
      />
      {!valid && <span className="text-[11px] text-cognac">Use #RRGGBB</span>}
    </span>
  );
}

/** Variants grouped by color: swatch, bulk stock (all / color / selected), paste by SKU, per-row edits. */
export default function VariantManager({
  rows,
  onChange,
  baseSku,
  category,
  swatches,
  onSwatchesChange,
  defaultColor,
}: {
  rows: VariantRow[];
  onChange: (rows: VariantRow[]) => void;
  baseSku: string;
  category: string;
  swatches: Record<string, string>;
  onSwatchesChange: (next: Record<string, string>) => void;
  defaultColor?: string | null;
}) {
  const presetSizes = SIZE_PRESETS[category] ?? ["One Size"];
  const [genColors, setGenColors] = useState<string[]>([]);
  const [genSizes, setGenSizes] = useState<string[]>(presetSizes);
  const [genStock, setGenStock] = useState(5);
  const [showGen, setShowGen] = useState(rows.length === 0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(() => new Set(rows.length <= 24 ? rows.map((r) => r.color) : []));
  const [panel, setPanel] = useState<Panel>(null);

  const total = rows.reduce((n, r) => n + (Number.isFinite(r.stock) ? r.stock : 0), 0);
  const dupes = new Set<string>();
  const seen = new Set<string>();
  for (const r of rows) {
    const k = `${r.color.trim().toLowerCase()}|${r.size.trim().toLowerCase()}`;
    if (seen.has(k)) dupes.add(k);
    seen.add(k);
  }

  // Colors in display order: the product's default color first, then first appearance.
  const groups = useMemo(() => {
    const order: string[] = [];
    for (const r of rows) if (!order.includes(r.color)) order.push(r.color);
    if (defaultColor && order.includes(defaultColor)) order.sort((a, b) => Number(b === defaultColor) - Number(a === defaultColor));
    return order.map((color) => ({ color, rows: rows.filter((r) => r.color === color) }));
  }, [rows, defaultColor]);

  const update = (key: string, patch: Partial<VariantRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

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
    setOpen((o) => new Set([...o, ...genColors]));
    setShowGen(false);
  }

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const targetRows = (scope: Scope) =>
    scope.kind === "all" ? rows : scope.kind === "color" ? rows.filter((r) => r.color === scope.color) : rows.filter((r) => selected.has(r.key));

  function setSwatch(color: string, hex: string | null) {
    const next = { ...swatches };
    if (hex) next[color] = hex;
    else delete next[color];
    onSwatchesChange(next);
  }

  function apply(plan: StockPlan) {
    onChange(applyPlan(rows, plan));
    setPanel(null);
  }

  const selectedCount = rows.filter((r) => selected.has(r.key)).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-taupe">
          <span className="text-ink tabular-nums">{rows.length}</span> variants in <span className="text-ink tabular-nums">{groups.length}</span>{" "}
          color{groups.length === 1 ? "" : "s"} · <span className="text-ink tabular-nums">{total}</span> units in stock
          {selectedCount > 0 && (
            <>
              {" "}
              · <span className="text-cognac tabular-nums">{selectedCount}</span> selected
            </>
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPanel({ mode: "set", scope: selectedCount ? { kind: "selected" } : { kind: "all" }, qty: "", plan: null })} className={btnLine}>
            <Layers className="size-3.5" strokeWidth={1.5} /> Set stock
          </button>
          <button type="button" onClick={() => setPanel({ mode: "paste", text: "", plan: null })} className={btnLine}>
            <ClipboardPaste className="size-3.5" strokeWidth={1.5} /> Paste quantities
          </button>
          <button type="button" onClick={() => setShowGen((s) => !s)} className={btnLine}>
            <Wand2 className="size-3.5" strokeWidth={1.5} /> Generate combinations
          </button>
          <button
            type="button"
            onClick={() => onChange([...rows, { key: newKey(), id: null, color: rows.at(-1)?.color ?? "Cognac", size: "", sku: "", stock: 0 }])}
            className={btnLine}
          >
            <Plus className="size-3.5" strokeWidth={1.5} /> Add row
          </button>
        </div>
      </div>

      {panel?.mode === "set" && (
        <div className="mt-4 border border-hairline bg-cream p-5">
          <p className={labelText}>Set one quantity</p>
          <div className="flex flex-wrap items-end gap-3">
            <label>
              <span className={labelText}>Apply to</span>
              <select
                value={panel.scope.kind === "color" ? `color:${panel.scope.color}` : panel.scope.kind}
                onChange={(e) => {
                  const v = e.target.value;
                  const scope: Scope = v === "all" ? { kind: "all" } : v === "selected" ? { kind: "selected" } : { kind: "color", color: v.slice(6) };
                  setPanel({ ...panel, scope, plan: null });
                }}
                className={`${field} w-auto!`}
              >
                <option value="all">All variants ({rows.length})</option>
                {groups.map((g) => (
                  <option key={g.color} value={`color:${g.color}`}>
                    {g.color} ({g.rows.length})
                  </option>
                ))}
                <option value="selected" disabled={!selectedCount}>
                  Selected rows ({selectedCount})
                </option>
              </select>
            </label>
            <label>
              <span className={labelText}>Quantity</span>
              <input
                inputMode="numeric"
                value={panel.qty}
                onChange={(e) => setPanel({ ...panel, qty: e.target.value, plan: null })}
                placeholder="e.g. 5"
                className={`${field} w-28!`}
              />
            </label>
            <button type="button" onClick={() => setPanel({ ...panel, plan: planSetAll(rows, targetRows(panel.scope), panel.qty) })} className={btnLine}>
              Preview
            </button>
          </div>
          <p className="mt-2 text-xs text-taupe">Blank changes nothing. 0 marks the variants out of stock.</p>
          {panel.plan && <PlanReview plan={panel.plan} onApply={() => apply(panel.plan!)} onCancel={() => setPanel(null)} />}
        </div>
      )}

      {panel?.mode === "paste" && (
        <div className="mt-4 border border-hairline bg-cream p-5">
          <label className="block">
            <span className={labelText}>Paste quantities — one line per variant: SKU, quantity</span>
            <textarea
              rows={6}
              value={panel.text}
              onChange={(e) => setPanel({ ...panel, text: e.target.value, plan: null })}
              placeholder={`${rows[0]?.sku ?? "HT-BLT-SAD-001-32"}\t5\n${rows[1]?.sku ?? "HT-BLT-SAD-001-34"}\t0`}
              spellCheck={false}
              className={`${field} resize-y font-display text-[12px] tracking-[0.04em]`}
            />
          </label>
          <p className="mt-2 text-xs text-taupe">Copy two columns from a spreadsheet. A blank quantity is skipped; 0 means out of stock. Unknown or repeated SKUs are reported and not applied.</p>
          <div className="mt-3">
            <button type="button" onClick={() => setPanel({ ...panel, plan: planPasteBySku(rows, panel.text) })} disabled={!panel.text.trim()} className={btnLine}>
              Preview
            </button>
          </div>
          {panel.plan && <PlanReview plan={panel.plan} onApply={() => apply(panel.plan!)} onCancel={() => setPanel(null)} />}
        </div>
      )}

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

      <div className="mt-4 divide-y divide-hairline border-y border-hairline">
        {groups.map(({ color, rows: groupRows }) => {
          const isOpen = open.has(color);
          const units = groupRows.reduce((n, r) => n + r.stock, 0);
          const out = groupRows.filter((r) => r.stock === 0).length;
          const groupSelected = groupRows.filter((r) => selected.has(r.key)).length;
          return (
            <section key={color} aria-label={`${color} variants`}>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <input
                  type="checkbox"
                  aria-label={`Select all ${color} variants`}
                  checked={groupSelected === groupRows.length && groupRows.length > 0}
                  ref={(el) => {
                    if (el) el.indeterminate = groupSelected > 0 && groupSelected < groupRows.length;
                  }}
                  onChange={(e) =>
                    setSelected((s) => {
                      const next = new Set(s);
                      for (const r of groupRows) {
                        if (e.target.checked) next.add(r.key);
                        else next.delete(r.key);
                      }
                      return next;
                    })
                  }
                  className="size-4 accent-[var(--ink)]"
                />
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpen((o) => {
                      const next = new Set(o);
                      if (next.has(color)) next.delete(color);
                      else next.add(color);
                      return next;
                    })
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <ChevronDown className={`size-4 shrink-0 text-taupe transition-transform ${isOpen ? "" : "-rotate-90"}`} strokeWidth={1.5} />
                  <Swatch color={color} hex={swatches[color]} size={18} />
                  <span className="truncate font-serif text-lg leading-none">{color || "(no color)"}</span>
                  <span className="shrink-0 text-xs text-taupe">
                    {groupRows.length} size{groupRows.length === 1 ? "" : "s"} · {units} units
                    {out > 0 && <span className="text-cognac"> · {out} out</span>}
                  </span>
                </button>
                {color && <SwatchEditor color={color} value={swatches[color]} onChange={(hex) => setSwatch(color, hex)} />}
                <button
                  type="button"
                  onClick={() => setPanel({ mode: "set", scope: { kind: "color", color }, qty: "", plan: null })}
                  className="font-display text-[10px] uppercase tracking-[0.24em] text-taupe hover:text-cognac"
                >
                  Set stock
                </button>
              </div>

              {isOpen && (
                <div className="overflow-x-auto pb-3" data-lenis-prevent>
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="text-left font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
                        <th className="w-8 px-2 py-2 font-normal" />
                        <th className="px-2 py-2 font-normal">Color</th>
                        <th className="px-2 py-2 font-normal">Size</th>
                        <th className="px-2 py-2 font-normal">SKU</th>
                        <th className="px-2 py-2 font-normal">Stock</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      {groupRows.map((r) => {
                        const dup = dupes.has(`${r.color.trim().toLowerCase()}|${r.size.trim().toLowerCase()}`);
                        return (
                          <tr key={r.key} className={dup ? "bg-cognac/5" : selected.has(r.key) ? "bg-stone/40" : ""}>
                            <td className="px-2 py-2">
                              <input
                                type="checkbox"
                                aria-label={`Select ${r.color} ${r.size}`}
                                checked={selected.has(r.key)}
                                onChange={(e) =>
                                  setSelected((s) => {
                                    const next = new Set(s);
                                    if (e.target.checked) next.add(r.key);
                                    else next.delete(r.key);
                                    return next;
                                  })
                                }
                                className="size-4 accent-[var(--ink)]"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input list="variant-colors" value={r.color} onChange={(e) => updateCombo(r, { color: e.target.value })} aria-label="Color" className={`${field} w-32! py-2`} />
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
                                  inputMode="numeric"
                                  value={r.stock}
                                  onChange={(e) => {
                                    try {
                                      const q = parseQty(e.target.value);
                                      update(r.key, { stock: q ?? 0 });
                                    } catch {
                                      /* keep the last valid value */
                                    }
                                  }}
                                  aria-label="Stock"
                                  className="h-8 w-14 border-y border-hairline bg-cream text-center text-sm tabular-nums focus:border-cognac focus:outline-none"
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
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          );
        })}
        {rows.length === 0 && <p className="px-3 py-10 text-center text-sm text-taupe">No variants yet — generate color × size combinations or add a row.</p>}
      </div>
      {dupes.size > 0 && <p className="mt-2 text-xs text-cognac">Highlighted rows repeat the same color and size.</p>}
    </div>
  );
}
