import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import B2BImport from "@/components/admin/b2b/B2BImport";
import { PageHeader, Pill, Skeleton, th, td } from "@/components/admin/ui";
import ProductImage from "@/components/ui/ProductImage";
import { getAdminB2BProducts } from "@/lib/admin/queries";
import { b2bCategory, b2bSubcategory } from "@/lib/b2b/taxonomy";

export const metadata: Metadata = { title: "B2B Catalogue" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const stamp = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });

async function Listings({ searchParams }: { searchParams: PageProps<"/admin/b2b">["searchParams"] }) {
  const sp = await searchParams;
  const data = await getAdminB2BProducts(one(sp.status).toUpperCase());
  const tabs = [
    { key: null, label: "All", href: "/admin/b2b", n: data.counts.DRAFT + data.counts.PUBLISHED },
    { key: "DRAFT", label: "Drafts", href: "/admin/b2b?status=draft", n: data.counts.DRAFT },
    { key: "PUBLISHED", label: "Published", href: "/admin/b2b?status=published", n: data.counts.PUBLISHED },
  ];
  return (
    <>
      <nav aria-label="Filter by status">
        <ul className="flex gap-1 border-b border-hairline">
          {tabs.map((t) => (
            <li key={t.label}>
              <Link
                href={t.href}
                aria-current={data.status === t.key ? "page" : undefined}
                className={`relative flex items-center gap-2 px-4 py-3 font-display text-[10px] uppercase tracking-[0.24em] ${data.status === t.key ? "text-ink" : "text-taupe hover:text-ink"}`}
              >
                {t.label} <span className="font-sans text-[11px] tracking-normal tabular-nums text-taupe">{t.n}</span>
                <span aria-hidden className={`absolute inset-x-3 -bottom-px h-px bg-brass ${data.status === t.key ? "" : "hidden"}`} />
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {data.rows.length ? (
        <div className="overflow-x-auto" data-lenis-prevent>
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-hairline">
              <tr><th className={th}>Listing</th><th className={th}>Category</th><th className={th}>Status</th><th className={th}>Imported</th></tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {data.rows.map((r) => (
                <tr key={r.id} className="hover:bg-cream/60">
                  <td className={td}>
                    <Link href={`/admin/b2b/${r.id}`} className="flex items-center gap-4">
                      <span className="relative h-16 w-12 shrink-0 bg-stone"><ProductImage src={r.image} alt="" fill sizes="48px" className="object-contain" /></span>
                      <span><span className="block font-serif text-lg leading-tight hover:text-cognac">{r.title}</span><span className="text-xs text-taupe">{r.reference}</span></span>
                    </Link>
                  </td>
                  <td className={td}>{b2bCategory(r.category)?.label}{r.subcategory ? <span className="text-taupe"> · {b2bSubcategory(r.category, r.subcategory)?.label}</span> : null}</td>
                  <td className={td}><Pill status={r.status} /></td>
                  <td className={`${td} text-taupe`}>{stamp.format(new Date(r.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="border-b border-hairline py-16 text-center text-sm text-taupe">No B2B listings yet. Import a ZIP above to create drafts.</p>
      )}
    </>
  );
}

export default function AdminB2BPage(props: PageProps<"/admin/b2b">) {
  return (
    <>
      <PageHeader eyebrow="B2B" title="Catalogue" description="Wholesale listings are quote-only and separate from retail products, prices and checkout. Imports arrive as drafts; you decide what goes public." />
      <div className="mt-8 space-y-10">
        <B2BImport />
        <Suspense fallback={<Skeleton className="h-64" />}>
          <Listings searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
