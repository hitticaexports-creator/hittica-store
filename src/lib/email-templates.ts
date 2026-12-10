import "server-only";
import { formatMoney } from "@/lib/currency";
import { countryName } from "@/lib/countries";

/*
 * Warm Quiet Luxury transactional emails.
 * Table layout + inline styles for email clients; every dynamic value is escaped.
 * Palette mirrors the site tokens (emails can't read CSS variables).
 */

const C = {
  canvas: "#F7F5F0",
  stone: "#EAE6DF",
  cream: "#FAF9F6",
  hairline: "#DFDAD2",
  ink: "#1A1817",
  taupe: "#6B655E",
  cognac: "#9A5B25",
  brass: "#B89352",
};
const SERIF = "'Cormorant Garamond', Georgia, 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export const esc = (v: unknown) =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const eyebrow = (t: string) =>
  `<p style="margin:0 0 10px;font-family:${SANS};font-size:10px;letter-spacing:4px;text-transform:uppercase;color:${C.cognac};">${esc(t)}</p>`;

const heading = (t: string) =>
  `<h1 style="margin:0 0 18px;font-family:${SERIF};font-size:34px;line-height:1.1;font-weight:400;color:${C.ink};">${t}</h1>`;

const para = (t: string) =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:14px;line-height:1.7;color:${C.taupe};">${t}</p>`;

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;"><tr><td style="background:${C.ink};">
    <a href="${esc(href)}" style="display:inline-block;padding:15px 30px;font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${C.canvas};text-decoration:none;">${esc(label)}</a>
  </td></tr></table>`;

const rule = `<div style="height:1px;line-height:1px;background:${C.hairline};margin:28px 0;">&nbsp;</div>`;

const label = (t: string) =>
  `<p style="margin:0 0 6px;font-family:${SANS};font-size:10px;letter-spacing:3px;text-transform:uppercase;color:${C.taupe};">${esc(t)}</p>`;

/** Shared responsive frame: ivory page, cream card with hairline, serif masthead, quiet footer. */
function layout(opts: { preheader: string; body: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Hittica</title>
<style>
  @media (max-width:620px){ .card{padding:32px 22px !important;} .h1{font-size:28px !important;} .stack td{display:block !important;width:100% !important;padding:0 0 18px !important;} .otp{font-size:30px !important;letter-spacing:5px !important;} }
  a{color:${C.cognac};}
</style></head>
<body style="margin:0;padding:0;background:${C.canvas};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.canvas};">${esc(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.canvas};">
  <tr><td align="center" style="padding:40px 14px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
      <tr><td align="center" style="padding:0 0 26px;">
        <p style="margin:0;font-family:${SERIF};font-style:italic;font-size:38px;font-weight:300;letter-spacing:-0.5px;color:${C.ink};">Hittica</p>
        <p style="margin:6px 0 0;font-family:${SANS};font-size:9px;letter-spacing:5px;text-transform:uppercase;color:${C.cognac};">Western luxury leather</p>
        <div style="width:48px;height:1px;background:${C.brass};margin:18px auto 0;line-height:1px;">&nbsp;</div>
      </td></tr>
      <tr><td class="card" style="background:${C.cream};border:1px solid ${C.hairline};padding:44px 44px;">
        ${opts.body}
      </td></tr>
      <tr><td align="center" style="padding:28px 10px 0;">
        <p style="margin:0 0 6px;font-family:${SERIF};font-style:italic;font-size:16px;color:${C.taupe};">Leather made to be lived in.</p>
        <p style="margin:0;font-family:${SANS};font-size:11px;line-height:1.6;color:${C.taupe};">
          You&rsquo;re receiving this because of activity on your Hittica account or order.
        </p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body></html>`;
}

const firstName = (name: string | null | undefined) => (name?.trim() ? name.trim().split(/\s+/)[0] : null);

/* ───────────────────────── a) OTP ───────────────────────── */

