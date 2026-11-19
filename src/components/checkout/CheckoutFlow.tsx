"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Check, ChevronDown, Lock, RotateCcw, Truck } from "lucide-react";
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { AddressRow } from "@/components/account/AddressBook";
import CouponForm from "@/components/cart/CouponForm";
import { DemoPay, PayPalPay, StripePay, type PayProps } from "@/components/checkout/payments";
import ProductImage from "@/components/ui/ProductImage";
import { btnPrimary, Eyebrow, inputBase } from "@/components/ui/atoms";
import { cart, cartCount, cartSubtotal, useCart, type CartLine } from "@/lib/client/cart";
import { currency as currencyActions, useMoney } from "@/lib/client/currency";
import { useStoreSettings } from "@/components/shell/SettingsProvider";
import { countryName, SHIPPING_COUNTRIES } from "@/lib/countries";
import { CURRENCIES, CURRENCY_CODES, type CurrencyCode } from "@/lib/currency";
import { paymentOptions } from "@/lib/payments/config";
import { computeTotals, SHIPPING_METHODS, shippingUsd, type ShippingMethod, type Totals } from "@/lib/pricing";

const ease = [0.22, 1, 0.36, 1] as const;

type AddressForm = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone: string;
};

const COUNTRY_FOR_CURRENCY: Partial<Record<CurrencyCode, string>> = { USD: "US", GBP: "GB", CAD: "CA", AUD: "AU" };

type Provider = "stripe" | "paypal" | "demo";
const PROVIDERS: { key: Provider; label: string }[] = [
  { key: "stripe", label: "Card" },
  { key: "paypal", label: "PayPal" },
  { key: "demo", label: "Demo" },
];

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
const noop = () => () => {};

