import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { normalizeWhatsAppNumber } from "@/lib/b2b/whatsapp";
import { prisma } from "@/lib/prisma";
import { DEFAULT_SETTINGS, normalizeSettings, SETTING_KEYS, type StoreSettings } from "@/lib/settings";

/** All storefront settings in one cached read; revalidate with tag "settings". */
export async function getStoreSettings(): Promise<StoreSettings> {
  "use cache";
  cacheLife("hours");
  cacheTag("settings");
  try {
    const rows = await prisma.storeSetting.findMany({
      where: { key: { in: Object.values(SETTING_KEYS) } },
      select: { key: true, value: true },
    });
    const settings = normalizeSettings(rows);
    // Deployment fallback: HITTICA_BUSINESS_WHATSAPP applies while no number is saved in Settings.
    return { ...settings, b2bWhatsapp: settings.b2bWhatsapp ?? normalizeWhatsAppNumber(process.env.HITTICA_BUSINESS_WHATSAPP) };
  } catch {
    return { ...DEFAULT_SETTINGS, rates: { ...DEFAULT_SETTINGS.rates }, b2bWhatsapp: normalizeWhatsAppNumber(process.env.HITTICA_BUSINESS_WHATSAPP) };
  }
}
