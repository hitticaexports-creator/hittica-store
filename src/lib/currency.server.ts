import "server-only";
import type { ExchangeRates } from "@/lib/currency";
import { SETTING_KEYS } from "@/lib/settings";
import { getStoreSettings } from "@/lib/settings.server";

export const RATES_SETTING_KEY = SETTING_KEYS.rates;

/**
 * House exchange rates (units per 1 USD) from `StoreSetting` "currency.rates",
 * merged over sensible defaults. Cached with the other settings (tag "settings").
 */
export async function getExchangeRates(): Promise<ExchangeRates> {
  return (await getStoreSettings()).rates;
}
