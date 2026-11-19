import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";
import { countryName } from "@/lib/countries";
import { formatMoney } from "@/lib/currency";
import type { EmailAddress } from "@/lib/email-templates";

/*
 * A4 billing invoice in the Warm Quiet Luxury palette, built with pdf-lib's
 * standard fonts (Times for display, Helvetica for UI) — no font files needed.
 */

export interface InvoiceData {
  orderNumber: string;
  createdAt: Date;
  customerName: string | null;
  email: string;
  address: EmailAddress;
  currency: string;
  subtotal: number;
  discount: number;
  couponCode: string | null;
  shipping: number;
  shippingMethod: string | null;
  tax: number;
  total: number;
  paymentStatus: string;
  paymentLabel: string;
  items: { name: string; sku: string | null; size: string | null; color: string | null; quantity: number; unitPrice: number }[];
}

const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const INK = hex("#1A1817");
const TAUPE = hex("#6B655E");
const COGNAC = hex("#9A5B25");
const BRASS = hex("#B89352");
const HAIRLINE = hex("#DFDAD2");
const STONE = hex("#EAE6DF");
const IVORY = hex("#F7F5F0");

/** Standard PDF fonts only cover WinAnsi; swap the few characters outside it. */
const safe = (s: string) =>
  s
    .replace(/−/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E -ÿ–—•€…]/g, "?");

const money = (minor: number, currency: string) => safe(formatMoney(minor, currency));

const A4 = { w: 595.28, h: 841.89 };
const M = 50;

export function invoiceFileName(orderNumber: string) {
  return `Hittica-Invoice-${orderNumber}.pdf`;
}

