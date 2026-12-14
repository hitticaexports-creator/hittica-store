import "server-only";
import { prisma } from "@/lib/prisma";
import { PortalError, audit, requireAccess, type Actor } from "@/lib/portal/core";

/*
 * Sales, ad and social figures come from validated CSV uploads, manual entry, or (sales only, one pilot venture) the read-only Shopify sync. Each batch is all-or-nothing:
 * if any row is invalid nothing is stored and every problem is reported with its row number.
 */

export const KINDS = {
  SALES: { label: "Sales", columns: ["date", "channel", "orders", "revenue"], money: ["revenue"] as string[] },
  ADS: { label: "Ads", columns: ["date", "channel", "spend", "impressions", "clicks"], money: ["spend"] as string[] },
  SOCIAL: { label: "Social", columns: ["date", "channel", "followers", "reach", "engagements"], money: [] as string[] },
} as const;
export type Kind = keyof typeof KINDS;

const MAX_ROWS = 2000;
export const MAX_CSV_BYTES = 512 * 1024;
const CHANNEL = /^[a-z0-9][a-z0-9 _-]{0,29}$/;

/** Minimal RFC-4180 CSV reader (quotes, escaped quotes, CRLF). */
export function parseCsv(src: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const s = src.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); if (row.some((x) => x.trim())) rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

export type RowError = { row: number; message: string };
type Point = { date: Date; channel: string; metric: string; value: number };

const toCents = (v: string) => {
  const m = /^\$?(\d{1,9})(?:\.(\d{1,2}))?$/.exec(v.replace(/,/g, "").trim());
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0) : null;
};

/** Validates records (CSV rows or manual entries) into points. `firstRow` is the spreadsheet row number of records[0]. */
export function validateRecords(kind: Kind, records: Record<string, string>[], firstRow = 2) {
  const spec = KINDS[kind];
  const errors: RowError[] = [];
  const points: Point[] = [];
  const seen = new Set<string>();
  const today = Date.now() + 86_400_000;
  records.forEach((rec, i) => {
    const row = firstRow + i;
    const bad = (message: string) => errors.push({ row, message });
    const date = /^\d{4}-\d{2}-\d{2}$/.test(rec.date ?? "") ? new Date(`${rec.date}T00:00:00Z`) : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== rec.date) return bad("date must be YYYY-MM-DD");
    if (date.getTime() > today) return bad("date is in the future");
    const channel = (rec.channel ?? "").trim().toLowerCase();
    if (!CHANNEL.test(channel)) return bad("channel must be 1–30 letters, numbers, spaces, - or _");
    const key = `${rec.date}|${channel}`;
    if (seen.has(key)) return bad(`duplicate row for ${rec.date} / ${channel}`);
    seen.add(key);
    const rowPoints: Point[] = [];
    for (const col of spec.columns.slice(2)) {
      const raw = (rec[col] ?? "").trim();
      const money = spec.money.includes(col);
      const v = money ? toCents(raw) : /^\d{1,9}$/.test(raw) ? Number(raw) : null;
      if (v === null) return bad(`${col} must be ${money ? "an amount like 120.50" : "a whole number"}`);
      rowPoints.push({ date, channel, metric: money ? `${col}_cents` : col, value: v });
    }
    if (kind === "ADS" && rowPoints.find((p) => p.metric === "clicks")!.value > rowPoints.find((p) => p.metric === "impressions")!.value) return bad("clicks cannot exceed impressions");
    points.push(...rowPoints);
  });
  return { points, errors };
}

export function validateCsv(kind: Kind, csv: string) {
  if (Buffer.byteLength(csv) > MAX_CSV_BYTES) return { points: [], errors: [{ row: 0, message: "File is larger than 512 KB." }] };
  const rows = parseCsv(csv);
  if (rows.length < 2) return { points: [], errors: [{ row: 0, message: "The file needs a header row and at least one data row." }] };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const missing = KINDS[kind].columns.filter((c) => !header.includes(c));
  if (missing.length) return { points: [], errors: [{ row: 1, message: `Missing column(s): ${missing.join(", ")}` }] };
  if (rows.length - 1 > MAX_ROWS) return { points: [], errors: [{ row: 0, message: `More than ${MAX_ROWS} rows.` }] };
  const recs = rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
  return validateRecords(kind, recs);
}

