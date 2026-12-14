import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { Supply } from "@/components/portal/panels";
import { loadSupply } from "@/lib/portal/queries";
import { requireStaffPage } from "@/lib/portal/session";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  return <Supply items={await loadSupply(staff, id)} mode="staff" ventureId={id} cur="USD" />;
}
export default function Page(props: PageProps<"/admin/ventures/[id]/supply">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} /></Suspense>;
}
