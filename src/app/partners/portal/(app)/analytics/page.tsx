import Link from "next/link";
import { Analytics } from "@/components/portal/finance-panels";
import { KINDS, loadAnalytics } from "@/lib/portal/analytics";
import { analyticsFilters, kindFrom } from "@/lib/portal/filters";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/analytics", "Sales & social analytics", "Sales, ad and social figures for your venture.");

export default async function Page({ searchParams }: PageProps<"/partners/portal/analytics">) {
  const { actor, ventureId } = await requirePortal();
  const sp = await searchParams;
  const kind = kindFrom(sp), f = analyticsFilters(sp);
  return (
    <>
      <nav className="flex gap-2" aria-label="Data type">{(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => <Link key={k} href={`/portal/analytics?kind=${k}`} aria-current={k === kind ? "page" : undefined} className={`border px-3 py-2 font-display text-[10px] uppercase tracking-[0.22em] ${k === kind ? "border-ink text-ink" : "border-hairline text-taupe hover:text-cognac"}`}>{KINDS[k].label}</Link>)}</nav>
      <Analytics kind={kind} data={await loadAnalytics(actor, ventureId, { kind, ...f })} ventureId={ventureId} filters={f} cur="USD" basePath="/portal/analytics" />
    </>
  );
}
