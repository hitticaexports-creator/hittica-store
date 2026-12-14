import { Suspense } from "react";
import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import Reveal from "@/components/partners/Reveal";
import { btnInk, eyebrow } from "@/components/partners/styles";
import { getB2BCounts } from "@/lib/b2b/catalog";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/trade", "B2B Trade", "Wholesale and private-label equestrian and pet leather products. Build one request and receive a quote.");

const CATS = [
  { href: "/trade/equestrian", slug: "equestrian", title: "Equestrian", body: "Saddlery and tack for riding shops, stables and private-label ranges." },
  { href: "/trade/pet", slug: "pet-products", title: "Pet", body: "Leather collars, leads, harnesses and coats for pet-care brands." },
] as const;

async function Cards() {
  const counts = await getB2BCounts();
  return (
    <div className="grid gap-px bg-hairline md:grid-cols-2">
      {CATS.map((c, i) => (
        <Reveal key={c.href} delay={i * 0.1} className="bg-canvas">
          <PLink href={c.href} className="group flex min-h-72 flex-col justify-between p-8 transition-colors duration-500 hover:bg-cream md:p-12">
            <span className={eyebrow}>{counts[c.slug] ? `${counts[c.slug]} listed` : "Listings on request"}</span>
            <span>
              <span className="block font-serif text-5xl font-light transition-colors group-hover:text-cognac">{c.title}</span>
              <span className="mt-3 block max-w-sm text-sm leading-relaxed text-taupe">{c.body}</span>
            </span>
          </PLink>
        </Reveal>
      ))}
    </div>
  );
}

export default function TradePage() {
  return (
    <Page kicker="B2B Trade" title={<>Source by the line, <em className="text-cognac">quote by the request.</em></>}
      intro="Browse the catalogue, add the products you want, and send a single request with quantities per product. There is no cart and no checkout: pricing, minimum quantities and timing come back in your quote.">
      <Suspense fallback={<div className="min-h-72" />}><Cards /></Suspense>
      <div className="mt-12"><PLink href="/trade/rfq" className={btnInk}>Review your quote request</PLink></div>
    </Page>
  );
}
