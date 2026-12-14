import Page from "@/components/partners/Page";
import { partnerMeta } from "@/lib/partners/seo";
import { PRIVACY_CONSENT_VERSION } from "@/lib/partners/journey";

export const metadata = partnerMeta("/privacy", "Privacy notice", "How Hittica Partners uses the details you send in an application or quote request.");

/** Working text for owner/legal review before release; version is recorded with each application's consent. */
export default function PrivacyPage() {
  return (
    <Page narrow kicker={`Privacy notice · version ${PRIVACY_CONSENT_VERSION}`} title={<>What we do <em className="text-cognac">with your details.</em></>}
      intro="Draft wording pending owner and legal review before this site is released.">
      <div className="grid gap-6 text-sm leading-relaxed text-taupe">
        <p><strong className="font-medium text-ink">What we collect.</strong> The details you type into a founder application or quote request (name, email, country, optional phone, brand and product information), the date and your agreement to this notice, and a one-way hash of your IP address used only to limit repeat submissions.</p>
        <p><strong className="font-medium text-ink">Why.</strong> To reply to you, assess your application or quote, and run the Founders Studio or trade process with you.</p>
        <p><strong className="font-medium text-ink">Who sees it.</strong> The Hittica team. We do not sell your details.</p>
        <p><strong className="font-medium text-ink">Your choices.</strong> Applying is free and commits you to nothing. You can ask us to correct or delete your details by replying to any email we send you or quoting your reference.</p>
      </div>
    </Page>
  );
}