export function otpEmail(opts: { name: string | null; code: string; purpose: "LOGIN" | "VERIFY"; minutes: number }): RenderedEmail {
  const who = firstName(opts.name) ?? "Valued Guest";
  const intent = opts.purpose === "LOGIN" ? "sign in to your Hittica account" : "verify your email and finish creating your account";
  const spaced = opts.code.split("").join("&nbsp;");
  const body = `
    ${eyebrow(opts.purpose === "LOGIN" ? "Your sign-in code" : "Verify your email")}
    <h1 class="h1" style="margin:0 0 18px;font-family:${SERIF};font-size:34px;line-height:1.1;font-weight:400;color:${C.ink};">Welcome, <em style="color:${C.cognac};">${esc(who)}.</em></h1>
    ${para(`Use the code below to ${intent}.`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0;"><tr>
      <td align="center" style="background:${C.stone};border:1px solid ${C.hairline};padding:26px 10px;">
        <p class="otp" style="margin:0;font-family:${SANS};font-size:40px;line-height:1;letter-spacing:10px;color:${C.ink};font-weight:300;font-variant-numeric:lining-nums tabular-nums;">${spaced}</p>
      </td>
    </tr></table>
    ${para(`This code expires in <strong style="color:${C.ink};font-weight:600;">${opts.minutes} minutes</strong> and can be used once.`)}
    ${rule}
    <p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.taupe};">Didn&rsquo;t request this? You can safely ignore this email &mdash; no one can sign in without the code.</p>`;
  return {
    subject: `${opts.code} is your Hittica ${opts.purpose === "LOGIN" ? "sign-in" : "verification"} code`,
    html: layout({ preheader: `Your code is ${opts.code}. It expires in ${opts.minutes} minutes.`, body }),
    text: `Welcome, ${who}.\n\nUse this code to ${intent}:\n\n    ${opts.code}\n\nIt expires in ${opts.minutes} minutes and can be used once.\nDidn't request this? You can ignore this email.\n\n— Hittica`,
  };
}

/* ───────────────────────── Orders (shared) ───────────────────────── */

