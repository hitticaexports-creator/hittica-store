/*
 * Store settings — client-safe shape, defaults and normalisation.
 * Persisted in Prisma `StoreSetting` (one row per key); loaded on the server by
 * `getStoreSettings()` in `settings.server.ts` and shared with the client via
 * `SettingsProvider`.
 */
import { normalizeWhatsAppNumber } from "@/lib/b2b/whatsapp";
import { DEFAULT_RATES, normalizeRates, type ExchangeRates } from "@/lib/currency";

export const SETTING_KEYS = {
  announcement: "announcement.bar",
  freeShipping: "shipping.freeThreshold",
  rates: "currency.rates",
  b2bWhatsapp: "b2b.whatsapp",
} as const;

export interface Announcement {
  enabled: boolean;
  text: string;
  /** Optional internal link, e.g. "/shop/bags" */
  href: string | null;
}

export interface StoreSettings {
  announcement: Announcement;
  /** USD cents; standard shipping is free at or above this pre-discount bag value. */
  freeShippingThreshold: number;
  rates: ExchangeRates;
  /** Hittica Business WhatsApp number as wa.me digits; null hides every WhatsApp action. */
  b2bWhatsapp: string | null;
}

export const DEFAULT_ANNOUNCEMENT: Announcement = {
  enabled: true,
  text: "Complimentary standard shipping on orders over $250 · Hand-finished in small batches",
  href: null,
};

export const DEFAULT_FREE_SHIPPING_THRESHOLD = 25000;

export const DEFAULT_SETTINGS: StoreSettings = {
  announcement: DEFAULT_ANNOUNCEMENT,
  freeShippingThreshold: DEFAULT_FREE_SHIPPING_THRESHOLD,
  rates: { ...DEFAULT_RATES },
  b2bWhatsapp: null,
};

/** Only same-site paths are allowed as announcement links. */
export function safeInternalHref(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s.startsWith("/") && !s.startsWith("//") && s.length <= 200 ? s : null;
}

export function normalizeAnnouncement(raw: unknown): Announcement {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ANNOUNCEMENT };
  const r = raw as Record<string, unknown>;
  return {
    enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_ANNOUNCEMENT.enabled,
    text: typeof r.text === "string" ? r.text.slice(0, 180) : DEFAULT_ANNOUNCEMENT.text,
    href: safeInternalHref(r.href),
  };
}

export function normalizeThreshold(raw: unknown): number {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= 10_000_000 ? n : DEFAULT_FREE_SHIPPING_THRESHOLD;
}

export function normalizeSettings(rows: { key: string; value: unknown }[]): StoreSettings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    announcement: map.has(SETTING_KEYS.announcement)
      ? normalizeAnnouncement(map.get(SETTING_KEYS.announcement))
      : { ...DEFAULT_ANNOUNCEMENT },
    freeShippingThreshold: map.has(SETTING_KEYS.freeShipping)
      ? normalizeThreshold(map.get(SETTING_KEYS.freeShipping))
      : DEFAULT_FREE_SHIPPING_THRESHOLD,
    rates: normalizeRates(map.get(SETTING_KEYS.rates)),
    b2bWhatsapp: normalizeWhatsAppNumber(map.get(SETTING_KEYS.b2bWhatsapp)),
  };
}