export async function renderInvoicePdf(d: InvoiceData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Hittica Invoice ${d.orderNumber}`);
  pdf.setAuthor("Hittica");
  pdf.setSubject(`Invoice for order ${d.orderNumber}`);
  pdf.setCreator("Hittica");
  pdf.setCreationDate(new Date());

  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let page = pdf.addPage([A4.w, A4.h]);
  const background = (p: PDFPage) => p.drawRectangle({ x: 0, y: 0, width: A4.w, height: A4.h, color: IVORY });
  background(page);

  const text = (p: PDFPage, s: string, x: number, y: number, font: PDFFont, size: number, color = INK, opts: { align?: "left" | "right"; spacing?: number } = {}) => {
    const str = safe(s);
    let w = font.widthOfTextAtSize(str, size);
    if (opts.spacing) w += opts.spacing * Math.max(0, str.length - 1);
    const dx = opts.align === "right" ? x - w : x;
    if (opts.spacing) {
      let cx = dx;
      for (const ch of str) {
        p.drawText(ch, { x: cx, y, size, font, color });
        cx += font.widthOfTextAtSize(ch, size) + opts.spacing;
      }
    } else p.drawText(str, { x: dx, y, size, font, color });
  };
  const label = (p: PDFPage, s: string, x: number, y: number, align: "left" | "right" = "left") =>
    text(p, s.toUpperCase(), x, y, sans, 7, TAUPE, { align, spacing: 1.6 });
  const hr = (p: PDFPage, y: number, color = HAIRLINE, thickness = 0.6) =>
    p.drawLine({ start: { x: M, y }, end: { x: A4.w - M, y }, thickness, color });

  /** Wrap a string into lines that fit `width`. */
  const wrap = (s: string, font: PDFFont, size: number, width: number) => {
    const words = safe(s).split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(next, size) > width && cur) {
        lines.push(cur);
        cur = w;
      } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  };

  /* ── Masthead ── */
  let y = A4.h - M - 28;
  text(page, "Hittica", M, y, serifItalic, 38);
  text(page, "WESTERN LUXURY LEATHER", M + 1, y - 18, sans, 7, COGNAC, { spacing: 2.2 });
  text(page, "Invoice", A4.w - M, y + 2, serif, 26, INK, { align: "right" });
  text(page, d.orderNumber, A4.w - M, y - 16, sansBold, 9, INK, { align: "right", spacing: 1.2 });
  y -= 36;
  hr(page, y, INK, 1);

  /* ── Meta strip ── */
  y -= 26;
  const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(d.createdAt);
  const cols = [M, M + 130, M + 260, M + 390];
  label(page, "Invoice date", cols[0], y);
  label(page, "Order number", cols[1], y);
  label(page, "Payment status", cols[2], y);
  label(page, "Currency", cols[3], y);
  y -= 15;
  text(page, date, cols[0], y, sans, 10);
  text(page, d.orderNumber, cols[1], y, sans, 10);
  text(page, d.paymentStatus.charAt(0) + d.paymentStatus.slice(1).toLowerCase(), cols[2], y, sansBold, 10, d.paymentStatus === "PAID" ? INK : COGNAC);
  text(page, d.currency, cols[3], y, sans, 10);

  /* ── Addresses ── */
  y -= 30;
  hr(page, y);
  y -= 22;
  const addr = d.address;
  const addrLines = [
    addr.name,
    [addr.line1, addr.line2].filter(Boolean).join(", "),
    [addr.city, addr.state].filter(Boolean).join(", ") + (addr.postalCode ? ` ${addr.postalCode}` : ""),
    addr.country ? countryName(addr.country) : "",
  ].filter((l): l is string => !!l && !!l.trim());
  const billLines = [d.customerName ?? addr.name ?? "", d.email, ...addrLines.slice(1)].filter(Boolean);
  label(page, "Billed to", M, y);
  label(page, "Shipped to", M + 200, y);
  label(page, "Payment method", M + 380, y);
  let ay = y - 15;
  for (const l of billLines) {
    text(page, l, M, ay, sans, 9.5);
    ay -= 13;
  }
  let sy = y - 15;
  for (const l of addrLines) {
    text(page, l, M + 200, sy, sans, 9.5);
    sy -= 13;
  }
  let py = y - 15;
  for (const l of wrap(d.paymentLabel, sans, 9.5, 115)) {
    text(page, l, M + 380, py, sans, 9.5);
    py -= 13;
  }
  if (d.shippingMethod) text(page, `${d.shippingMethod.charAt(0)}${d.shippingMethod.slice(1).toLowerCase()} delivery`, M + 380, py, sans, 9.5, TAUPE);
  y = Math.min(ay, sy, py) - 22;

  /* ── Items table ── */
  const X = { item: M, qty: A4.w - M - 175, unit: A4.w - M - 85, amount: A4.w - M };
  const header = (p: PDFPage, yy: number) => {
    p.drawRectangle({ x: M, y: yy - 8, width: A4.w - 2 * M, height: 24, color: STONE });
    label(p, "Item", X.item + 10, yy);
    label(p, "Qty", X.qty, yy, "right");
    label(p, "Unit price", X.unit, yy, "right");
    label(p, "Amount", X.amount - 10, yy, "right");
    return yy - 28;
  };
  y = header(page, y);

  for (const it of d.items) {
    const nameLines = wrap(it.name, serif, 12.5, X.qty - X.item - 70);
    const detail = [it.color, it.size && it.size !== "One Size" ? `Size ${it.size}` : null, it.sku ? `SKU ${it.sku}` : null].filter(Boolean).join("  ·  ");
    const rowH = nameLines.length * 15 + (detail ? 13 : 0) + 14;
    if (y - rowH < 200) {
      page = pdf.addPage([A4.w, A4.h]);
      background(page);
      y = header(page, A4.h - M - 10);
    }
    let ry = y;
    for (const l of nameLines) {
      text(page, l, X.item + 10, ry, serif, 12.5);
      ry -= 15;
    }
    if (detail) text(page, detail, X.item + 10, ry + 2, sans, 8, TAUPE);
    text(page, String(it.quantity), X.qty, y, sans, 10, INK, { align: "right" });
    text(page, money(it.unitPrice, d.currency), X.unit, y, sans, 10, INK, { align: "right" });
    text(page, money(it.unitPrice * it.quantity, d.currency), X.amount - 10, y, sans, 10, INK, { align: "right" });
    // Divider sits under the detail line, clear of the next row's cap height.
    hr(page, y - rowH + 18);
    y -= rowH + 6;
  }

  /* ── Totals ── */
  y -= 12;
  const tx = A4.w - M - 210;
  const row = (k: string, v: string, color = INK) => {
    text(page, k, tx, y, sans, 9.5, TAUPE);
    text(page, v, A4.w - M - 10, y, sans, 10, color, { align: "right" });
    y -= 17;
  };
  row("Subtotal", money(d.subtotal, d.currency));
  if (d.discount > 0) row(`Discount${d.couponCode ? ` (${d.couponCode})` : ""}`, `- ${money(d.discount, d.currency)}`, COGNAC);
  row("Shipping", d.shipping ? money(d.shipping, d.currency) : "Complimentary");
  row("Duties & taxes", d.tax ? money(d.tax, d.currency) : "Included");
  y += 4;
  page.drawLine({ start: { x: tx, y }, end: { x: A4.w - M, y }, thickness: 1, color: INK });
  y -= 24;
  text(page, `Total  ${d.currency}`, tx, y, serif, 15);
  text(page, money(d.total, d.currency), A4.w - M - 10, y, serif, 18, INK, { align: "right" });

  /* ── Footer (every page) ── */
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: A4.w / 2 - 24, y: 92 }, end: { x: A4.w / 2 + 24, y: 92 }, thickness: 0.8, color: BRASS });
    const thanks = "Thank you for choosing leather made to be lived in.";
    text(p, thanks, A4.w / 2 - serifItalic.widthOfTextAtSize(thanks, 12) / 2, 72, serifItalic, 12, TAUPE);
    const note = `Questions about this invoice? Contact us from your account and quote ${d.orderNumber}.`;
    text(p, note, A4.w / 2 - sans.widthOfTextAtSize(safe(note), 7.5) / 2, 56, sans, 7.5, TAUPE);
    if (pages.length > 1) text(p, `${i + 1} / ${pages.length}`, A4.w - M, 40, sans, 7.5, TAUPE, { align: "right" });
  });

  return pdf.save();
}
