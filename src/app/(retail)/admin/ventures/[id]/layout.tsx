import Link from "next/link";
import { Suspense, type ReactNode } from "react";

const TABS = [["", "Overview"], ["/work", "Approvals & documents"], ["/supply", "Supply orders"], ["/fulfilment", "Stock & orders"], ["/finance", "Finance"], ["/social", "Social"], ["/analytics", "Analytics"]] as const;
const tab = "whitespace-nowrap px-3 py-3 font-display text-[10px] uppercase tracking-[0.22em]";

async function Tabs({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <>{TABS.map(([h, l]) => <Link key={h} href={`/admin/ventures/${id}${h}`} className={`${tab} text-ink hover:text-cognac`}>{l}</Link>)}</>;
}

export default function VentureLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  return (
    <>
      <nav aria-label="Venture sections" className="-mx-4 flex overflow-x-auto border-b border-hairline px-4 sm:mx-0 sm:px-0" data-lenis-prevent>
        <Link href="/admin/ventures" className={`${tab} text-taupe hover:text-ink`}>← All founders</Link>
        <Suspense fallback={null}><Tabs params={params} /></Suspense>
      </nav>
      <div className="mt-8 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">{children}</div>
    </>
  );
}
