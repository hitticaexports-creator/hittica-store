import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import { btnInk, btnLine } from "@/components/partners/styles";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal", "Founder login", "Sign in to your Hittica founder portal.");

/** Phase 2 destination: portal sign-in lands here. No authentication is wired yet. */
export default function PortalPage() {
  return (
    <Page narrow kicker="Founders Studio · Portal" title={<>Founder <em className="text-cognac">login.</em></>}
      intro="The founder portal opens once your proposal is signed and invoiced: milestones, approvals and documents in one place. Sign-in is not live yet, so there is nothing to log in to today.">
      <div className="border border-hairline bg-cream p-8">
        <p className="text-sm leading-relaxed text-taupe">Not a founder yet? Start with a free application. If you have already applied, we will email you when your portal is ready.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <PLink href="/apply" className={btnInk}>Apply</PLink>
          <PLink href="/founders" className={btnLine}>About the programme</PLink>
        </div>
      </div>
    </Page>
  );
}