/** Stores a validated batch. A later upload for the same day/channel/metric supersedes the earlier value. */
export async function importMetrics(actor: Actor, ventureId: string, kind: Kind, source: "CSV" | "MANUAL" | "SHOPIFY", input: { csv?: string; records?: Record<string, string>[]; fileName?: string }) {
  await requireAccess(actor, ventureId);
  if (!(kind in KINDS)) throw new PortalError("Unknown data type.");
  const { points, errors } = input.csv !== undefined ? validateCsv(kind, input.csv) : validateRecords(kind, input.records ?? [], 1);
  if (errors.length) return { ok: false as const, errors: errors.slice(0, 25), total: errors.length };
  if (!points.length) throw new PortalError("Nothing to import.");
  const v = await prisma.venture.findUniqueOrThrow({ where: { id: ventureId }, select: { isDemo: true } });
  const batch = await prisma.$transaction(async (tx) => {
    const b = await tx.importBatch.create({ data: { ventureId, kind, source, fileName: input.fileName?.slice(0, 120) || null, rowCount: points.length / (KINDS[kind].columns.length - 2), isDemo: v.isDemo, createdById: actor.id } });
    for (const p of points) await tx.metricPoint.deleteMany({ where: { ventureId, kind, date: p.date, channel: p.channel, metric: p.metric } });
    await tx.metricPoint.createMany({ data: points.map((p) => ({ ...p, ventureId, batchId: b.id, kind })) });
    await audit(tx, { actor, ventureId, action: "analytics.imported", entityType: "ImportBatch", entityId: b.id, meta: { kind, source, rows: b.rowCount } });
    return b;
  });
  return { ok: true as const, batchId: batch.id, rows: batch.rowCount };
}

export type AnalyticsFilter = { kind: Kind; channel?: string; from?: string; to?: string };

export async function loadAnalytics(actor: Actor, ventureId: string, f: AnalyticsFilter) {
  await requireAccess(actor, ventureId);
  const date = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : undefined);
  const gte = date(f.from), lte = date(f.to);
  const where = { ventureId, kind: f.kind, ...(f.channel ? { channel: f.channel } : {}), ...(gte || lte ? { date: { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) } } : {}) };
  const [points, channels, batches] = await Promise.all([
    prisma.metricPoint.findMany({ where, orderBy: { date: "asc" }, select: { date: true, channel: true, metric: true, value: true } }),
    prisma.metricPoint.findMany({ where: { ventureId, kind: f.kind }, distinct: ["channel"], select: { channel: true } }),
    prisma.importBatch.findMany({ where: { ventureId, kind: f.kind }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, source: true, fileName: true, rowCount: true, createdAt: true, isDemo: true } }),
  ]);
  const totals: Record<string, number> = {};
  const byDay = new Map<string, Record<string, number>>();
  for (const p of points) {
    totals[p.metric] = (totals[p.metric] ?? 0) + p.value;
    const d = p.date.toISOString().slice(0, 10);
    const r = byDay.get(d) ?? {};
    r[p.metric] = (r[p.metric] ?? 0) + p.value;
    byDay.set(d, r);
  }
  const last = batches[0];
  return {
    totals,
    days: [...byDay.entries()].map(([date, m]) => ({ date, ...m })),
    channels: channels.map((c) => c.channel).sort(),
    batches,
    /** What the UI shows as the source badge: where the numbers came from and when they were last loaded. Never "connected". */
    source: last ? { label: last.source === "CSV" ? "CSV import" : last.source === "SHOPIFY" ? "Shopify sync (read-only; sales analytics, not cash receipts)" : "Manual entry", updatedAt: last.createdAt, demo: last.isDemo } : null,
  };
}
