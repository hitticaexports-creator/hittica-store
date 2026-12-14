import { notFound } from "next/navigation";
import { Suspense } from "react";
import Link from "next/link";
import { Billing, Settlements } from "@/components/portal/finance-panels";
import { Demo } from "@/components/portal/ui";
import { loadInvoices, loadLedger, loadSettlements, settlementTerms } from "@/lib/portal/finance";
import { requireFinancePage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireFinancePage();
  const { id } = await params;
  const v = await prisma.venture.findUnique({ where: { id }, select: { name: true, isDemo: true, currency: true } });
  if (!v) notFound();
  const [inv, set, terms, ledger] = await Promise.all([loadInvoices(actor, id), loadSettlements(actor, id), settlementTerms(actor, id), loadLedger(actor, id)]);
  return (
    <>
      <div><Link href="/finance" className="font-display text-[10px] uppercase tracking-[0.24em] text-taupe hover:text-ink">← All ventures</Link><h1 className="mt-2 font-serif text-4xl font-light">{v.name}{v.isDemo && <Demo />}</h1></div>
      <Billing items={inv} mode="staff" ventureId={id} cur={v.currency} />
      <Settlements items={set} mode="staff" ventureId={id} terms={terms} ledger={ledger} currency={v.currency} canAgreeTerms={actor.role === "ADMIN"} />
    </>
  );
}
export default function Page(props: PageProps<"/finance/[id]">) { return <Suspense fallback={<div className="h-96" />}><Content params={props.params} /></Suspense>; }
