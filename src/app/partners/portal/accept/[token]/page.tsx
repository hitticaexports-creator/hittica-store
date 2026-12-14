import { Suspense } from "react";
import Page from "@/components/partners/Page";
import AcceptForm from "@/components/portal/AcceptForm";
import { inviteDetails } from "@/lib/portal/ventures";

export const metadata = { title: { absolute: "Portal invitation · Hittica Partners" }, robots: { index: false, follow: false } };

async function Body({ params }: { params: PageProps<"/partners/portal/accept/[token]">["params"] }) {
  const token = (await params).token;
  const d = await inviteDetails(token);
  if (!d) return <p className="border border-hairline bg-cream p-6 text-sm text-taupe">This invitation is no longer valid. Ask the Hittica team for a new one.</p>;
  return <><p className="mb-8 text-sm text-taupe">Setting up the portal for <strong className="font-medium text-ink">{d.venture}</strong> with <strong className="font-medium text-ink">{d.email}</strong>.</p><AcceptForm token={token} email={d.email} /></>;
}

export default function AcceptPage(props: PageProps<"/partners/portal/accept/[token]">) {
  return (
    <Page narrow kicker="Founders Studio · Portal" title={<>Welcome to your <em className="text-cognac">portal.</em></>}>
      <Suspense fallback={<div className="min-h-40" />}><Body params={props.params} /></Suspense>
    </Page>
  );
}
