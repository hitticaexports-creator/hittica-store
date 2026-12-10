"use client";

import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, RotateCcw } from "lucide-react";
import { useState, type FormEvent } from "react";
import Toggle from "@/components/admin/Toggle";
import { btnInk, btnQuiet, Field, field, SectionTitle } from "@/components/admin/ui";
import { centsToInput, adminFetch } from "@/lib/client/admin";
import { CURRENCIES, CURRENCY_CODES, DEFAULT_RATES, formatMoney, type CurrencyCode } from "@/lib/currency";
import type { StoreSettings } from "@/lib/settings";

const FOREIGN = CURRENCY_CODES.filter((c) => c !== "USD") as Exclude<CurrencyCode, "USD">[];
const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

function Block({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-6 border-t border-hairline py-10 lg:grid-cols-[280px_1fr] lg:gap-14">
      <div>
        <SectionTitle>{title}</SectionTitle>
        <p className="mt-3 text-sm leading-relaxed text-taupe">{intro}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export default function SettingsForm({ settings, updatedAt }: { settings: StoreSettings; updatedAt: string | null }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.announcement.enabled);
  const [text, setText] = useState(settings.announcement.text);
  const [href, setHref] = useState(settings.announcement.href ?? "");
  const [threshold, setThreshold] = useState(centsToInput(settings.freeShippingThreshold) || "0");
  const [rates, setRates] = useState<Record<string, string>>(Object.fromEntries(FOREIGN.map((c) => [c, String(settings.rates[c])])));
  const [whatsapp, setWhatsapp] = useState(settings.b2bWhatsapp ? `+${settings.b2bWhatsapp}` : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [savedAt, setSavedAt] = useState(updatedAt);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await adminFetch("/api/admin/settings", {
      method: "PUT",
      body: { announcement: { enabled, text, href }, freeShippingThreshold: threshold, rates, b2bWhatsapp: whatsapp },
    });
    setBusy(false);
    if (!res.ok) {
      setMsg({ ok: false, text: res.error });
      return;
    }
    setSavedAt(new Date().toISOString());
    setMsg({ ok: true, text: "Saved — the storefront now uses these settings." });
    router.refresh();
  }

  const thresholdCents = Math.round((Number(threshold) || 0) * 100);

  return (
    <form onSubmit={submit}>
      <Block title="Announcement bar" intro="A slim strip above the storefront header. It folds away as shoppers scroll.">
        <Toggle checked={enabled} onChange={setEnabled} label="Show the announcement bar" />
        <div className="mt-6 grid gap-5 md:grid-cols-[1fr_220px]">
          <Field label="Message" hint={`${text.length}/180`}>
            <input value={text} maxLength={180} onChange={(e) => setText(e.target.value)} disabled={!enabled} className={field} />
          </Field>
          <Field label="Link (optional)" hint="A page on this site, e.g. /shop/bags">
            <input value={href} onChange={(e) => setHref(e.target.value)} placeholder="/shop" disabled={!enabled} className={field} />
          </Field>
        </div>
        <div className="mt-6">
          <p className="mb-2 font-display text-[9px] uppercase tracking-[0.3em] text-taupe">Preview</p>
          <div className={`border border-hairline ${enabled && text.trim() ? "" : "opacity-40"}`}>
            <p className="flex h-8 items-center justify-center gap-2 bg-stone/80 px-4 font-display text-[10px] uppercase tracking-[0.28em] text-ink/80">
              <span className="truncate">{text.trim() || "Announcement text"}</span>
              {href && <ArrowRight className="size-3 shrink-0 text-cognac" strokeWidth={1.5} />}
            </p>
          </div>
        </div>
      </Block>

      <Block title="Shipping" intro="Standard shipping becomes complimentary when the bag (before discounts) reaches this USD value. Express is always charged.">
        <Field label="Free-shipping threshold (USD)" hint={thresholdCents === 0 ? "0 = standard shipping is always free." : `Bags of ${formatMoney(thresholdCents)} or more ship free.`} className="max-w-xs">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-taupe">$</span>
            <input inputMode="decimal" value={threshold} onChange={(e) => setThreshold(e.target.value)} className={`${field} pl-7`} />
          </div>
        </Field>
      </Block>

      <Block title="Exchange rates" intro="House rates used to convert USD catalog prices for shoppers and at checkout. Enter units of each currency per 1 USD. Past orders keep the rate they were charged at.">
        <div className="overflow-x-auto border-y border-hairline" data-lenis-prevent>
          <table className="w-full min-w-[520px] text-sm">
            <thead className="border-b border-hairline">
              <tr className="text-left font-display text-[9px] uppercase tracking-[0.3em] text-taupe">
                <th className="px-3 py-3 font-normal">Currency</th>
                <th className="px-3 py-3 font-normal">Per 1 USD</th>
                <th className="px-3 py-3 font-normal">Default</th>
                <th className="px-3 py-3 text-right font-normal">$185 shows as</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {FOREIGN.map((c) => {
                const n = Number(rates[c]);
                const valid = Number.isFinite(n) && n > 0;
                return (
                  <tr key={c}>
                    <td className="px-3 py-3">
                      <span className="font-display text-xs tracking-[0.18em]">{c}</span>
                      <span className="ml-2 text-xs text-taupe">{CURRENCIES[c].name}</span>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        inputMode="decimal"
                        aria-label={`${c} per 1 USD`}
                        value={rates[c]}
                        onChange={(e) => setRates((r) => ({ ...r, [c]: e.target.value }))}
                        className={`${field} w-28! py-2 tabular-nums ${valid ? "" : "border-cognac"}`}
                      />
                    </td>
                    <td className="px-3 py-3 tabular-nums text-taupe">{DEFAULT_RATES[c]}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{valid ? formatMoney(Math.round(18500 * n), c) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          onClick={() => setRates(Object.fromEntries(FOREIGN.map((c) => [c, String(DEFAULT_RATES[c])])))}
          className={`${btnQuiet} mt-4`}
        >
          <RotateCcw className="size-3" strokeWidth={1.5} /> Reset to defaults
        </button>
      </Block>

      <Block title="B2B WhatsApp" intro="The verified Hittica Business number behind the WhatsApp action on the B2B catalogue. Leave it blank and the action stays hidden — the web quote form is always available.">
        <Field label="Hittica Business number" hint="Include the country code, e.g. +44 7700 900123. Deployments can also set HITTICA_BUSINESS_WHATSAPP." className="max-w-sm">
          <input inputMode="tel" autoComplete="off" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="Not configured — WhatsApp hidden" className={field} />
        </Field>
      </Block>

      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-4 border-t border-hairline bg-canvas/90 px-4 py-4 backdrop-blur-xl sm:-mx-6 sm:px-6 md:-mx-10 md:px-10">
        <p className="text-xs text-taupe" aria-live="polite">
          {msg ? <span className={msg.ok ? "text-ink" : "text-cognac"}>{msg.text}</span> : savedAt ? `Last saved ${stamp.format(new Date(savedAt))}` : "Using defaults"}
        </p>
        <button type="submit" disabled={busy} className={btnInk}>
          {busy && <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} />} Save settings
        </button>
      </div>
    </form>
  );
}
