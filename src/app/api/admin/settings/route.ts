import { dollarsToCents, expireTags, withAdmin } from "@/lib/admin/api";
import { CURRENCY_CODES, DEFAULT_RATES, type ExchangeRates } from "@/lib/currency";
import { fail, json, readBody } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { safeInternalHref, SETTING_KEYS } from "@/lib/settings";

/**
 * Save store settings:
 * { announcement: { enabled, text, href }, freeShippingThreshold: "250", rates: { EUR, GBP, CAD, AUD } }
 */
export async function PUT(req: Request) {
  return withAdmin(async () => {
    const body = await readBody(req);
    if (!body) return fail("Invalid request");

    const a = (body.announcement ?? {}) as Record<string, unknown>;
    const text = typeof a.text === "string" ? a.text.trim() : "";
    if (text.length > 180) return fail("Keep the announcement under 180 characters.");
    const rawHref = typeof a.href === "string" ? a.href.trim() : "";
    const href = rawHref ? safeInternalHref(rawHref) : null;
    if (rawHref && !href) return fail("The announcement link must be a page on this site, e.g. /shop/bags.");
    const enabled = a.enabled === true;
    if (enabled && !text) return fail("Write the announcement text, or switch the bar off.");

    const threshold = dollarsToCents(body.freeShippingThreshold);
    if (threshold === null || threshold > 10_000_000) return fail("Free-shipping threshold must be a USD amount (0 = always free).");

    const r = (body.rates ?? {}) as Record<string, unknown>;
    const rates = { ...DEFAULT_RATES } as ExchangeRates;
    for (const code of CURRENCY_CODES) {
      if (code === "USD") continue;
      const n = Number(r[code]);
      if (!Number.isFinite(n) || n < 0.01 || n > 1000) return fail(`${code} rate must be a positive number of ${code} per 1 USD.`);
      rates[code] = Math.round(n * 10000) / 10000;
    }
    rates.USD = 1;

    const rows = [
      { key: SETTING_KEYS.announcement, group: "marketing", value: { enabled, text, href } },
      { key: SETTING_KEYS.freeShipping, group: "shipping", value: threshold },
      { key: SETTING_KEYS.rates, group: "currency", value: rates },
    ];
    await prisma.$transaction(
      rows.map((row) =>
        prisma.storeSetting.upsert({
          where: { key: row.key },
          create: row,
          update: { value: row.value, group: row.group },
        }),
      ),
    );
    expireTags("settings");
    return json({ ok: true, settings: { announcement: { enabled, text, href }, freeShippingThreshold: threshold, rates } });
  });
}
