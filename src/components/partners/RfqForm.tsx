"use client";

import { CheckCircle2, Trash2 } from "lucide-react";
import type { FormEvent } from "react";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine, field, label } from "@/components/partners/styles";
import { useSubmit } from "@/components/partners/useSubmit";
import { RFQ_TIMINGS } from "@/lib/partners/journey";
import { rfq, useRfqLines } from "@/lib/partners/rfq-store";

export default function RfqForm({ liveCount }: { liveCount: number }) {
  const general = liveCount === 0;
  const lines = useRfqLines();
  const { phase, error, field: bad, reference, submit } = useSubmit("/api/partners/rfq");

  if (phase === "done") {
    return (
      <div role="status" className="border border-hairline bg-cream p-8 md:p-12">
        <CheckCircle2 className="text-cognac" size={28} />
        <h2 className="mt-5 font-serif text-4xl font-light">Request received.</h2>
        <p className="mt-3 text-sm text-taupe">Your reference</p>
        <p className="mt-1 font-serif text-4xl italic text-cognac">{reference}</p>
        <p className="mt-6 max-w-lg text-sm leading-relaxed text-taupe">We will reply by email with a quote. Pricing, minimum quantities and timing are confirmed in the quote, not before.</p>
        <div className="mt-8"><PLink href="/trade" className={btnLine}>Back to B2B Trade</PLink></div>
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    const ok = await submit({
      company: get("company"), contactName: get("contactName"), email: get("email"), phone: get("phone"), country: get("country"),
      businessType: get("businessType"), timing: get("timing"), customisation: get("customisation"), notes: get("notes"),
      lines: general ? [] : lines.map((l) => ({ reference: l.reference, quantity: l.quantity })), general, website: get("website"),
    });
    if (ok) rfq.clear();
  }

  const err = (k: string) => (bad === k && error ? <p role="alert" className="mt-2 text-xs text-cognac">{error}</p> : null);

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-10">
      {general ? (
        <p className="border border-hairline bg-cream p-5 text-sm leading-relaxed text-taupe">No Equestrian or Pet products are published to quote yet. Send a general enquiry describing what you are looking for and we will reply.</p>
      ) : (
      <section aria-labelledby="rfq-lines">
        <h2 id="rfq-lines" className="font-display text-[11px] uppercase tracking-[0.34em] text-cognac">Products in this request</h2>
        {lines.length === 0 ? (
          <p className="mt-5 border border-dashed border-hairline p-6 text-sm text-taupe">
            No products yet. Browse <PLink href="/trade/equestrian" className="text-cognac underline underline-offset-4">Equestrian</PLink> or <PLink href="/trade/pet" className="text-cognac underline underline-offset-4">Pet</PLink> and choose Add to request.
          </p>
        ) : (
          <ul className="mt-5 divide-y divide-hairline border-y border-hairline">
            {lines.map((l) => (
              <li key={l.reference} className="grid grid-cols-[1fr_auto] items-center gap-4 py-4 sm:grid-cols-[1fr_9rem_auto]">
                <div>
                  <p className="font-serif text-xl leading-tight">{l.title}</p>
                  <p className="mt-1 font-display text-[9px] uppercase tracking-[0.26em] text-taupe">Ref. {l.reference}</p>
                </div>
                <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
                  <label className="sr-only" htmlFor={`q-${l.reference}`}>Quantity for {l.title}</label>
                  <input id={`q-${l.reference}`} inputMode="numeric" placeholder="Quantity (pcs)" value={l.quantity} onChange={(e) => rfq.setQuantity(l.reference, e.target.value)} className={field} />
                </div>
                <button type="button" onClick={() => rfq.remove(l.reference)} aria-label={`Remove ${l.title}`} className="p-2 text-taupe hover:text-cognac sm:col-start-3 sm:row-start-1"><Trash2 size={18} /></button>
              </li>
            ))}
          </ul>
        )}
        {err("lines")}
      </section>
      )}

      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>

      <section className="grid gap-7 md:grid-cols-2" aria-label="Your details">
        <div><label className={label} htmlFor="company">Company</label><input id="company" name="company" required maxLength={120} autoComplete="organization" className={field} />{err("company")}</div>
        <div><label className={label} htmlFor="businessType">Type of business (optional)</label><input id="businessType" name="businessType" maxLength={80} placeholder="Retailer, stable, brand…" className={field} /></div>
        <div><label className={label} htmlFor="contactName">Contact name</label><input id="contactName" name="contactName" required maxLength={100} autoComplete="name" className={field} />{err("contactName")}</div>
        <div><label className={label} htmlFor="email">Business email</label><input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className={field} />{err("email")}</div>
        <div><label className={label} htmlFor="country">Destination country</label><input id="country" name="country" required maxLength={80} autoComplete="country-name" className={field} />{err("country")}</div>
        <div><label className={label} htmlFor="phone">Phone / WhatsApp (optional)</label><input id="phone" name="phone" type="tel" maxLength={30} autoComplete="tel" className={field} />{err("phone")}</div>
        <div className="md:col-span-2">
          <label className={label} htmlFor="timing">When do you need the goods?</label>
          <select id="timing" name="timing" required defaultValue="" className={field}>
            <option value="" disabled>Choose one</option>
            {RFQ_TIMINGS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
          {err("timing")}
        </div>
        <div className="md:col-span-2"><label className={label} htmlFor="customisation">Customisation (optional)</label><textarea id="customisation" name="customisation" rows={3} maxLength={1500} placeholder="Branding, colours, sizes, packaging…" className={field} /></div>
        <div className="md:col-span-2"><label className={label} htmlFor="notes">{general ? "What are you looking for?" : "Anything else (optional)"}</label><textarea id="notes" name="notes" rows={general ? 5 : 3} maxLength={1500} required={general} className={field} />{err("notes")}</div>
      </section>

      {error && !bad && <p role="alert" className="border border-cognac/40 bg-cream p-4 text-sm text-cognac">{error}</p>}
      <div><button type="submit" disabled={phase === "sending" || (!general && lines.length === 0)} className={btnInk}>{phase === "sending" ? "Sending…" : general ? "Send enquiry" : "Send quote request"}</button>
        <p className="mt-3 text-xs text-taupe">This is a request for a quote, not an order. Nothing is charged.</p></div>
    </form>
  );
}
