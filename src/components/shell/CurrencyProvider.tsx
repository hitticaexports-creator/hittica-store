"use client";

import { useEffect, type ReactNode } from "react";
import { currency, currencyStore, RatesContext } from "@/lib/client/currency";
import { currencyForCountry, guessCurrencyFromBrowser, type ExchangeRates } from "@/lib/currency";

/**
 * Provides house exchange rates and, on a visitor's first visit, picks their
 * currency: IP geolocation (server route) → browser timezone/locale fallback.
 */
export default function CurrencyProvider({ rates, children }: { rates: ExchangeRates; children: ReactNode }) {
  useEffect(() => {
    if (currencyStore.get().source) return;
    const ctrl = new AbortController();
    (async () => {
      let code = null;
      try {
        const res = await fetch("/api/geo", { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { country?: string | null };
          if (data.country) code = currencyForCountry(data.country);
        }
      } catch {
        if (ctrl.signal.aborted) return;
      }
      currency.detected(code ?? guessCurrencyFromBrowser());
    })();
    return () => ctrl.abort();
  }, []);

  return <RatesContext.Provider value={rates}>{children}</RatesContext.Provider>;
}
