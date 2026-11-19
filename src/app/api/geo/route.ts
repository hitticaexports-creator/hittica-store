import { headers } from "next/headers";
import { json } from "@/lib/http";

/**
 * Visitor country for currency auto-selection.
 * 1. Edge/CDN country headers (Vercel, Cloudflare, Fastly…)
 * 2. Free IP geolocation (ipapi.co → ipwho.is) for public client IPs
 * Returns { country: null } on localhost/private IPs — the browser then
 * falls back to timezone/locale.
 */

const COUNTRY_HEADERS = ["x-vercel-ip-country", "cf-ipcountry", "x-country-code", "x-geo-country", "cloudfront-viewer-country"];

function isPublicIp(ip: string) {
  if (!ip) return false;
  const v = ip.replace(/^::ffff:/, "");
  if (v === "::1" || v === "127.0.0.1" || v === "localhost") return false;
  if (/^(10|127)\./.test(v)) return false;
  if (/^192\.168\./.test(v)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(v)) return false;
  if (/^169\.254\./.test(v)) return false;
  if (/^(fc|fd|fe80)/i.test(v)) return false;
  return /^[\d.]+$/.test(v) || v.includes(":");
}

async function lookup(ip: string): Promise<string | null> {
  const attempts: Array<() => Promise<string | null>> = [
    async () => {
      const r = await fetch(`https://ipapi.co/${encodeURIComponent(ip)}/country/`, {
        signal: AbortSignal.timeout(2500),
        headers: { "User-Agent": "hittica-store/1.0" },
      });
      const t = (await r.text()).trim();
      return r.ok && /^[A-Z]{2}$/.test(t) ? t : null;
    },
    async () => {
      const r = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
        signal: AbortSignal.timeout(2500),
      });
      const d = (await r.json()) as { success?: boolean; country_code?: string };
      return d.success && d.country_code ? d.country_code : null;
    },
  ];
  for (const attempt of attempts) {
    try {
      const c = await attempt();
      if (c) return c;
    } catch {
      /* try next provider */
    }
  }
  return null;
}

export async function GET() {
  const h = await headers();
  for (const name of COUNTRY_HEADERS) {
    const v = h.get(name);
    if (v && /^[A-Za-z]{2}$/.test(v) && v.toUpperCase() !== "XX") {
      return json({ country: v.toUpperCase(), source: "edge" });
    }
  }

  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim();
  if (!isPublicIp(ip)) return json({ country: null, source: "local" });

  const country = await lookup(ip);
  return json({ country, source: country ? "ip" : "unknown" });
}
