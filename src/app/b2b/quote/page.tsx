import type { Metadata } from "next";
import { Suspense } from "react";
import QuoteForm from "@/components/b2b/QuoteForm";
import { getB2BListingByReference } from "@/lib/b2b/catalog";

export const metadata: Metadata = {
  title: "Request a quote — B2B",
  description: "Wholesale and private-label enquiries for Hittica leather, equestrian and pet products.",
};

async function Form({ searchParams }: { searchParams: PageProps<"/b2b/quote">["searchParams"] }) {
  const sp = await searchParams;
  const ref = (Array.isArray(sp.product) ? sp.product[0] : sp.product) ?? "";
  const listing = ref ? await getB2BListingByReference(ref) : null;
  return <QuoteForm product={listing ? { slug: listing.slug, reference: listing.reference, title: listing.title } : null} />;
}

export default function QuotePage(props: PageProps<"/b2b/quote">) {
  return (
    <main id="main" className="flex-1">
      <div className="mx-auto w-full max-w-[1100px] px-5 pb-28 pt-32 md:px-10 md:pt-40">
        <p className="font-display text-[11px] uppercase tracking-[0.4em] text-cognac">Hittica B2B</p>
        <h1 className="mt-5 font-serif text-[clamp(2.75rem,7vw,5.5rem)] font-light leading-[0.9] tracking-[-0.02em]">
          Request a <em className="text-cognac">quote</em>
        </h1>
        <p className="mt-6 max-w-xl text-sm leading-relaxed text-taupe">
          For business buyers placing wholesale or private-label enquiries. Tell us what you need — pricing, minimum quantities, sample timing and production timing are confirmed in your quote.
        </p>
        <div className="mt-14">
          <Suspense fallback={<div className="min-h-[50svh]" />}>
            <Form searchParams={props.searchParams} />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
