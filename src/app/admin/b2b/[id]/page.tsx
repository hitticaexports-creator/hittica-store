import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import B2BEditor from "@/components/admin/b2b/B2BEditor";
import B2BProductView from "@/components/b2b/B2BProductView";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminB2BProduct } from "@/lib/admin/queries";
import { toDetail } from "@/lib/b2b/catalog";

export const metadata: Metadata = { title: "B2B listing" };

async function Editor({ params }: { params: PageProps<"/admin/b2b/[id]">["params"] }) {
  const p = await getAdminB2BProduct((await params).id);
  if (!p) notFound();
  const detail = toDetail(p);
  return (
    <>
      <B2BEditor
        id={p.id}
        status={p.status}
        initial={{
          title: p.title,
          summary: p.summary,
          description: p.description,
          category: p.category,
          subcategory: p.subcategory ?? "",
          highlights: detail.highlights,
          customization: detail.customization,
          specifications: detail.specifications,
        }}
        reference={p.reference}
        slug={p.slug}
      />
      <section aria-label="Preview" className="mt-16 border-t border-hairline pt-8">
        <p className="mb-2 font-display text-[10px] uppercase tracking-[0.35em] text-taupe">Preview (as saved)</p>
        <div className="-mx-4 overflow-hidden border border-hairline bg-canvas sm:mx-0">
          <B2BProductView product={detail} preview />
        </div>
      </section>
    </>
  );
}

export default function AdminB2BListingPage(props: PageProps<"/admin/b2b/[id]">) {
  return (
    <>
      <PageHeader eyebrow="B2B" title="Review" italic="listing">
        <Link href="/admin/b2b" className="font-display text-[10px] uppercase tracking-[0.26em] text-taupe hover:text-cognac">← All listings</Link>
      </PageHeader>
      <div className="mt-8">
        <Suspense fallback={<Skeleton className="h-[640px]" />}>
          <Editor params={props.params} />
        </Suspense>
      </div>
    </>
  );
}
