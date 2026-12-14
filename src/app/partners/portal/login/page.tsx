import { redirect } from "next/navigation";
import { Suspense } from "react";
import Page from "@/components/partners/Page";
import PLink from "@/components/partners/PLink";
import LoginForm from "@/components/portal/LoginForm";
import { currentActor } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/login", "Founder login", "Sign in to your Hittica founder portal.");

async function Gate() {
  const a = await currentActor();
  if (a?.role === "FOUNDER") redirect("/portal");
  return null;
}

export default function LoginPage() {
  return (
    <Page narrow kicker="Founders Studio · Portal" title={<>Founder <em className="text-cognac">login.</em></>}
      intro="For founders who have accepted a portal invitation. Access is by invitation only: it follows a signed proposal and is never granted automatically.">
      <Suspense fallback={null}><Gate /></Suspense>
      <LoginForm />
      <p className="mt-8 text-sm text-taupe">Not a founder yet? <PLink href="/apply" className="text-cognac underline underline-offset-4">Start a free application</PLink>.</p>
    </Page>
  );
}
