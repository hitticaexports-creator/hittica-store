import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import EnquiryList from "@/components/admin/b2b/EnquiryList";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminB2BEnquiries } from "@/lib/admin/queries";
import { ENQUIRY_STATUSES, enquiryStatusLabel } from "@/lib/b2b/taxonomy";

export const metadata: Metadata = { title: "B2B Enquiries" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Queue({ searchParams }: { searchParams: PageProps<"/admin/b2b/enquiries">["searchParams"] }) {
  const raw = one((await searchParams).status).toUpperCase();
  const status = (ENQUIRY_STATUSES as readonly string[]).includes(raw) ? raw : undefined;
  const data = await getAdminB2BEnquiries(status);
  const all = Object.values(data.counts).reduce((n, c) => n + c, 0);
  return (
    <>
      <nav aria-label="Filter by status" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" data-lenis-prevent>
        <ul className="flex min-w-max gap-1 border-b border-hairline">
          {[null, ...ENQUIRY_STATUSES].map((s) => {
            const active = data.status === s;
            return (
              <li key={s ?? "ALL"}>
                <Link
                  href={s ? `/admin/b2b/enquiries?status=${s.toLowerCase()}` : "/admin/b2b/enquiries"}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex items-center gap-2 px-4 py-3 font-display text-[10px] uppercase tracking-[0.24em] ${active ? "text-ink" : "text-taupe hover:text-ink"}`}
                >
                  {s ? enquiryStatusLabel(s) : "All"}
                  <span className="font-sans text-[11px] tracking-normal tabular-nums text-taupe">{s ? (data.counts[s] ?? 0) : all}</span>
                  <span aria-hidden className={`absolute inset-x-3 -bottom-px h-px bg-brass ${active ? "" : "hidden"}`} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <EnquiryList rows={data.rows} />
    </>
  );
}

export default function AdminB2BEnquiriesPage(props: PageProps<"/admin/b2b/enquiries">) {
  return (
    <>
      <PageHeader eyebrow="B2B" title="Enquiries" description="Quote requests from business buyers. Reply by email, then move each one along the queue." />
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Queue searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
