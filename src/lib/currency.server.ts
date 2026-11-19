import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { DEFAULT_RATES, normalizeRates, type ExchangeRates } from "@/lib/currency";

export const RATES_SETTING_KEY = "currency.rates";

/**
 * House exchange rates (units per 1 USD) from `StoreSetting` "currency.rates",
 * merged over sensible defaults. Cached; revalidate with tag "settings".
 */
export async function getExchangeRates(): Promise<ExchangeRates> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  try {
    const row = await prisma.storeSetting.findUnique({ where: { key: RATES_SETTING_KEY } });
    return normalizeRates(row?.value);
  } catch {
    return { ...DEFAULT_RATES };
  }
}
