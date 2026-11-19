import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import SupportDesk from "@/components/admin/support/SupportDesk";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { statusLabel, TICKET_STATUSES } from "@/lib/admin/constants";
import { getAdminTickets } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Support" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Desk({ searchParams }: { searchParams: PageProps<"/admin/support">["searchParams"] }) {
  const sp = await searchParams;
  const data = await getAdminTickets({ status: one(sp.status).toUpperCase() });
  const all = Object.values(data.counts).reduce((n, c) => n + (c ?? 0), 0);

  return (
    <>
      <nav aria-label="Filter by status" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" data-lenis-prevent>
        <ul className="flex min-w-max gap-1 border-b border-hairline">
          {[null, ...TICKET_STATUSES].map((s) => {
            const active = data.status === s;
            return (
              <li key={s ?? "ALL"}>
                <Link
                  href={s ? `/admin/support?status=${s.toLowerCase()}` : "/admin/support"}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2 px-4 py-3 font-display text-[10px] uppercase tracking-[0.24em] transition-colors ${
                    active ? "text-ink" : "text-taupe hover:text-ink"
                  }`}
                >
                  {s ? statusLabel(s) : "All"}
                  <span className="font-sans text-[11px] tracking-normal text-taupe tabular-nums">{s ? (data.counts[s] ?? 0) : all}</span>
                  <span aria-hidden className={`absolute inset-x-3 -bottom-px h-px bg-brass transition-transform ${active ? "scale-x-100" : "scale-x-0"}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-8">
        <SupportDesk key={data.status ?? "all"} tickets={data.tickets} initialId={one(sp.ticket) || null} />
      </div>
    </>
  );
}

export default function AdminSupportPage(props: PageProps<"/admin/support">) {
  return (
    <>
      <PageHeader eyebrow="Client care" title="Support" italic="desk" description="Reply to clients, set priority and close the loop. Replies appear on the client’s account support page." />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[600px]" />}>
          <Desk searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