export interface EmailAddress {
  name?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

export interface EmailOrder {
  orderNumber: string;
  customerName: string | null;
  email: string;
  createdAt: Date;
  currency: string;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  couponCode: string | null;
  shippingMethod: string | null;
  paymentLabel: string;
  trackingNumber: string | null;
  address: EmailAddress;
  items: { name: string; color: string | null; size: string | null; sku: string | null; quantity: number; unitPrice: number; slug: string | null }[];
  orderUrl: string;
}

const addressLines = (a: EmailAddress) =>
  [
    a.name,
    [a.line1, a.line2].filter(Boolean).join(", "),
    [a.city, a.state].filter(Boolean).join(", ") + (a.postalCode ? ` ${a.postalCode}` : ""),
    a.country ? countryName(a.country) : "",
  ].filter((l) => l && l.trim());

function itemsTable(o: EmailOrder) {
  const m = (n: number) => esc(formatMoney(n, o.currency));
  const rows = o.items
    .map(
      (it) => `<tr>
        <td style="padding:14px 0;border-bottom:1px solid ${C.hairline};">
          <p style="margin:0;font-family:${SERIF};font-size:19px;color:${C.ink};">${esc(it.name)}</p>
          <p style="margin:3px 0 0;font-family:${SANS};font-size:12px;color:${C.taupe};">${esc(
            [it.color, it.size && it.size !== "One Size" ? `Size ${it.size}` : null, it.sku].filter(Boolean).join(" · "),
          )}</p>
        </td>
        <td align="center" style="padding:14px 8px;border-bottom:1px solid ${C.hairline};font-family:${SANS};font-size:13px;color:${C.taupe};white-space:nowrap;">× ${it.quantity}</td>
        <td align="right" style="padding:14px 0;border-bottom:1px solid ${C.hairline};font-family:${SANS};font-size:14px;color:${C.ink};white-space:nowrap;">${m(it.unitPrice * it.quantity)}</td>
      </tr>`,
    )
    .join("");
  const line = (k: string, v: string, strong = false) =>
    `<tr><td colspan="2" style="padding:5px 0;font-family:${strong ? SERIF : SANS};font-size:${strong ? 22 : 13}px;color:${strong ? C.ink : C.taupe};">${k}</td>
     <td align="right" style="padding:5px 0;font-family:${strong ? SERIF : SANS};font-size:${strong ? 22 : 13}px;color:${C.ink};white-space:nowrap;">${v}</td></tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.ink};">${rows}</table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;">
      ${line("Subtotal", m(o.subtotal))}
      ${o.discount > 0 ? line(`Discount${o.couponCode ? ` (${esc(o.couponCode)})` : ""}`, `&minus;${m(o.discount)}`) : ""}
      ${line(`Shipping${o.shippingMethod ? ` · ${esc(o.shippingMethod.charAt(0) + o.shippingMethod.slice(1).toLowerCase())}` : ""}`, o.shipping ? m(o.shipping) : "Complimentary")}
      ${line("Duties &amp; taxes", o.tax ? m(o.tax) : "Included")}
      <tr><td colspan="3" style="height:8px;border-bottom:1px solid ${C.hairline};line-height:8px;">&nbsp;</td></tr>
      ${line(`Total · ${esc(o.currency)}`, m(o.total), true)}
    </table>`;
}

function itemsText(o: EmailOrder) {
  const m = (n: number) => formatMoney(n, o.currency);
  return [
    ...o.items.map((it) => `- ${it.name} (${[it.color, it.size, it.sku].filter(Boolean).join(", ")}) x${it.quantity}  ${m(it.unitPrice * it.quantity)}`),
    "",
    `Subtotal: ${m(o.subtotal)}`,
    o.discount > 0 ? `Discount${o.couponCode ? ` (${o.couponCode})` : ""}: -${m(o.discount)}` : null,
    `Shipping: ${o.shipping ? m(o.shipping) : "Complimentary"}`,
    `Total (${o.currency}): ${m(o.total)}`,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/* ───────────────────────── b) Order placed ───────────────────────── */

export function orderPlacedEmail(o: EmailOrder): RenderedEmail {
  const who = firstName(o.customerName) ?? "Valued Guest";
  const date = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(o.createdAt);
  const body = `
    ${eyebrow("Order confirmed")}
    ${heading(`Merci, <em style="color:${C.cognac};">${esc(who)}.</em>`)}
    ${para("Your order is confirmed and your pieces are being prepared in the atelier. Your official invoice is attached to this email as a PDF.")}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 30px;background:${C.stone};border:1px solid ${C.hairline};"><tr class="stack">
      <td style="padding:18px 20px;width:50%;">${label("Order number")}<p style="margin:0;font-family:${SERIF};font-size:22px;color:${C.ink};letter-spacing:1px;">${esc(o.orderNumber)}</p></td>
      <td style="padding:18px 20px;width:50%;">${label("Placed")}<p style="margin:0;font-family:${SANS};font-size:14px;color:${C.ink};">${esc(date)}</p></td>
    </tr></table>
    ${itemsTable(o)}
    ${rule}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr class="stack">
      <td valign="top" style="width:50%;padding-right:16px;">${label("Shipping to")}
        <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.7;color:${C.ink};">${addressLines(o.address).map(esc).join("<br>")}</p></td>
      <td valign="top" style="width:50%;">${label("Payment")}
        <p style="margin:0;font-family:${SANS};font-size:13px;line-height:1.7;color:${C.ink};">${esc(o.paymentLabel)}<br><span style="color:${C.taupe};">Charged in ${esc(o.currency)}</span></p></td>
    </tr></table>
    ${button(o.orderUrl, "View your order")}
    ${para(`<span style="font-size:12px;">Attached: Hittica-Invoice-${esc(o.orderNumber)}.pdf</span>`)}`;
  return {
    subject: `Order confirmed · ${o.orderNumber}`,
    html: layout({ preheader: `Thank you — order ${o.orderNumber} is confirmed. Your invoice is attached.`, body }),
    text: `Merci, ${who}.\n\nYour order ${o.orderNumber} is confirmed (${date}).\n\n${itemsText(o)}\n\nShipping to:\n${addressLines(o.address).join("\n")}\n\nPayment: ${o.paymentLabel}\n\nYour official invoice is attached as Hittica-Invoice-${o.orderNumber}.pdf.\nView your order: ${o.orderUrl}\n\n— Hittica`,
  };
}

/* ───────────────────────── c) Dispatched ───────────────────────── */

export function carrierFor(tracking: string | null): { carrier: string; url: string | null } {
  if (!tracking) return { carrier: "Our courier", url: null };
  const t = tracking.replace(/\s+/g, "").toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(t)) return { carrier: "UPS", url: `https://www.ups.com/track?tracknum=${t}` };
  if (/^\d{12}$|^\d{15}$/.test(t)) return { carrier: "FedEx", url: `https://www.fedex.com/fedextrack/?trknbr=${t}` };
  if (/^\d{10}$/.test(t)) return { carrier: "DHL Express", url: `https://www.dhl.com/global-en/home/tracking.html?tracking-id=${t}` };
  if (/^(94|93|92|95)\d{20}$/.test(t)) return { carrier: "USPS", url: `https://tools.usps.com/go/TrackConfirmAction?tLabels=${t}` };
  return { carrier: "Our courier", url: null };
}

export function orderShippedEmail(o: EmailOrder): RenderedEmail {
  const who = firstName(o.customerName) ?? "Valued Guest";
  const { carrier, url } = carrierFor(o.trackingNumber);
  const body = `
    ${eyebrow("On its way")}
    ${heading(`Your pieces have <em style="color:${C.cognac};">left the atelier.</em>`)}
    ${para(`Good news, ${esc(who)} — order <strong style="color:${C.ink};">${esc(o.orderNumber)}</strong> has been hand-packed and dispatched.`)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;background:${C.stone};border:1px solid ${C.hairline};"><tr class="stack">
      <td style="padding:18px 20px;width:40%;">${label("Carrier")}<p style="margin:0;font-family:${SERIF};font-size:20px;color:${C.ink};">${esc(carrier)}</p></td>
      <td style="padding:18px 20px;width:60%;">${label("Tracking number")}<p style="margin:0;font-family:${SANS};font-size:15px;letter-spacing:1px;color:${C.ink};">${esc(o.trackingNumber ?? "Will follow shortly")}</p></td>
    </tr></table>
    ${url ? button(url, `Track with ${carrier}`) : button(o.orderUrl, "View your order")}
    ${rule}
    ${label("Delivering to")}
    <p style="margin:0 0 18px;font-family:${SANS};font-size:13px;line-height:1.7;color:${C.ink};">${addressLines(o.address).map(esc).join("<br>")}</p>
    ${para(`${o.items.map((i) => esc(i.name)).join(" · ")}`)}`;
  return {
    subject: `Dispatched · ${o.orderNumber} is on its way`,
    html: layout({ preheader: `Order ${o.orderNumber} has shipped${o.trackingNumber ? ` — tracking ${o.trackingNumber}` : ""}.`, body }),
    text: `Good news, ${who} — order ${o.orderNumber} has been dispatched.\n\nCarrier: ${carrier}\nTracking: ${o.trackingNumber ?? "will follow shortly"}${url ? `\nTrack: ${url}` : ""}\n\nDelivering to:\n${addressLines(o.address).join("\n")}\n\nView your order: ${o.orderUrl}\n\n— Hittica`,
  };
}

/* ───────────────────────── d) Delivered ───────────────────────── */

export function orderDeliveredEmail(o: EmailOrder & { reviewUrl: (slug: string) => string }): RenderedEmail {
  const who = firstName(o.customerName) ?? "Valued Guest";
  const reviewable = o.items.filter((i) => i.slug);
  const list = reviewable
    .map(
      (i) => `<tr><td style="padding:12px 0;border-bottom:1px solid ${C.hairline};font-family:${SERIF};font-size:18px;color:${C.ink};">${esc(i.name)}</td>
       <td align="right" style="padding:12px 0;border-bottom:1px solid ${C.hairline};"><a href="${esc(o.reviewUrl(i.slug!))}" style="font-family:${SANS};font-size:10px;letter-spacing:3px;text-transform:uppercase;color:${C.cognac};text-decoration:underline;">Review</a></td></tr>`,
    )
    .join("");
  const body = `
    ${eyebrow("Delivered")}
    ${heading(`Welcome home, <em style="color:${C.cognac};">${esc(who)}.</em>`)}
    ${para(`Order <strong style="color:${C.ink};">${esc(o.orderNumber)}</strong> has been delivered. Good leather only gets better from here &mdash; wear it often, condition it twice a year.`)}
    ${para("Would you share a few words? Verified reviews from clients help others choose with confidence.")}
    ${reviewable.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px;border-top:1px solid ${C.ink};">${list}</table>` : ""}
    ${reviewable.length ? button(o.reviewUrl(reviewable[0].slug!), "Leave a verified review") : button(o.orderUrl, "View your order")}
    ${rule}
    <p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.taupe};">Something not right? Reply from your account&rsquo;s support page and quote ${esc(o.orderNumber)}.</p>`;
  return {
    subject: `Delivered · ${o.orderNumber} — how are you finding it?`,
    html: layout({ preheader: `Order ${o.orderNumber} has been delivered. Share a verified review.`, body }),
    text: `Welcome home, ${who}.\n\nOrder ${o.orderNumber} has been delivered.\n\nLeave a verified review:\n${reviewable.map((i) => `- ${i.name}: ${o.reviewUrl(i.slug!)}`).join("\n")}\n\n— Hittica`,
  };
}

