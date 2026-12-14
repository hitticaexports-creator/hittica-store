import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import { btnInk } from "@/components/partners/styles";

export const metadata = { title: { absolute: "Page not found · Hittica Partners" }, robots: { index: false } };

export default function PartnersNotFound() {
  return (
    <Page narrow kicker="404" title={<>That page <em className="text-cognac">isn&rsquo;t here.</em></>}
      intro="Hittica Partners covers Founders Studio and B2B Trade. For the retail collection, visit Hittica's retail site.">
      <PLink href="/" className={btnInk}>Partners home</PLink>
    </Page>
  );
}
