import { Suspense } from "react";
import Link from "next/link";
import { Badge, Demo, Empty, money, Panel } from "@/components/portal/ui";
import { requireFinancePage } from "@/lib/portal/session";
import { prisma } from "@/lib/prisma";

async function Content() {
  await requireFinancePage();
  const ventures = await prisma.venture.findMany({
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, isDemo: true, accessState: true, currency: true, settlementReserveBps: true,
      invoices: { where: { status: { not: "VOID" } }, select: { kind: true, status: true, totalCents: true, paidCents: true } },
      ledgerEntries: { where: { confirmedAt: null }, select: { id: true } } },
  });
  return (
    <Panel title="Ventures" kicker="Invoices · payments · ledger · settlements">
      {ventures.length === 0 ? <Empty>No ventures yet.</Empty> : (
        <div className="overflow-x-auto" data-lenis-prevent><table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="font-display text-[9px] uppercase tracking-[0.2em] text-taupe"><tr><th className="py-2 pr-4">Venture</th><th className="pr-4">Portal</th><th className="pr-4 text-right">Outstanding</th><th className="pr-4 text-right">Unconfirmed entries</th><th className="pr-4">Settlements</th><th /></tr></thead>
          <tbody>{ventures.map((v) => {
            const out = v.invoices.filter((i) => i.status !== "DRAFT").reduce((s, i) => s + (i.totalCents - i.paidCents), 0);
            return (
              <tr key={v.id} className="border-t border-hairline">
                <td className="py-3 pr-4"><Link href={`/finance/${v.id}`} className="font-serif text-lg hover:text-cognac">{v.name}</Link>{v.isDemo && <Demo />}</td>
                <td className="pr-4"><Badge s={v.accessState} /></td>
                <td className="pr-4 text-right tabular-nums">{money(out, v.currency)}</td>
                <td className="pr-4 text-right tabular-nums">{v.ledgerEntries.length}</td>
                <td className="pr-4">{v.settlementReserveBps === null ? <span className="text-taupe">Terms not recorded</span> : <Badge s="ACTIVE" />}</td>
                <td><Link href={`/finance/${v.id}`} className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac">Open</Link></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      )}
    </Panel>
  );
}
export default function FinanceHome() { return <Suspense fallback={<div className="h-64" />}><Content /></Suspense>; }
