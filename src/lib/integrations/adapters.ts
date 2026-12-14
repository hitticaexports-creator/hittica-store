/*
 * Adapter boundary for external sync (sales channels, couriers, payments). Nothing is wired in this build:
 * every adapter reports `connected: false`, and the UI must say so. A future adapter implements `SyncAdapter`,
 * is registered below, and only then can report a connection. Flags stay off without credentials.
 */

export type AdapterKind = "channel" | "courier" | "payment";

export interface SyncAdapter {
  id: string;
  kind: AdapterKind;
  label: string;
  /** Env vars that must all be present before the adapter may run. */
  credentials: readonly string[];
  /** Explicit opt-in flag, so having keys in the environment never starts a sync by itself. */
  flag: string;
  /** True once the code for this source exists (still not "connected" until a sync has actually run). */
  built?: boolean;
  /** Not implemented yet → no `sync`. An adapter with a `sync` function is the only thing that can be "connected". */
  sync?: (ventureId: string) => Promise<{ rows: number; at: Date }>;
}

const ADAPTERS: readonly SyncAdapter[] = [
  { id: "shopify", kind: "channel", label: "Shopify store", credentials: ["SHOPIFY_STORE_DOMAIN", "SHOPIFY_ADMIN_TOKEN", "SHOPIFY_VENTURE_ID"], flag: "PARTNERS_SYNC_SHOPIFY", built: true },
  { id: "meta", kind: "channel", label: "Instagram & Facebook insights", credentials: ["META_ACCESS_TOKEN"], flag: "PARTNERS_SYNC_META" },
  { id: "tiktok", kind: "channel", label: "TikTok analytics", credentials: ["TIKTOK_ACCESS_TOKEN"], flag: "PARTNERS_SYNC_TIKTOK" },
  { id: "courier", kind: "courier", label: "Courier tracking", credentials: ["COURIER_API_KEY"], flag: "PARTNERS_SYNC_COURIER" },
  { id: "stripe", kind: "payment", label: "Stripe reconciliation", credentials: ["STRIPE_SECRET_KEY"], flag: "PARTNERS_SYNC_STRIPE" },
  { id: "paypal", kind: "payment", label: "PayPal reconciliation", credentials: ["PAYPAL_CLIENT_SECRET"], flag: "PARTNERS_SYNC_PAYPAL" },
];

export type AdapterState = "off" | "no_credentials" | "not_built" | "ready";
export type AdapterStatus = { id: string; kind: AdapterKind; label: string; connected: false; state: AdapterState; detail: string };

export function adapterStatuses(env: Record<string, string | undefined> = process.env): AdapterStatus[] {
  return ADAPTERS.map((a) => {
    const missing = a.credentials.filter((k) => !env[k]);
    const flagged = env[a.flag] === "1";
    const [state, detail]: [AdapterState, string] =
      missing.length ? ["no_credentials", "Credentials not provided. Import CSV or enter figures manually."]
      : !flagged ? ["off", `Credentials present but sync is off (set ${a.flag}=1 to enable).`]
      : a.built ? ["ready", "Built and enabled. Run \"Sync Shopify sales\" on the venture's Analytics page; it is read-only and for one pilot venture."] : ["not_built", "Credentials present, but the sync for this source is not built yet."];
    // `connected` is a literal false until a SyncAdapter with a real `sync` exists for this id.
    return { id: a.id, kind: a.kind, label: a.label, connected: false as const, state, detail };
  });
}
