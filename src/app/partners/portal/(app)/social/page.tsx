import { SocialCalendar } from "@/components/portal/finance-panels";
import { calendarFilters } from "@/lib/portal/filters";
import { loadCalendar } from "@/lib/portal/social";
import { requirePortal } from "@/lib/portal/session";
import { partnerMeta } from "@/lib/partners/seo";

export const metadata = partnerMeta("/portal/social", "Social calendar", "Review and approve your social content.");

export default async function Page({ searchParams }: PageProps<"/partners/portal/social">) {
  const { actor, ventureId } = await requirePortal();
  const f = calendarFilters(await searchParams);
  return <SocialCalendar items={await loadCalendar(actor, ventureId, f)} mode="founder" ventureId={ventureId} filters={f} />;
}
