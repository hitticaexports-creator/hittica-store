import FounderApplyForm from "@/components/partners/FounderApplyForm";
import Page from "@/components/partners/Page";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/apply", "Apply — Founders Studio", "A free application to launch your own leather brand with Hittica.");

export default function ApplyPage() {
  return (
    <Page
      narrow
      kicker="Founders Studio · Step 1 of 5"
      title={<>Start your <em className="text-cognac">free application.</em></>}
      intro="Free, and it commits you to nothing. Next comes a discovery conversation, then a written proposal. Nothing is charged until you have signed that proposal and received an invoice."
    >
      <FounderApplyForm />
    </Page>
  );
}
