import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { SocialCalendar } from "@/components/portal/finance-panels";
import { calendarFilters } from "@/lib/portal/filters";
import { requireStaffPage } from "@/lib/portal/session";
import { loadCalendar } from "@/lib/portal/social";

async function Content({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const f = calendarFilters(await searchParams);
  return <SocialCalendar items={await loadCalendar(staff, id, f)} mode="staff" ventureId={id} filters={f} />;
}
export default function Page(props: PageProps<"/admin/ventures/[id]/social">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} searchParams={props.searchParams} /></Suspense>;
}
