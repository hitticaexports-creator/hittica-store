"use client";

import { createContext, useContext } from "react";
import { createStore } from "./createStore";
import {
  BASE_CURRENCY,
  CURRENCY_COOKIE,
  DEFAULT_RATES,
  convertCents,
  formatMoney,
  isCurrencyCode,
  type CurrencyCode,
  type ExchangeRates,
} from "@/lib/currency";

interface CurrencyState {
  code: CurrencyCode;
  /** null until a currency has been detected or picked on this device */
  source: "auto" | "manual" | null;
}

export const currencyStore = createStore<CurrencyState>(
  { code: BASE_CURRENCY, source: null },
  "hittica.currency.v1",
);

function writeCookie(code: CurrencyCode) {
  try {
    document.cookie = `${CURRENCY_COOKIE}=${code}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  } catch {
    /* ignore */
  }
}

export const currency = {
  /** Manual choice from the switcher — always wins over detection. */
  choose(code: CurrencyCode) {
    currencyStore.set({ code, source: "manual" });
    writeCookie(code);
  },
  /** Result of auto-detection — never overrides an earlier choice. */
  detected(code: CurrencyCode) {
    if (currencyStore.get().source) return;
    currencyStore.set({ code, source: "auto" });
    writeCookie(code);
  },
};

/** Exchange rates from the server (StoreSetting), provided once at the root. */
export const RatesContext = createContext<ExchangeRates>(DEFAULT_RATES);

export function useCurrencyCode(): CurrencyCode {
  const code = currencyStore.useStore((s) => s.code);
  return isCurrencyCode(code) ? code : BASE_CURRENCY;
}

/** Everything a component needs to show prices in the visitor's currency. */
export function useMoney() {
  const code = useCurrencyCode();
  const rates = useContext(RatesContext);
  const rate = rates[code] ?? 1;
  return {
    code,
    rate,
    rates,
    /** USD cents → minor units of the active currency */
    convert: (usdCents: number) => convertCents(usdCents, rate),
    /** USD cents → formatted string in the active currency */
    format: (usdCents: number) => formatMoney(convertCents(usdCents, rate), code),
    /** Already-converted minor units → formatted string */
    formatMinor: (minor: number) => formatMoney(minor, code),
  };
}
