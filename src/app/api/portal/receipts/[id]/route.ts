import { PortalError } from "@/lib/portal/core";
import { loadReceipt } from "@/lib/portal/finance";
import { currentActor } from "@/lib/portal/session";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const money = (c: number, cur: string) => new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(c / 100);

/** Printable receipt for one recorded payment. Visible to finance staff and the venture's own founders only. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return new Response("Not found", { status: 404 });
  try {
    const r = await loadReceipt(actor, (await params).id);
    const mark = r.method === "TEST" || r.isDemo ? "TEST / DEMO RECORD — not a tax document and no money moved" : "Manual payment record";
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Receipt ${esc(r.receiptNumber)}</title>
<style>body{font:15px/1.5 Georgia,serif;color:#1a1817;background:#f7f5f0;margin:0;padding:40px}main{max-width:560px;margin:auto;background:#faf9f6;border:1px solid #dfdad2;padding:40px}h1{font-weight:300;font-size:34px;margin:0 0 4px}small{letter-spacing:.2em;text-transform:uppercase;color:#6b655e;font:10px sans-serif}dl{display:grid;grid-template-columns:150px 1fr;gap:8px 16px;margin:24px 0}dt{color:#6b655e}dd{margin:0}p.mark{border:1px solid #b89352;padding:8px 12px;font:11px sans-serif;letter-spacing:.08em}@media print{body{background:#fff;padding:0}}</style>
<main><small>Hittica Partners</small><h1>Receipt ${esc(r.receiptNumber)}</h1><p class="mark">${esc(mark)}</p>
<dl><dt>Venture</dt><dd>${esc(r.ventureName)}</dd><dt>Invoice</dt><dd>${esc(r.invoice.number)}</dd><dt>Amount</dt><dd><strong>${esc(money(r.amountCents, r.currency))}</strong></dd><dt>Method</dt><dd>${esc(r.method)}</dd>${r.reference ? `<dt>Reference</dt><dd>${esc(r.reference)}</dd>` : ""}<dt>Received</dt><dd>${esc(r.receivedAt.toISOString().slice(0, 10))}</dd><dt>Invoice balance</dt><dd>${esc(money(r.invoice.totalCents - r.invoice.paidCents, r.currency))} remaining of ${esc(money(r.invoice.totalCents, r.currency))}</dd></dl></main></html>`;
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (e) {
    if (e instanceof PortalError) return new Response("Not found", { status: 404 });
    throw e;
  }
}
