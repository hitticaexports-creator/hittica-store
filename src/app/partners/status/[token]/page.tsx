import { Suspense } from "react";
import Page from "@/components/partners/Page";
import { FOUNDER_JOURNEY } from "@/lib/partners/journey";
import { statusByToken } from "@/lib/portal/ventures";

export const metadata = { title: { absolute: "Application status · Hittica Partners" }, robots: { index: false, follow: false } };

async function Body({ params }: { params: PageProps<"/partners/status/[token]">["params"] }) {
  const s = await statusByToken((await params).token);
  if (!s) return <p className="border border-hairline bg-cream p-6 text-sm text-taupe">This link is no longer valid. Ask the Hittica team for a new one.</p>;
  const idx = (FOUNDER_JOURNEY as readonly string[]).indexOf(s.status);
  return (
    <>
      <p className="font-serif text-4xl italic text-cognac">{s.reference}</p>
      <p className="mt-2 text-sm text-taupe">Current stage: <strong className="font-medium text-ink">{s.label}</strong> · updated {new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(s.updated)}</p>
      <ol className="mt-8 grid gap-2">
        {FOUNDER_JOURNEY.map((j, i) => <li key={j} className={`border px-4 py-3 text-sm ${i === idx ? "border-cognac text-ink" : i < idx ? "border-hairline text-taupe line-through" : "border-hairline text-taupe"}`}>{j.replace(/_/g, " ").toLowerCase()}</li>)}
      </ol>
    </>
  );
}

export default function StatusPage(props: PageProps<"/partners/status/[token]">) {
  return (
    <Page narrow kicker="Founders Studio" title={<>Application <em className="text-cognac">status.</em></>}>
      <Suspense fallback={<div className="min-h-40" />}><Body params={props.params} /></Suspense>
    </Page>
  );
}
