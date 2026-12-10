/*
 * Bulk inventory rules for the product editor (client-safe, no React).
 *   - blank quantity → no update
 *   - explicit 0      → out of stock
 *   - anything else must be a whole number 0–100,000
 * Paste lines are "SKU, quantity" (tab, comma, semicolon or spaces between).
 */

export const MAX_QTY = 100_000;

export interface StockRow {
  /** Stable client key */
  key: string;
  sku: string;
  color: string;
  size: string;
  stock: number;
}

export interface StockChange {
  key: string;
  sku: string;
  color: string;
  size: string;
  from: number;
  to: number;
}

export interface PasteIssue {
  line: number;
  text: string;
  reason: string;
}

export interface StockPlan {
  changes: StockChange[];
  /** Lines/rows left untouched because the quantity was blank */
  skipped: PasteIssue[];
  errors: PasteIssue[];
  totalBefore: number;
  totalAfter: number;
}

/** "" → null (no update); "0" → 0; "12" → 12; anything else → Error. */
export function parseQty(raw: string): number | null {
  const v = raw.trim();
  if (v === "") return null;
  if (!/^\d+$/.test(v)) throw new Error(`"${v}" is not a whole number`);
  const n = Number(v);
  if (n > MAX_QTY) throw new Error(`${n} is above the ${MAX_QTY.toLocaleString("en-US")} limit`);
  return n;
}

function total(rows: StockRow[], changes: StockChange[]) {
  const next = new Map(changes.map((c) => [c.key, c.to]));
  return {
    totalBefore: rows.reduce((n, r) => n + r.stock, 0),
    totalAfter: rows.reduce((n, r) => n + (next.get(r.key) ?? r.stock), 0),
  };
}

const change = (r: StockRow, to: number): StockChange => ({ key: r.key, sku: r.sku, color: r.color, size: r.size, from: r.stock, to });

/** One quantity for every row in scope (all, one color, or selected keys). */
export function planSetAll(rows: StockRow[], target: StockRow[], rawQty: string): StockPlan {
  let qty: number | null;
  try {
    qty = parseQty(rawQty);
  } catch (err) {
    return { changes: [], skipped: [], errors: [{ line: 0, text: rawQty, reason: (err as Error).message }], ...total(rows, []) };
  }
  if (qty === null) {
    return { changes: [], skipped: [{ line: 0, text: "", reason: "Quantity is blank — nothing will change" }], errors: [], ...total(rows, []) };
  }
  const changes = target.filter((r) => r.stock !== qty).map((r) => change(r, qty));
  return { changes, skipped: [], errors: [], ...total(rows, changes) };
}

/** Different quantities by variant SKU, one per line. */
export function planPasteBySku(rows: StockRow[], text: string): StockPlan {
  const bySku = new Map(rows.map((r) => [r.sku.toUpperCase(), r]));
  const parsed: { line: number; text: string; sku: string; qty: string }[] = [];
  const errors: PasteIssue[] = [];
  const skipped: PasteIssue[] = [];

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1;
    const t = raw.trim();
    if (!t) return;
    const m = /^([A-Za-z0-9][A-Za-z0-9-]*)(?:\s*[\t,;]\s*|\s+)?(.*)$/.exec(t);
    if (!m) {
      errors.push({ line, text: t, reason: "Expected: SKU, quantity" });
      return;
    }
    if (/^(sku|variant)/i.test(m[1]) && /qty|quantity|stock/i.test(m[2])) return; // header row
    parsed.push({ line, text: t, sku: m[1].toUpperCase(), qty: m[2].trim() });
  });

  const counts = new Map<string, number>();
  for (const p of parsed) counts.set(p.sku, (counts.get(p.sku) ?? 0) + 1);

  const changes: StockChange[] = [];
  for (const p of parsed) {
    if ((counts.get(p.sku) ?? 0) > 1) {
      errors.push({ line: p.line, text: p.text, reason: `SKU ${p.sku} appears ${counts.get(p.sku)} times — fix the duplicate` });
      continue;
    }
    const row = bySku.get(p.sku);
    if (!row) {
      errors.push({ line: p.line, text: p.text, reason: `No variant with SKU ${p.sku} on this product` });
      continue;
    }
    let qty: number | null;
    try {
      qty = parseQty(p.qty);
    } catch (err) {
      errors.push({ line: p.line, text: p.text, reason: (err as Error).message });
      continue;
    }
    if (qty === null) {
      skipped.push({ line: p.line, text: p.text, reason: "Blank quantity — no update" });
      continue;
    }
    if (qty !== row.stock) changes.push(change(row, qty));
  }
  return { changes, skipped, errors, ...total(rows, changes) };
}

/** Apply a plan's changes to rows (returns new array; untouched rows keep identity). */
export function applyPlan<T extends StockRow>(rows: T[], plan: StockPlan): T[] {
  const next = new Map(plan.changes.map((c) => [c.key, c.to]));
  return rows.map((r) => (next.has(r.key) ? { ...r, stock: next.get(r.key)! } : r));
}