/* ───────────────────────── B2B quote requests ───────────────────────── */

export interface QuoteEmailInput {
  reference: string;
  company: string;
  contactName: string;
  email: string;
  country: string;
  quantity: number;
  requirements: string;
  productTitle: string | null;
  productReference: string | null;
  adminUrl?: string;
}

const detail = (k: string, v: string | null | undefined) =>
  v ? `<tr><td style="padding:7px 0;font-family:${SANS};font-size:12px;color:${C.taupe};width:38%;vertical-align:top;">${esc(k)}</td><td style="padding:7px 0;font-family:${SANS};font-size:13px;color:${C.ink};vertical-align:top;">${esc(v)}</td></tr>` : "";

function quoteTable(q: QuoteEmailInput) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${C.hairline};">
    ${detail("Reference", q.reference)}
    ${detail("Product", q.productTitle ? `${q.productTitle}${q.productReference ? ` (${q.productReference})` : ""}` : "General enquiry")}
    ${detail("Company", q.company)}
    ${detail("Contact", q.contactName)}
    ${detail("Destination", q.country)}
    ${detail("Approx. quantity", q.quantity.toLocaleString("en-US"))}
    ${detail("Requirements", q.requirements)}
  </table>`;
}

/** Confirmation to the buyer. */
export function quoteReceivedEmail(q: QuoteEmailInput): RenderedEmail {
  const body = `
    ${eyebrow("Hittica B2B")}
    ${heading(`Thank you, <em style="color:${C.cognac};">${esc(firstName(q.contactName) ?? "there")}.</em>`)}
    ${para(`We have received your quote request <strong style="color:${C.ink};font-weight:600;">${esc(q.reference)}</strong>. A member of the Hittica team will review the specification and reply by email. Pricing, minimum quantities and timing are confirmed in the quote.`)}
    ${quoteTable(q)}
    ${rule}
    <p style="margin:0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.taupe};">Quote the reference above in any follow-up. If you didn&rsquo;t make this request, you can ignore this email.</p>`;
  return {
    subject: `Hittica B2B — we received your quote request ${q.reference}`,
    html: layout({ preheader: `Your quote request ${q.reference} has been received.`, body }),
    text: `Thank you, ${firstName(q.contactName) ?? "there"}.\n\nWe received your quote request ${q.reference}.\nProduct: ${q.productTitle ?? "General enquiry"}\nQuantity: ${q.quantity}\nDestination: ${q.country}\n\nThe Hittica team will review it and reply by email. Pricing, minimum quantities and timing are confirmed in the quote.\n\n— Hittica`,
  };
}

/** Internal notification for the Hittica team. */
export function quoteTeamEmail(q: QuoteEmailInput): RenderedEmail {
  const body = `
    ${eyebrow("New B2B enquiry")}
    ${heading(esc(q.company))}
    ${quoteTable(q)}
    ${detail("Reply to", q.email) ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${detail("Reply to", q.email)}</table>` : ""}
    ${q.adminUrl ? button(q.adminUrl, "Open the enquiry queue") : ""}`;
  return {
    subject: `B2B enquiry ${q.reference} — ${q.company}`,
    html: layout({ preheader: `${q.company} · ${q.productTitle ?? "General enquiry"} · ${q.quantity} pcs`, body }),
    text: `New B2B enquiry ${q.reference}\n${q.company} — ${q.contactName} <${q.email}>\nProduct: ${q.productTitle ?? "General enquiry"}\nQuantity: ${q.quantity}\nDestination: ${q.country}\n\n${q.requirements}\n${q.adminUrl ?? ""}`,
  };
}
