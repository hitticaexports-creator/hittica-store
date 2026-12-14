import { KINDS, type Kind } from "@/lib/portal/analytics";

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export const kindFrom = (sp: Raw): Kind => (one(sp.kind) && one(sp.kind)! in KINDS ? (one(sp.kind) as Kind) : "SALES");
export const analyticsFilters = (sp: Raw) => ({ channel: one(sp.channel)?.slice(0, 30), from: one(sp.from), to: one(sp.to) });
export const calendarFilters = (sp: Raw) => ({ month: one(sp.month), channel: one(sp.channel), status: one(sp.status) });
