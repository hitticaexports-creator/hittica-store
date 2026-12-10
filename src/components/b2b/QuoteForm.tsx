"use client";

import Link from "next/link";
import { Check, Loader2 } from "lucide-react";
import { useStoreSettings } from "@/components/shell/SettingsProvider";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import WhatsAppButton from "@/components/b2b/WhatsAppButton";
import { publicUrl } from "@/lib/b2b/whatsapp";
import { waBtn } from "@/components/b2b/styles";
import { btnPrimary, inputBase } from "@/components/ui/atoms";
import { SHIPPING_COUNTRIES } from "@/lib/countries";

export interface QuoteProduct {
  slug: string;
  reference: string;
  title: string;
}

type Errors = Partial<Record<string, string>>;

function Field({ label, error, optional, children, id }: { label: string; error?: string; optional?: boolean; children: ReactNode; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="block font-display text-[10px] uppercase tracking-[0.28em] text-taupe">
        {label} {optional && <span className="normal-case tracking-normal text-taupe/70">(optional)</span>}
      </label>
      {children}
      {error && <p role="alert" className="mt-1.5 text-xs text-cognac">{error}</p>}
    </div>
  );
}

/** Request-a-quote form: company, contact, destination, quantity and requirements, with optional specifics. */
export default function QuoteForm({ product }: { product: QuoteProduct | null }) {
  const uid = useId();
  const id = (n: string) => `${uid}-${n}`;
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState("");
  const [done, setDone] = useState<{ reference: string; email: string } | null>(null);
  const [wa, setWa] = useState({ quantity: "", country: "", name: "", company: "", include: false });

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget).entries());
    const next: Errors = {};
    const qty = String(data.quantity ?? "").replace(/[,\s]/g, "");
    if (!/^\d{1,8}$/.test(qty) || Number(qty) < 1) next.quantity = "Enter a whole number of pieces, 1 or more.";
    if (Object.keys(next).length) {
      setErrors(next);
      return;
    }
    setErrors({});
    setFormError("");
    setBusy(true);
    try {
      const res = await fetch("/api/b2b/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, quantity: qty, sampleRequired: data.sampleRequired === "on", productReference: product?.reference ?? null }),
      });
      const out = (await res.json().catch(() => ({}))) as { reference?: string; error?: string; field?: string | null };
      if (!res.ok) {
        if (out.field) setErrors({ [out.field]: out.error ?? "Please check this field." });
        else setFormError(out.error ?? "We couldn't send your request. Please try again.");
        return;
      }
      setDone({ reference: out.reference ?? "", email: String(data.email ?? "") });
    } catch {
      setFormError("Network error — please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="border border-hairline bg-cream p-8 md:p-12" role="status">
        <span className="grid size-12 place-items-center rounded-full border border-brass text-cognac"><Check className="size-5" strokeWidth={1.25} /></span>
        <h2 className="mt-6 font-serif text-4xl font-light">Thank you — we have your request.</h2>
        <p className="mt-4 max-w-lg text-sm leading-relaxed text-taupe">
          Your reference is <strong className="font-semibold text-ink">{done.reference}</strong>. The Hittica team will review it and reply to{" "}
          <span className="text-ink">{done.email}</span>. Pricing, minimum quantities and timing are confirmed in the quote.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/b2b" className={btnPrimary}>Back to B2B</Link>
        </div>
      </div>
    );
  }

  const waMessage = {
    title: product?.title,
    reference: product?.reference,
    url: product ? publicUrl(`/b2b/product/${product.slug}`) : null,
    quantity: wa.quantity,
    country: wa.country,
    // Only when the buyer ticks the box below — contact details stay out of the link by default.
    from: wa.include ? [wa.name, wa.company].filter(Boolean).join(", ") : null,
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-10">
      {product ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border border-hairline bg-cream px-5 py-4">
          <div>
            <p className="font-display text-[9px] uppercase tracking-[0.3em] text-cognac">Quote for</p>
            <p className="mt-1 font-serif text-2xl">{product.title}</p>
            <p className="font-display text-[9px] uppercase tracking-[0.28em] text-taupe">Ref. {product.reference}</p>
          </div>
          <Link href="/b2b/quote" className="font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac">
            Send a general enquiry instead
          </Link>
        </div>
      ) : (
        <p className="text-sm leading-relaxed text-taupe">
          No product selected — tell us what you are looking for below, or{" "}
          <Link href="/b2b" className="text-cognac underline underline-offset-4">browse the B2B catalogue</Link>.
        </p>
      )}

      {/* Honeypot: hidden from people, irresistible to bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <fieldset className="grid gap-x-8 gap-y-7 md:grid-cols-2">
        <legend className="mb-6 font-display text-[10px] uppercase tracking-[0.34em] text-cognac">Your business</legend>
        <Field id={id("company")} label="Company" error={errors.company}>
          <input id={id("company")} name="company" required maxLength={120} autoComplete="organization" onChange={(e) => setWa((w) => ({ ...w, company: e.target.value }))} className={inputBase} />
        </Field>
        <Field id={id("contactName")} label="Contact name" error={errors.contactName}>
          <input id={id("contactName")} name="contactName" required maxLength={100} autoComplete="name" onChange={(e) => setWa((w) => ({ ...w, name: e.target.value }))} className={inputBase} />
        </Field>
        <Field id={id("email")} label="Business email" error={errors.email}>
          <input id={id("email")} name="email" type="email" required maxLength={254} autoComplete="email" className={inputBase} />
        </Field>
        <Field id={id("phone")} label="Phone / WhatsApp" optional error={errors.phone}>
          <input id={id("phone")} name="phone" type="tel" maxLength={30} autoComplete="tel" className={inputBase} />
        </Field>
        <Field id={id("country")} label="Destination country" error={errors.country}>
          <input id={id("country")} name="country" required maxLength={80} list={id("countries")} autoComplete="country-name" onChange={(e) => setWa((w) => ({ ...w, country: e.target.value }))} className={inputBase} />
          <datalist id={id("countries")}>{SHIPPING_COUNTRIES.map((c) => <option key={c.code} value={c.name} />)}</datalist>
        </Field>
        <Field id={id("quantity")} label="Approximate quantity (pieces)" error={errors.quantity}>
          <input id={id("quantity")} name="quantity" inputMode="numeric" required placeholder="e.g. 200" onChange={(e) => setWa((w) => ({ ...w, quantity: e.target.value }))} className={inputBase} />
        </Field>
      </fieldset>

      <fieldset className="space-y-7">
        <legend className="mb-6 font-display text-[10px] uppercase tracking-[0.34em] text-cognac">What you need</legend>
        <Field id={id("requirements")} label="Your requirements" error={errors.requirements}>
          <textarea id={id("requirements")} name="requirements" required rows={4} maxLength={2000} className={`${inputBase} resize-y`} placeholder="Sizes, finish, use, anything we should know." />
        </Field>
        <div className="grid gap-x-8 gap-y-7 md:grid-cols-2">
          <Field id={id("specs")} label="Preferred specifications" optional>
            <textarea id={id("specs")} name="specs" rows={2} maxLength={1000} className={`${inputBase} resize-y`} />
          </Field>
          <Field id={id("branding")} label="Branding / private label" optional>
            <textarea id={id("branding")} name="branding" rows={2} maxLength={1000} className={`${inputBase} resize-y`} />
          </Field>
          <Field id={id("packaging")} label="Packaging" optional>
            <textarea id={id("packaging")} name="packaging" rows={2} maxLength={1000} className={`${inputBase} resize-y`} />
          </Field>
          <Field id={id("targetDate")} label="Target date" optional error={errors.targetDate}>
            <input id={id("targetDate")} name="targetDate" type="date" className={inputBase} />
          </Field>
        </div>
        <label className="flex items-center gap-3 text-sm text-ink/80">
          <input type="checkbox" name="sampleRequired" className="size-4 accent-[var(--color-cognac)]" /> I would like to request a sample
        </label>
      </fieldset>

      {formError && <p role="alert" className="border border-cognac/40 bg-cream px-4 py-3 text-sm text-cognac">{formError}</p>}

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy && <Loader2 className="size-4 animate-spin" strokeWidth={1.5} />} Send quote request
        </button>
        <WhatsAppButton
          className={waBtn}
          label="Continue on WhatsApp"
          message={waMessage}
        />
      </div>
      <WhatsAppConsent value={wa.include} onChange={(v) => setWa((w) => ({ ...w, include: v }))} />
      <p className="text-xs leading-relaxed text-taupe">
        Used only to answer your request. Business buyers only — we never publish or share your details.
      </p>
    </form>
  );
}

/** Contact details stay out of the WhatsApp link unless the buyer opts in. */
function WhatsAppConsent({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <WhatsAppOnly>
      <label className="flex items-center gap-3 text-xs text-taupe">
        <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--color-cognac)]" />
        Include my name and company in the WhatsApp message
      </label>
    </WhatsAppOnly>
  );
}

function WhatsAppOnly({ children }: { children: ReactNode }) {
  return useStoreSettings().b2bWhatsapp ? <>{children}</> : null;
}
