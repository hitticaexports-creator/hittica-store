"use client";

import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe, type Appearance, type Stripe } from "@stripe/stripe-js";
import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js";
import { Lock } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { btnPrimary, LeatherGrain } from "@/components/ui/atoms";
import { PAYPAL_CLIENT_ID, STRIPE_PUBLISHABLE_KEY } from "@/lib/payments/config";

/* Shared plumbing for every payment option. */

export async function postJSON<T = Record<string, unknown>>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Something went wrong. Please try again.");
  return data as T;
}

export interface PayProps {
  /** Server re-prices this; never trusted for amounts. */
  payload: Record<string, unknown>;
  /** Display total in `currency` minor units */
  amount: number;
  currency: string;
  totalLabel: string;
  onComplete: (orderNumber: string) => void;
}

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="mt-4 border-l border-cognac pl-3 text-sm text-cognac">
      {error}
    </p>
  );
}

/* ───────────────────────── Demo ───────────────────────── */

export function DemoPay({ payload, totalLabel, onComplete }: PayProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function place() {
    setBusy(true);
    setError(null);
    try {
      const d = await postJSON<{ orderNumber: string }>("/api/checkout/demo", payload);
      onComplete(d.orderNumber);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <div>
      {/* A quiet "card" object — purely decorative, collects nothing. */}
      <div className="relative mx-auto aspect-[1.586] w-full max-w-sm overflow-hidden bg-ink p-6 text-canvas shadow-float">
        <LeatherGrain id="demo-card-grain" className="absolute inset-0 opacity-25 mix-blend-screen" />
        <div className="relative flex h-full flex-col">
          <div className="flex items-start justify-between">
            <span className="font-serif text-2xl italic">Hittica</span>
            <span className="font-display text-[9px] uppercase tracking-[0.35em] text-brass">Atelier demo</span>
          </div>
          <div className="mt-auto">
            <div className="mb-4 h-7 w-10 rounded-[3px] bg-brass/80" />
            <p className="font-display text-sm tracking-[0.3em] tabular-nums">•••• •••• •••• 0000</p>
            <p className="mt-2 font-display text-[9px] uppercase tracking-[0.35em] text-canvas/60">No payment is taken</p>
          </div>
        </div>
      </div>
      <p className="mt-6 text-center text-xs leading-relaxed text-taupe">
        Demo mode is on (<code className="text-ink">NEXT_PUBLIC_DEMO_CHECKOUT</code>). The order, stock and promo code are
        recorded exactly as a real purchase would be.
      </p>
      <button type="button" onClick={place} disabled={busy} className={`${btnPrimary} mt-6 w-full`}>
        <Lock className="size-3.5" strokeWidth={1.25} />
        {busy ? "Placing your order…" : `Place order · ${totalLabel}`}
      </button>
      <ErrorLine error={error} />
    </div>
  );
}

/* ───────────────────────── Stripe ───────────────────────── */

let stripePromise: Promise<Stripe | null> | null = null;
const getStripe = () => (stripePromise ??= loadStripe(STRIPE_PUBLISHABLE_KEY));

/** Stripe Elements styled from the live design tokens (Elements renders in an iframe, so it needs resolved values). */
function useStripeAppearance(): Appearance | null {
  // Only rendered client-side (checkout waits for hydration), so the DOM is available.
  const [appearance] = useState<Appearance | null>(() => {
    if (typeof document === "undefined") return null;
    const css = getComputedStyle(document.documentElement);
    const v = (name: string) => css.getPropertyValue(name).trim();
    return {
      theme: "flat",
      variables: {
        colorPrimary: v("--ink"),
        colorBackground: v("--cream"),
        colorText: v("--ink"),
        colorTextSecondary: v("--taupe"),
        colorTextPlaceholder: v("--taupe"),
        colorDanger: v("--cognac"),
        borderRadius: "0px",
        fontFamily: "Inter, system-ui, sans-serif",
        fontSizeBase: "14px",
        spacingUnit: "4px",
      },
      rules: {
        ".Input": { border: `1px solid ${v("--hairline")}`, boxShadow: "none", padding: "13px 14px" },
        ".Input:focus": { borderColor: v("--cognac"), boxShadow: "none" },
        ".Tab": { border: `1px solid ${v("--hairline")}`, boxShadow: "none" },
        ".Tab--selected": { borderColor: v("--ink"), boxShadow: "none" },
        ".Label": {
          fontSize: "10px",
          textTransform: "uppercase",
          letterSpacing: "0.28em",
          color: v("--taupe"),
        },
      },
    };
  });
  return appearance;
}

export function StripePay(props: PayProps) {
  const appearance = useStripeAppearance();
  if (!appearance) return <div className="h-56 animate-pulse bg-stone/60" />;
  return (
    <Elements
      stripe={getStripe()}
      options={{
        mode: "payment",
        amount: Math.max(props.amount, 50),
        currency: props.currency.toLowerCase(),
        appearance,
        fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap" }],
      }}
    >
      <StripeForm {...props} />
    </Elements>
  );
}

function StripeForm({ payload, totalLabel, onComplete }: PayProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);

    const { error: submitError } = await elements.submit();
    if (submitError) {
      setError(submitError.message ?? "Please check your card details.");
      setBusy(false);
      return;
    }

    let orderNumber: string | null = null;
    try {
      const created = await postJSON<{ clientSecret: string; orderNumber: string }>("/api/checkout/stripe", payload);
      orderNumber = created.orderNumber;
      const { error: confirmError } = await stripe.confirmPayment({
        elements,
        clientSecret: created.clientSecret,
        confirmParams: {
          return_url: `${window.location.origin}/order-confirmation/${created.orderNumber}`,
          receipt_email: String(payload.email ?? ""),
        },
        redirect: "if_required",
      });
      if (confirmError) throw new Error(confirmError.message ?? "Your payment was declined.");
      await postJSON("/api/checkout/finalize", { orderNumber });
      onComplete(orderNumber);
    } catch (err) {
      if (orderNumber) postJSON("/api/checkout/abandon", { orderNumber }).catch(() => {});
      setError(err instanceof Error ? err.message : "Payment failed.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <PaymentElement options={{ layout: "tabs" }} />
      <button type="submit" disabled={!stripe || busy} className={`${btnPrimary} mt-6 w-full`}>
        <Lock className="size-3.5" strokeWidth={1.25} />
        {busy ? "Authorising…" : `Pay ${totalLabel}`}
      </button>
      <ErrorLine error={error} />
    </form>
  );
}

/* ───────────────────────── PayPal ───────────────────────── */

export function PayPalPay({ payload, currency, amount, onComplete }: PayProps) {
  const [error, setError] = useState<string | null>(null);
  // The SDK keeps the first callbacks it sees; read the latest payload through a ref.
  const payloadRef = useRef(payload);
  const orderRef = useRef<string | null>(null);
  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  const options = useMemo(
    () => ({ clientId: PAYPAL_CLIENT_ID, currency, intent: "capture", components: "buttons" }),
    [currency],
  );

  return (
    <div>
      {/* Keyed by currency: the PayPal SDK must reload to change currency. */}
      <PayPalScriptProvider key={currency} options={options}>
        <PayPalButtons
          style={{ layout: "vertical", color: "black", shape: "rect", label: "pay", height: 50 }}
          forceReRender={[currency, amount]}
          createOrder={async () => {
            setError(null);
            const d = await postJSON<{ id: string; orderNumber: string }>("/api/checkout/paypal/create", payloadRef.current);
            orderRef.current = d.orderNumber;
            return d.id;
          }}
          onApprove={async (data) => {
            try {
              const d = await postJSON<{ orderNumber: string }>("/api/checkout/paypal/capture", {
                paypalOrderId: data.orderID,
              });
              onComplete(d.orderNumber);
            } catch (err) {
              setError(err instanceof Error ? err.message : "PayPal payment failed.");
            }
          }}
          onCancel={() => {
            if (orderRef.current) postJSON("/api/checkout/abandon", { orderNumber: orderRef.current }).catch(() => {});
          }}
          onError={(err) => {
            setError(err instanceof Error ? err.message : "PayPal is unavailable right now.");
          }}
        />
      </PayPalScriptProvider>
      <ErrorLine error={error} />
    </div>
  );
}
