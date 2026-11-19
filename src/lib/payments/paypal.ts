import "server-only";
import { toMajorString } from "@/lib/currency";

/* PayPal Orders v2 REST — no SDK needed server-side. */

const base = () => process.env.PAYPAL_API_BASE || "https://api-m.sandbox.paypal.com";

export function paypalConfigured() {
  return Boolean((process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID) && process.env.PAYPAL_CLIENT_SECRET);
}

async function accessToken(): Promise<string> {
  const id = process.env.PAYPAL_CLIENT_ID || process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!id || !secret) throw new Error("PayPal is not configured");
  const res = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`PayPal auth failed (${res.status})`);
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

export interface PayPalOrderInput {
  orderNumber: string;
  currency: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  items: { name: string; sku?: string; unitPrice: number; quantity: number }[];
}

/** Creates a PayPal order (intent CAPTURE); returns the PayPal order id. */
export async function createPayPalOrder(o: PayPalOrderInput): Promise<string> {
  const token = await accessToken();
  const money = (minor: number) => ({ currency_code: o.currency, value: toMajorString(minor) });
  const res = await fetch(`${base()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `create-${o.orderNumber}-${Date.now()}`,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: o.orderNumber,
          invoice_id: o.orderNumber,
          description: `Hittica order ${o.orderNumber}`,
          amount: {
            ...money(o.total),
            breakdown: {
              item_total: money(o.subtotal),
              shipping: money(o.shipping),
              discount: money(o.discount),
            },
          },
          items: o.items.map((it) => ({
            name: it.name.slice(0, 127),
            sku: it.sku,
            quantity: String(it.quantity),
            unit_amount: money(it.unitPrice),
            category: "PHYSICAL_GOODS",
          })),
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "Hittica",
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
          },
        },
      },
    }),
    cache: "no-store",
  });
  const data = (await res.json()) as { id?: string; message?: string };
  if (!res.ok || !data.id) throw new Error(data.message ?? `PayPal order failed (${res.status})`);
  return data.id;
}

export interface PayPalCapture {
  status: string;
  amount: number | null;
  currency: string | null;
  captureId: string | null;
}

/** Captures an approved PayPal order and reports the captured amount (minor units). */
export async function capturePayPalOrder(paypalOrderId: string): Promise<PayPalCapture> {
  const token = await accessToken();
  const res = await fetch(`${base()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      "PayPal-Request-Id": `capture-${paypalOrderId}`,
    },
    cache: "no-store",
  });
  type CaptureRes = {
    status?: string;
    message?: string;
    purchase_units?: { payments?: { captures?: { id: string; status: string; amount: { currency_code: string; value: string } }[] } }[];
  };
  const data = (await res.json()) as CaptureRes;
  if (!res.ok) throw new Error(data.message ?? `PayPal capture failed (${res.status})`);
  const cap = data.purchase_units?.[0]?.payments?.captures?.[0];
  return {
    status: cap?.status ?? data.status ?? "UNKNOWN",
    amount: cap ? Math.round(Number(cap.amount.value) * 100) : null,
    currency: cap?.amount.currency_code ?? null,
    captureId: cap?.id ?? null,
  };
}
