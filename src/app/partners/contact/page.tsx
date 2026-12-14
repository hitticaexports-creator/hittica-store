import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine } from "@/components/partners/styles";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/contact", "Contact", "How to reach Hittica Partners.");

export default function ContactPage() {
  return (
    <Page narrow kicker="Contact" title={<>Start with <em className="text-cognac">the right form.</em></>}
      intro="Both enquiries go straight to the team and get a stable reference, so nothing gets lost. Use the one that fits.">
      <div className="grid gap-px bg-hairline md:grid-cols-2">
        <div className="bg-canvas p-8"><h2 className="font-serif text-3xl">Founders</h2><p className="mt-3 text-sm leading-relaxed text-taupe">Planning a leather brand? Apply for free; the message field takes any questions.</p><div className="mt-6"><PLink href="/apply" className={btnInk}>Apply</PLink></div></div>
        <div className="bg-canvas p-8"><h2 className="font-serif text-3xl">Trade buyers</h2><p className="mt-3 text-sm leading-relaxed text-taupe">Sourcing for a shop, stable or brand? Send a request for quote; add notes for anything else.</p><div className="mt-6"><PLink href="/trade/rfq" className={btnLine}>Request a quote</PLink></div></div>
      </div>
    </Page>
  );
}
