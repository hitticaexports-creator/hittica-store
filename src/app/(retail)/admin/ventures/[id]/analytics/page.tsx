import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { Analytics } from "@/components/portal/finance-panels";
import ActionForm from "@/components/portal/ActionForm";
import { syncShopifyAction } from "@/lib/portal/actions";
import { shopifyReady } from "@/lib/portal/channel-sync";
import { KINDS, loadAnalytics } from "@/lib/portal/analytics";
import { analyticsFilters, kindFrom } from "@/lib/portal/filters";
import { requireStaffPage } from "@/lib/portal/session";

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const sp = await searchParams;
  const kind = kindFrom(sp), f = analyticsFilters(sp);
  const shop = shopifyReady(id);
  return (
    <>
      {kind === "SALES" && shop.ready && <ActionForm action={syncShopifyAction.bind(null, id) as never} submit="Sync Shopify sales (last 30 days)" line confirm="Pull the last 30 complete days from the linked Shopify store? Read-only; replaces earlier Shopify figures for those days." />}
      <nav className="flex gap-2" aria-label="Data type">{(Object.keys(KINDS) as (keyof typeof KINDS)[]).map((k) => <Link key={k} href={`/admin/ventures/${id}/analytics?kind=${k}`} aria-current={k === kind ? "page" : undefined} className={`border px-3 py-2 font-display text-[10px] uppercase tracking-[0.22em] ${k === kind ? "border-ink text-ink" : "border-hairline text-taupe hover:text-cognac"}`}>{KINDS[k].label}</Link>)}</nav>
      <Analytics kind={kind} data={await loadAnalytics(staff, id, { kind, ...f })} ventureId={id} filters={f} cur="USD" basePath={`/admin/ventures/${id}/analytics`} />
    </>
  );
}
export default function Page(props: PageProps<"/admin/ventures/[id]/analytics">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} searchParams={props.searchParams} /></Suspense>;
}