export default function CheckoutFlow({
  user,
  addresses,
}: {
  user: { name: string | null; email: string } | null;
  addresses: AddressRow[];
}) {
  const router = useRouter();
  // Cart lives in localStorage — wait for the client snapshot before deciding the bag is empty.
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const lines = useCart((s) => s.lines);
  const coupon = useCart((s) => s.coupon);
  const { code, rate, formatMinor } = useMoney();
  const { freeShippingThreshold: FREE_SHIPPING_THRESHOLD } = useStoreSettings();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [email, setEmail] = useState(user?.email ?? "");
  const initialAddr = addresses.find((a) => a.isDefault) ?? addresses[0];
  const [addrChoice, setAddrChoice] = useState<string>(initialAddr?.id ?? "new");
  const [form, setForm] = useState<AddressForm>({
    name: user?.name ?? "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    postalCode: "",
    country: COUNTRY_FOR_CURRENCY[code] ?? "",
    phone: "",
  });
  const [saveAddress, setSaveAddress] = useState(true);
  const [method, setMethod] = useState<ShippingMethod>("STANDARD");
  const available = PROVIDERS.filter((p) => paymentOptions[p.key]);
  const [provider, setProvider] = useState<Provider | null>(available[0]?.key ?? null);
  const [errors, setErrors] = useState<Partial<Record<keyof AddressForm | "email", string>>>({});
  const [placing, setPlacing] = useState(false);
  const [couponNotice, setCouponNotice] = useState<string | null>(null);

  // Re-check a coupon carried over from the bag (it may have expired or hit its limit).
  const usdSubtotal = cartSubtotal(lines);
  useEffect(() => {
    if (!hydrated || !coupon) return;
    let cancelled = false;
    fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: coupon.code, subtotal: usdSubtotal }),
    })
      .then(async (r) => {
        if (cancelled || r.ok) return;
        const d = await r.json().catch(() => ({}));
        cart.applyCoupon(null);
        setCouponNotice(`${coupon.code} was removed — ${d.error ?? "it is no longer valid"}`);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // Only when the bag value changes, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, usdSubtotal]);

  const totals = useMemo(
    () =>
      computeTotals({
        lines: lines.map((l) => ({ price: l.price, quantity: l.quantity })),
        coupon,
        method,
        currency: code,
        rate,
        freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
      }),
    [lines, coupon, method, code, rate, FREE_SHIPPING_THRESHOLD],
  );

  const saved = addresses.find((a) => a.id === addrChoice);
  const address = saved
    ? {
        name: saved.name,
        line1: saved.line1,
        line2: saved.line2 ?? "",
        city: saved.city,
        state: saved.state ?? "",
        postalCode: saved.postalCode,
        country: saved.country,
        phone: saved.phone ?? "",
      }
    : form;

  const payload = useMemo(
    () => ({
      email: email.trim(),
      address,
      saveAddress: Boolean(user) && !saved && saveAddress,
      method,
      currency: code,
      lines: lines.map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      couponCode: coupon?.code ?? null,
    }),
    // `address` is derived from the deps below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [email, form, saved, saveAddress, method, code, lines, coupon, user],
  );

  function validateAddress() {
    const next: typeof errors = {};
    if (!emailOk(email)) next.email = "Enter a valid email address.";
    if (!saved) {
      if (!form.name.trim()) next.name = "Required";
      if (!form.line1.trim()) next.line1 = "Required";
      if (!form.city.trim()) next.city = "Required";
      if (!form.postalCode.trim()) next.postalCode = "Required";
      if (!form.country) next.country = "Choose a country";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  function complete(orderNumber: string) {
    setPlacing(true);
    router.replace(`/order-confirmation/${orderNumber}`);
  }

  if (!hydrated) return <CheckoutShell><div className="h-[60vh] animate-pulse bg-stone/40" /></CheckoutShell>;

  if (lines.length === 0 && !placing) {
    return (
      <CheckoutShell>
        <div className="mx-auto flex max-w-lg flex-col items-center py-24 text-center">
          <Eyebrow>Checkout</Eyebrow>
          <h1 className="mt-6 font-serif text-5xl font-light italic">Your bag is empty.</h1>
          <p className="mt-4 text-sm text-taupe">Add a piece or two, then return here to complete your order.</p>
          <Link href="/shop" className={`${btnPrimary} mt-10`}>
            Explore the collection
          </Link>
        </div>
      </CheckoutShell>
    );
  }

  const totalLabel = formatMinor(totals.total);
  const payProps: PayProps = { payload, amount: totals.total, currency: code, totalLabel, onComplete: complete };

  return (
    <CheckoutShell>
      <AnimatePresence>{placing && <PlacingVeil />}</AnimatePresence>

      <MobileSummary lines={lines} totals={totals} usdSubtotal={usdSubtotal} />

      <div className="grid gap-14 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-20">
        <div className="min-w-0">
          <Eyebrow>Checkout</Eyebrow>
          <h1 className="mt-4 font-serif text-[clamp(2.75rem,5.5vw,4.75rem)] font-light leading-[0.95]">
            Almost <em className="text-cognac">yours.</em>
          </h1>
          <Stepper step={step} />

          {couponNotice && (
            <p role="status" className="mt-8 border-l border-cognac pl-3 text-sm text-cognac">
              {couponNotice}
            </p>
          )}

          {/* 01 — Shipping address */}
          <Step
            n={1}
            title="Shipping address"
            active={step === 1}
            done={step > 1}
            onEdit={() => setStep(1)}
            summary={
              <>
                <p>{email}</p>
                <p className="mt-1">
                  {address.name} · {address.line1}
                  {address.line2 ? `, ${address.line2}` : ""}, {address.city} {address.postalCode},{" "}
                  {countryName(address.country)}
                </p>
              </>
            }
          >
            <div className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
              <Field
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
                className="sm:col-span-2"
              />
            </div>
            {!user && (
              <p className="mt-3 text-xs text-taupe">
                Checking out as a guest.{" "}
                <Link href="/login?callbackUrl=/checkout" className="text-cognac underline underline-offset-4">
                  Sign in
                </Link>{" "}
                to use your saved addresses.
              </p>
            )}

            {addresses.length > 0 && (
              <fieldset className="mt-10">
                <legend className="font-display text-[10px] uppercase tracking-[0.3em] text-taupe">Ship to</legend>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {addresses.map((a) => (
                    <ChoiceCard key={a.id} name="addr" checked={addrChoice === a.id} onChange={() => setAddrChoice(a.id)}>
                      <span className="flex items-center justify-between gap-3">
                        <span className="font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
                          {a.label ?? "Address"}
                        </span>
                        {a.isDefault && (
                          <span className="font-display text-[9px] uppercase tracking-[0.3em] text-cognac">Default</span>
                        )}
                      </span>
                      <span className="mt-2 block font-serif text-lg leading-tight text-ink">{a.name}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-taupe">
                        {a.line1}
                        {a.line2 ? `, ${a.line2}` : ""}, {a.city} {a.postalCode}, {countryName(a.country)}
                      </span>
                    </ChoiceCard>
                  ))}
                  <ChoiceCard name="addr" checked={addrChoice === "new"} onChange={() => setAddrChoice("new")}>
                    <span className="font-serif text-lg italic text-ink">A new address</span>
                    <span className="mt-1 block text-xs text-taupe">Ship somewhere else</span>
                  </ChoiceCard>
                </div>
              </fieldset>
            )}

            {!saved && (
              <AddressFields
                form={form}
                setForm={setForm}
                errors={errors}
                showSave={Boolean(user)}
                saveAddress={saveAddress}
                setSaveAddress={setSaveAddress}
              />
            )}

            <button
              type="button"
              className={`${btnPrimary} mt-10 w-full sm:w-auto`}
              onClick={() => validateAddress() && setStep(2)}
            >
              Continue to delivery
            </button>
          </Step>

          {/* 02 — Delivery */}
          <Step
            n={2}
            title="Delivery"
            active={step === 2}
            done={step > 2}
            onEdit={() => setStep(2)}
            summary={
              <p>
                {SHIPPING_METHODS[method].label} · {SHIPPING_METHODS[method].eta} ·{" "}
                {totals.shipping ? formatMinor(totals.shipping) : "Complimentary"}
              </p>
            }
          >
            <fieldset>
              <legend className="sr-only">Shipping method</legend>
              <div className="grid gap-3">
                {(Object.keys(SHIPPING_METHODS) as ShippingMethod[]).map((m) => {
                  const meta = SHIPPING_METHODS[m];
                  const price = Math.round(shippingUsd(m, totals.usdSubtotal, FREE_SHIPPING_THRESHOLD) * rate);
                  return (
                    <ChoiceCard key={m} name="ship" checked={method === m} onChange={() => setMethod(m)}>
                      <span className="flex items-center gap-4">
                        <Truck className="size-5 shrink-0 text-cognac" strokeWidth={1} />
                        <span className="flex-1">
                          <span className="block font-serif text-xl leading-tight text-ink">{meta.label}</span>
                          <span className="mt-0.5 block text-xs text-taupe">
                            {meta.eta} · insured, signature on delivery
                          </span>
                        </span>
                        <span className="font-display text-xs tabular-nums tracking-[0.1em] text-ink">
                          {price === 0 ? <span className="text-cognac">Complimentary</span> : formatMinor(price)}
                        </span>
                      </span>
                    </ChoiceCard>
                  );
                })}
              </div>
            </fieldset>
            {!totals.freeShipping && (
              <p className="mt-4 text-xs text-taupe">Standard shipping is complimentary on bags of {formatMinor(Math.round(FREE_SHIPPING_THRESHOLD * rate))} or more.</p>
            )}
            <button type="button" className={`${btnPrimary} mt-10 w-full sm:w-auto`} onClick={() => setStep(3)}>
              Continue to payment
            </button>
          </Step>

          {/* 03 — Payment */}
          <Step n={3} title="Payment" active={step === 3} done={false} onEdit={() => setStep(3)}>
            {available.length === 0 ? (
              <p className="border border-hairline bg-cream p-6 text-sm leading-relaxed text-taupe">
                No payment method is configured. Add Stripe or PayPal sandbox keys to <code className="text-ink">.env</code>, or
                set <code className="text-ink">NEXT_PUBLIC_DEMO_CHECKOUT=true</code> to test locally.
              </p>
            ) : (
              <>
                {available.length > 1 && (
                  <div role="tablist" aria-label="Payment method" className="mb-8 flex border-b border-hairline">
                    {available.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        role="tab"
                        aria-selected={provider === p.key}
                        onClick={() => setProvider(p.key)}
                        className={`relative px-5 pb-3 font-display text-[10px] uppercase tracking-[0.3em] transition-colors ${
                          provider === p.key ? "text-ink" : "text-taupe hover:text-cognac"
                        }`}
                      >
                        {p.label}
                        {provider === p.key && (
                          <motion.span layoutId="pay-tab" className="absolute inset-x-0 -bottom-px h-px bg-ink" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <div role="tabpanel">
                  {provider === "stripe" && <StripePay {...payProps} />}
                  {provider === "paypal" && <PayPalPay {...payProps} />}
                  {provider === "demo" && <DemoPay {...payProps} />}
                </div>
                <p className="mt-6 flex items-center gap-2 text-[11px] text-taupe">
                  <Lock className="size-3" strokeWidth={1.25} />
                  Charged in {CURRENCIES[code].name} ({code}). Payments are encrypted and processed by our partners — we never
                  store card details.
                </p>
              </>
            )}
          </Step>
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-10">
            <Summary lines={lines} totals={totals} usdSubtotal={usdSubtotal} />
          </div>
        </aside>
      </div>
    </CheckoutShell>
  );
}

/* ───────────────────────── Chrome ───────────────────────── */

function CheckoutShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-hairline">
        <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[1fr_auto_1fr] items-center px-5 md:h-20 md:px-10">
          <Link
            href="/shop"
            className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe transition-colors hover:text-cognac"
          >
            <ArrowLeft className="size-3.5" strokeWidth={1.25} />
            <span className="hidden sm:inline">Return to shop</span>
          </Link>
          <Link href="/" aria-label="Hittica — home" className="font-serif text-3xl font-light italic tracking-tight text-ink">
            Hittica
          </Link>
          <div className="flex items-center justify-end gap-4">
            <CurrencySelect />
            <span className="hidden items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-taupe md:inline-flex">
              <Lock className="size-3.5" strokeWidth={1.25} /> Secure
            </span>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-[1280px] px-5 pb-28 pt-8 md:px-10 md:pt-14">
        {children}
      </main>
    </div>
  );
}

function CurrencySelect() {
  const { code } = useMoney();
  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Currency</span>
      <select
        value={code}
        onChange={(e) => currencyActions.choose(e.target.value as CurrencyCode)}
        className="appearance-none bg-transparent pr-4 font-display text-[10px] uppercase tracking-[0.25em] text-ink focus:outline-none"
      >
        {CURRENCY_CODES.map((c) => (
          <option key={c} value={c}>
            {CURRENCIES[c].symbol} {c}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 size-3 text-taupe" strokeWidth={1.25} />
    </label>
  );
}

function Stepper({ step }: { step: 1 | 2 | 3 }) {
  const labels = ["Shipping", "Delivery", "Payment"];
  return (
    <ol className="mt-10 grid grid-cols-3 gap-3" aria-label="Checkout progress">
      {labels.map((label, i) => {
        const n = i + 1;
        const state = n < step ? "done" : n === step ? "current" : "todo";
        return (
          <li key={label} aria-current={state === "current" ? "step" : undefined}>
            <div className="h-px w-full bg-ink/10">
              <motion.div
                className="h-px origin-left bg-brass"
                initial={false}
                animate={{ scaleX: state === "todo" ? 0 : 1 }}
                transition={{ duration: 0.8, ease }}
              />
            </div>
            <p
              className={`mt-3 flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] ${
                state === "todo" ? "text-taupe/70" : "text-ink"
              }`}
            >
              {state === "done" ? <Check className="size-3 text-cognac" strokeWidth={1.5} /> : <span className="tabular-nums">0{n}</span>}
              {label}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function Step({
  n,
  title,
  active,
  done,
  onEdit,
  summary,
  children,
}: {
  n: number;
  title: string;
  active: boolean;
  done: boolean;
  onEdit: () => void;
  summary?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`step-${n}`} className="mt-12 border-t border-hairline pt-8 first-of-type:mt-14">
      <header className="flex items-baseline gap-5">
        <span className={`font-serif text-3xl italic transition-colors ${active ? "text-cognac" : "text-taupe/60"}`}>
          0{n}
        </span>
        <h2
          id={`step-${n}`}
          className={`font-display text-[11px] uppercase tracking-[0.35em] ${active || done ? "text-ink" : "text-taupe/70"}`}
        >
          {title}
        </h2>
        {done && !active && (
          <button
            type="button"
            onClick={onEdit}
            className="ml-auto font-display text-[10px] uppercase tracking-[0.3em] text-taupe underline underline-offset-4 hover:text-cognac"
          >
            Edit
          </button>
        )}
      </header>
      <AnimatePresence initial={false}>
        {active && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.55, ease }}
            className="overflow-hidden"
          >
            <div className="pb-2 pt-8">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
      {done && !active && summary && <div className="mt-4 pl-[3.1rem] text-sm leading-relaxed text-ink/70">{summary}</div>}
    </section>
  );
}

/* ───────────────────────── Form pieces ───────────────────────── */

function Field({
  label,
  error,
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  const id = `f-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <label htmlFor={id} className={`block ${className}`}>
      <span className="flex justify-between font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
        {label}
        {error && <span className="normal-case tracking-normal text-cognac">{error}</span>}
      </span>
      <input id={id} aria-invalid={Boolean(error)} {...props} className={`${inputBase} ${error ? "border-cognac" : ""}`} />
    </label>
  );
}

function AddressFields({
  form,
  setForm,
  errors,
  showSave,
  saveAddress,
  setSaveAddress,
}: {
  form: AddressForm;
  setForm: React.Dispatch<React.SetStateAction<AddressForm>>;
  errors: Partial<Record<string, string>>;
  showSave: boolean;
  saveAddress: boolean;
  setSaveAddress: (v: boolean) => void;
}) {
  const set = (k: keyof AddressForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <div className="mt-10 grid gap-x-8 gap-y-6 sm:grid-cols-2">
      <Field label="Full name" autoComplete="name" value={form.name} onChange={set("name")} error={errors.name} className="sm:col-span-2" />
      <Field label="Address" autoComplete="address-line1" value={form.line1} onChange={set("line1")} error={errors.line1} className="sm:col-span-2" />
      <Field label="Apartment, suite (optional)" autoComplete="address-line2" value={form.line2} onChange={set("line2")} className="sm:col-span-2" />
      <Field label="City" autoComplete="address-level2" value={form.city} onChange={set("city")} error={errors.city} />
      <Field label="State / Region" autoComplete="address-level1" value={form.state} onChange={set("state")} />
      <Field label="Postal code" autoComplete="postal-code" value={form.postalCode} onChange={set("postalCode")} error={errors.postalCode} />
      <div className="block">
        <label htmlFor="f-country" className="flex justify-between font-display text-[10px] uppercase tracking-[0.3em] text-taupe">
          Country
          {errors.country && <span className="normal-case tracking-normal text-cognac">{errors.country}</span>}
        </label>
        <span className="relative block">
          <select
            id="f-country"
            autoComplete="country"
            value={form.country}
            onChange={set("country")}
            aria-invalid={Boolean(errors.country)}
            className={`${inputBase} appearance-none pr-6 ${form.country ? "" : "text-taupe/70"} ${errors.country ? "border-cognac" : ""}`}
          >
            <option value="">Select a country</option>
            {SHIPPING_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 top-1/2 size-3.5 -translate-y-1/2 text-taupe" strokeWidth={1.25} />
        </span>
      </div>
      <Field label="Phone (for the courier)" type="tel" autoComplete="tel" value={form.phone} onChange={set("phone")} className="sm:col-span-2" />
      {showSave && (
        <label className="flex items-center gap-3 text-sm text-ink/70 sm:col-span-2">
          <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="accent-ink" />
          Save to my address book
        </label>
      )}
    </div>
  );
}

function ChoiceCard({
  name,
  checked,
  onChange,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label
      className={`relative block cursor-pointer border p-5 transition-[border-color,background-color,box-shadow] duration-300 ${
        checked ? "border-ink bg-cream shadow-studio" : "border-hairline hover:border-ink/40"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden
        className={`absolute right-4 top-4 grid size-4 place-items-center rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-cognac ${
          checked ? "border-ink bg-ink" : "border-ink/30"
        }`}
      >
        {checked && <span className="size-1.5 rounded-full bg-canvas" />}
      </span>
      <span className="block pr-8">{children}</span>
    </label>
  );
}

/* ───────────────────────── Summary ───────────────────────── */

function Summary({ lines, totals, usdSubtotal }: { lines: CartLine[]; totals: Totals; usdSubtotal: number }) {
  const { formatMinor, code, rate } = useMoney();
  const coupon = useCart((s) => s.coupon);
  return (
    <div className="border border-hairline bg-cream p-6 shadow-studio md:p-8">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Order summary</p>
        <p className="text-xs text-taupe">
          {cartCount(lines)} {cartCount(lines) === 1 ? "piece" : "pieces"}
        </p>
      </div>
      <ul className="mt-6 divide-y divide-hairline">
        {lines.map((l, i) => (
          <li key={l.variantId} className="flex gap-4 py-4">
            <span className="relative aspect-[4/5] w-16 shrink-0 overflow-hidden bg-stone">
              <ProductImage src={l.image} alt={l.name} fill sizes="64px" className="object-cover" />
              <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-ink px-1 font-display text-[9px] text-canvas">
                {l.quantity}
              </span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-serif text-lg leading-tight">{l.name}</span>
              <span className="mt-1 text-[11px] text-taupe">
                {l.color}
                {l.size !== "One Size" ? ` · ${l.size}` : ""}
              </span>
            </span>
            <span className="font-display text-xs tabular-nums tracking-[0.08em]">
              {formatMinor(totals.unitPrices[i] * l.quantity)}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 border-t border-hairline pt-6">
        <CouponForm coupon={coupon} subtotal={usdSubtotal} />
      </div>

      <dl className="mt-6 space-y-2 text-sm">
        <div className="flex justify-between text-taupe">
          <dt>Subtotal</dt>
          <dd className="tabular-nums">{formatMinor(totals.subtotal)}</dd>
        </div>
        {totals.discount > 0 && (
          <div className="flex justify-between text-cognac">
            <dt>Discount · {coupon?.code}</dt>
            <dd className="tabular-nums">−{formatMinor(totals.discount)}</dd>
          </div>
        )}
        <div className="flex justify-between text-taupe">
          <dt>Shipping</dt>
          <dd className="tabular-nums">{totals.shipping ? formatMinor(totals.shipping) : "Complimentary"}</dd>
        </div>
        <div className="flex justify-between text-taupe">
          <dt>Duties &amp; taxes</dt>
          <dd>Included</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-hairline pt-4">
          <dt className="font-serif text-2xl">Total</dt>
          <dd className="font-serif text-3xl tabular-nums">
            <span className="mr-2 font-display text-[10px] tracking-[0.25em] text-taupe">{code}</span>
            {formatMinor(totals.total)}
          </dd>
        </div>
      </dl>
      {code !== "USD" && (
        <p className="mt-3 text-[11px] text-taupe">
          House rate: 1 USD = {rate.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} {code}
        </p>
      )}

      <ul className="mt-8 space-y-3 border-t border-hairline pt-6 text-xs text-taupe">
        <li className="flex items-center gap-3">
          <RotateCcw className="size-3.5 text-cognac" strokeWidth={1.25} /> Complimentary returns within 30 days
        </li>
        <li className="flex items-center gap-3">
          <Truck className="size-3.5 text-cognac" strokeWidth={1.25} /> Insured delivery, signature on arrival
        </li>
      </ul>
    </div>
  );
}

function MobileSummary(props: { lines: CartLine[]; totals: Totals; usdSubtotal: number }) {
  const [open, setOpen] = useState(false);
  const { formatMinor } = useMoney();
  return (
    <div className="-mx-5 mb-10 border-y border-hairline bg-cream lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between px-5 py-4"
      >
        <span className="inline-flex items-center gap-2 font-display text-[10px] uppercase tracking-[0.3em] text-cognac">
          {open ? "Hide" : "Show"} order summary
          <ChevronDown className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.25} />
        </span>
        <span className="font-serif text-xl tabular-nums">{formatMinor(props.totals.total)}</span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0 }}
            animate={{ height: "auto" }}
            exit={{ height: 0 }}
            transition={{ duration: 0.45, ease }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-5 [&>div]:border-0 [&>div]:p-0 [&>div]:shadow-none">
              <Summary {...props} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function PlacingVeil() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] grid place-items-center bg-canvas/95 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-6">
        <motion.span
          className="size-14 rounded-full border border-brass border-t-transparent"
          animate={{ rotate: 360 }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
        />
        <p className="font-serif text-3xl italic">Sealing your order…</p>
      </div>
    </motion.div>
  );
}
