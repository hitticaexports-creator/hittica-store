"use client";

import { CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine, field, label } from "@/components/partners/styles";
import { useSubmit } from "@/components/partners/useSubmit";
import { FOUNDER_CATEGORIES, FOUNDER_STAGES, FOUNDER_TRACKS, PRIVACY_CONSENT_VERSION } from "@/lib/partners/journey";

export default function FounderApplyForm() {
  const { phase, error, field: bad, reference, submit } = useSubmit("/api/partners/apply");
  const [cats, setCats] = useState<string[]>([]);

  if (phase === "done") {
    return (
      <div role="status" className="border border-hairline bg-cream p-8 md:p-12">
        <CheckCircle2 className="text-cognac" size={28} />
        <h2 className="mt-5 font-serif text-4xl font-light">Application received.</h2>
        <p className="mt-3 text-sm text-taupe">Your reference</p>
        <p className="mt-1 font-serif text-4xl italic text-cognac">{reference}</p>
        <p className="mt-6 max-w-lg text-sm leading-relaxed text-taupe">
          Keep this reference. The next step is a discovery conversation; nothing is charged and nothing is signed until you have a written proposal. We will contact you by email.
        </p>
        <div className="mt-8"><PLink href="/founders" className={btnLine}>Back to the programme</PLink></div>
      </div>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "");
    await submit({
      fullName: get("fullName"), email: get("email"), country: get("country"), phone: get("phone"), brandName: get("brandName"),
      track: get("track"), stage: get("stage"), categories: cats, audience: get("audience"), message: get("message"),
      consent: f.get("consent") === "on", consentVersion: PRIVACY_CONSENT_VERSION, website: get("website"),
    });
  }

  const err = (k: string) => (bad === k && error ? <p role="alert" className="mt-2 text-xs text-cognac">{error}</p> : null);

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-7">
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="grid gap-7 md:grid-cols-2">
        <div><label className={label} htmlFor="fullName">Full name</label><input id="fullName" name="fullName" required maxLength={100} autoComplete="name" className={field} />{err("fullName")}</div>
        <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required maxLength={254} autoComplete="email" className={field} />{err("email")}</div>
        <div><label className={label} htmlFor="country">Country</label><input id="country" name="country" required maxLength={80} autoComplete="country-name" className={field} />{err("country")}</div>
        <div><label className={label} htmlFor="phone">Phone / WhatsApp (optional)</label><input id="phone" name="phone" type="tel" maxLength={30} autoComplete="tel" className={field} />{err("phone")}</div>
        <div className="md:col-span-2"><label className={label} htmlFor="brandName">Brand name, if you have one (optional)</label><input id="brandName" name="brandName" maxLength={100} className={field} /></div>
      </div>

      <fieldset>
        <legend className={label}>How would you like to start?</legend>
        <div className="grid gap-2">
          {FOUNDER_TRACKS.map(([k, t]) => (
            <label key={k} className="flex cursor-pointer items-center gap-3 border border-hairline bg-cream px-4 py-3 text-sm has-[:checked]:border-cognac">
              <input type="radio" name="track" value={k} required className="accent-[#9a5b25]" />{t}
            </label>
          ))}
        </div>
        {err("track")}
      </fieldset>

      <fieldset>
        <legend className={label}>Products of interest</legend>
        <div className="flex flex-wrap gap-2">
          {FOUNDER_CATEGORIES.map((c) => {
            const on = cats.includes(c);
            return (
              <label key={c} className={`cursor-pointer border px-4 py-2.5 font-display text-[10px] uppercase tracking-[0.22em] transition-colors focus-within:outline-2 focus-within:outline-cognac ${on ? "border-ink bg-ink text-canvas" : "border-hairline bg-cream hover:border-cognac"}`}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => setCats((v) => (on ? v.filter((x) => x !== c) : [...v, c]))} />{c}
              </label>
            );
          })}
        </div>
        {err("categories")}
      </fieldset>

      <div>
        <label className={label} htmlFor="stage">Where is your brand today?</label>
        <select id="stage" name="stage" required defaultValue="" className={field}>
          <option value="" disabled>Choose one</option>
          {FOUNDER_STAGES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        {err("stage")}
      </div>
      <div><label className={label} htmlFor="audience">Who is it for, and where will you sell? (optional)</label><textarea id="audience" name="audience" rows={2} maxLength={500} className={field} /></div>
      <div><label className={label} htmlFor="message">Tell us about your brand idea</label><textarea id="message" name="message" rows={5} required minLength={20} maxLength={2000} className={field} />{err("message")}</div>

      <div>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-taupe">
          <input type="checkbox" name="consent" required className="mt-1 accent-[#9a5b25]" />
          <span>I have read the <PLink href="/privacy" className="text-cognac underline underline-offset-4">privacy notice</PLink> and you may email me about this application. Applying is free and commits me to nothing.</span>
        </label>
        {err("consent")}
      </div>

      {error && !bad && <p role="alert" className="border border-cognac/40 bg-cream p-4 text-sm text-cognac">{error}</p>}
      <div><button type="submit" disabled={phase === "sending"} className={btnInk}>{phase === "sending" ? "Sending…" : "Send application"}</button></div>
    </form>
  );
}
