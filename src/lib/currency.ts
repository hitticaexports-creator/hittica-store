/*
 * Central money helpers — safe on server and client.
 *
 * Catalog prices are stored once, in USD minor units (cents). Every visible
 * price is converted with the house exchange rates (Prisma `StoreSetting`
 * "currency.rates", loaded by `getExchangeRates()` in `currency.server.ts`)
 * and formatted here, so cards, PDP, bag, checkout and orders agree to the cent.
 */

export const CURRENCY_CODES = ["USD", "EUR", "GBP", "CAD", "AUD"] as const;
export type CurrencyCode = (typeof CURRENCY_CODES)[number];

export const BASE_CURRENCY: CurrencyCode = "USD";

export const CURRENCIES: Record<CurrencyCode, { code: CurrencyCode; symbol: string; name: string }> = {
  USD: { code: "USD", symbol: "$", name: "US Dollar" },
  EUR: { code: "EUR", symbol: "€", name: "Euro" },
  GBP: { code: "GBP", symbol: "£", name: "British Pound" },
  CAD: { code: "CAD", symbol: "C$", name: "Canadian Dollar" },
  AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar" },
};

/** Units of each currency per 1 USD. Fallback when StoreSetting has no rates. */
export const DEFAULT_RATES: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  CAD: 1.37,
  AUD: 1.52,
};

export type ExchangeRates = Record<CurrencyCode, number>;

export function isCurrencyCode(v: unknown): v is CurrencyCode {
  return typeof v === "string" && (CURRENCY_CODES as readonly string[]).includes(v);
}

/** Merge an untrusted rates object (e.g. StoreSetting JSON) over the defaults. */
export function normalizeRates(raw: unknown): ExchangeRates {
  const rates = { ...DEFAULT_RATES };
  if (raw && typeof raw === "object") {
    for (const code of CURRENCY_CODES) {
      const n = Number((raw as Record<string, unknown>)[code]);
      if (Number.isFinite(n) && n > 0) rates[code] = n;
    }
  }
  rates.USD = 1;
  return rates;
}

/** Convert USD cents to the target currency's minor units (rounded half-up). */
export function convertCents(usdCents: number, rate: number): number {
  return Math.round(usdCents * rate);
}

const numberFormats = new Map<string, Intl.NumberFormat>();
function numberFormat(digits: number) {
  const key = String(digits);
  let f = numberFormats.get(key);
  if (!f) {
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
    numberFormats.set(key, f);
  }
  return f;
}

/**
 * Format an amount that is ALREADY in `currency` minor units,
 * e.g. formatMoney(17020, "EUR") → "€170.20", formatMoney(18500, "CAD") → "C$185".
 * Whole amounts drop the ".00" for a quieter, editorial look.
 */
export function formatMoney(minor: number, currency: string = BASE_CURRENCY): string {
  const meta = isCurrencyCode(currency) ? CURRENCIES[currency] : null;
  const negative = minor < 0;
  const abs = Math.abs(minor);
  const digits = abs % 100 === 0 ? 0 : 2;
  const body = numberFormat(digits).format(abs / 100);
  const out = meta ? `${meta.symbol}${body}` : `${body} ${currency}`;
  return negative ? `−${out}` : out;
}

/** Convert USD cents and format in the target currency in one step. */
export function formatConverted(usdCents: number, currency: CurrencyCode, rates: ExchangeRates): string {
  return formatMoney(convertCents(usdCents, rates[currency] ?? 1), currency);
}

/** Major-unit string for payment APIs, e.g. 17020 → "170.20". */
export function toMajorString(minor: number): string {
  return (minor / 100).toFixed(2);
}

// ───────────────────────── Region → currency ─────────────────────────

const EURO_COUNTRIES = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT",
  "SK", "SI", "ES", "AD", "MC", "SM", "VA", "ME", "XK",
]);

/** ISO-3166 alpha-2 country → supported currency (USD for everything else). */
export function currencyForCountry(country: string | null | undefined): CurrencyCode {
  const c = (country ?? "").toUpperCase();
  if (EURO_COUNTRIES.has(c)) return "EUR";
  if (c === "GB" || c === "UK" || c === "GG" || c === "JE" || c === "IM") return "GBP";
  if (c === "CA") return "CAD";
  if (c === "AU") return "AUD";
  return "USD";
}

/** Best guess from an IANA timezone (used when IP geolocation isn't available). */
export function countryForTimezone(tz: string | undefined): string | null {
  if (!tz) return null;
  if (tz === "Europe/London" || tz === "Europe/Belfast" || tz === "Europe/Guernsey" || tz === "Europe/Jersey" || tz === "Europe/Isle_of_Man")
    return "GB";
  if (tz.startsWith("Australia/")) return "AU";
  const canada = ["Toronto", "Vancouver", "Montreal", "Edmonton", "Winnipeg", "Halifax", "Regina", "St_Johns", "Moncton", "Whitehorse", "Yellowknife", "Iqaluit"];
  if (tz.startsWith("America/") && canada.includes(tz.slice(8))) return "CA";
  if (tz.startsWith("Canada/")) return "CA";
  const euro: Record<string, string> = {
    Paris: "FR", Berlin: "DE", Madrid: "ES", Rome: "IT", Amsterdam: "NL", Brussels: "BE", Vienna: "AT",
    Dublin: "IE", Lisbon: "PT", Helsinki: "FI", Athens: "GR", Luxembourg: "LU", Malta: "MT",
    Bratislava: "SK", Ljubljana: "SI", Zagreb: "HR", Tallinn: "EE", Riga: "LV", Vilnius: "LT",
    Monaco: "MC", Andorra: "AD", San_Marino: "SM", Vatican: "VA", Podgorica: "ME", Busingen: "DE",
  };
  if (tz.startsWith("Europe/")) return euro[tz.slice(7)] ?? null;
  if (tz === "Asia/Nicosia" || tz === "Asia/Famagusta") return "CY";
  return null;
}

/**
 * Browser-side fallback (localhost, blocked geolocation): timezone first,
 * then the region subtag of the preferred languages, e.g. "en-GB" → GB.
 */
export function guessCurrencyFromBrowser(): CurrencyCode {
  if (typeof window === "undefined") return BASE_CURRENCY;
  let tz: string | undefined;
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    /* ignore */
  }
  const fromTz = countryForTimezone(tz);
  if (fromTz) return currencyForCountry(fromTz);

  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const lang of langs) {
    const region = lang?.split(/[-_]/)[1];
    if (region && region.length === 2) {
      const cur = currencyForCountry(region);
      if (cur !== "USD" || region.toUpperCase() === "US") return cur;
    }
  }
  return BASE_CURRENCY;
}

export const CURRENCY_COOKIE = "hittica_currency";
