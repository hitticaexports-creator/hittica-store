import Link from "next/link";
import { Milestones } from "@/components/portal/panels";
import { Badge, Demo, Panel, when } from "@/components/portal/ui";
import { overview } from "@/lib/portal/portal";
import { loadManager } from "@/lib/portal/ventures";
import { loadTimeline } from "@/lib/portal/queries";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal", "Founder portal", "Your Hittica venture: milestones, approvals, supply and orders.");

function Contact({ name }: { name: string | null }) {
  return <p className="text-sm text-taupe">{name ? <>Your Hittica manager: <span className="text-ink">{name}</span>. </> : "A Hittica manager will be named here once assigned. "}<Link href="/portal/messages" className="text-cognac underline underline-offset-4">Message support</Link></p>;
}

function Onboarding() {
  return (
    <Panel title="Welcome: let's finish onboarding" kicker="Limited access">
      <p className="max-w-2xl text-sm text-taupe">Your portal account is ready. The full workspace (supply orders, stock, customer orders, social, analytics and settlements) opens once your onboarding invoice has been paid and confirmed by Hittica, or Hittica confirms a waiver in writing. Until then you can use billing, messages and documents.</p>
      <div className="mt-5 flex flex-wrap gap-3"><Link href="/portal/billing" className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac underline underline-offset-4">Billing</Link><Link href="/portal/messages" className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac underline underline-offset-4">Messages</Link><Link href="/portal/documents" className="font-display text-[10px] uppercase tracking-[0.24em] text-cognac underline underline-offset-4">Documents</Link></div>
    </Panel>
  );
}

export default async function PortalHome() {
  const { actor, ventureId, accessState } = await requirePortal("onboarding");
  const manager = await loadManager(actor, ventureId);
  if (accessState !== "ACTIVE") return <><Contact name={manager?.name ?? null} /><Onboarding /></>;
  const [o, events] = await Promise.all([overview(actor, ventureId), loadTimeline(actor, ventureId, 8)]);
  const tiles = [
    ["Approvals waiting", o.actions.approvals, "/portal/approvals"],
    ["Quotes to approve", o.actions.quotes, "/portal/supply"],
    ["Customer orders open", o.actions.openOrders, "/portal/orders"],
    ["Returns in progress", o.actions.returns, "/portal/orders"],
  ] as const;
  return (
    <>
      <header>
        <p className="font-display text-[10px] uppercase tracking-[0.34em] text-cognac">Founder portal</p>
        <h1 className="mt-2 font-serif text-4xl font-light md:text-6xl">{o.venture.name}{o.venture.isDemo && <Demo />}</h1>
      </header>
      <Contact name={manager?.name ?? null} />
      <section aria-label="Needs your attention" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {tiles.map(([l, n, h]) => (
          <Link key={l} href={h} className={`border p-4 transition-colors hover:border-cognac ${n ? "border-cognac/50 bg-cream" : "border-hairline"}`}>
            <p className="font-serif text-4xl">{n}</p><p className="mt-1 font-display text-[9px] uppercase tracking-[0.22em] text-taupe">{l}</p>
          </Link>
        ))}
      </section>
      <Milestones items={o.milestones} mode="founder" ventureId={ventureId} />
      <Panel title="Recent activity" kicker="Audit trail">
        <ul className="grid gap-2 text-sm">{events.map((e) => <li key={e.id} className="flex flex-wrap gap-x-3"><span className="text-taupe">{when(e.at)}</span><span>{e.action.replace(".", " · ").replace(/_/g, " ")}</span><Badge s={e.actorType} /></li>)}</ul>
      </Panel>
    </>
  );
}
