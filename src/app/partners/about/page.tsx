import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine } from "@/components/partners/styles";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/about", "About", "Hittica Partners: Founders Studio and B2B Trade from the Hittica leather atelier.");

export default function AboutPage() {
  return (
    <Page narrow kicker="About" title={<>The atelier, <em className="text-cognac">opened to partners.</em></>}
      intro="Hittica designs and sells Western-influenced leather accessories. Hittica Partners is the part of the business for people who want to build with us rather than buy from us.">
      <div className="grid gap-8 text-base leading-relaxed text-taupe">
        <p><strong className="font-medium text-ink">Founders Studio</strong> helps new brands launch with real product, packaging and a website, with shared ownership.</p>
        <p><strong className="font-medium text-ink">B2B Trade</strong> supplies retailers, stables and brands with wholesale and private-label leather, equestrian and pet products, quoted line by line.</p>
        <div className="flex flex-wrap gap-3 pt-4"><PLink href="/founders" className={btnInk}>Founders Studio</PLink><PLink href="/trade" className={btnLine}>B2B Trade</PLink></div>
      </div>
    </Page>
  );
}
