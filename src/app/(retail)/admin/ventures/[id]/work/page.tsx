import { Suspense } from "react";
import { Skeleton } from "@/components/admin/ui";
import { Approvals, Documents, Messages } from "@/components/portal/panels";
import { loadApprovals, loadDocuments, loadMessages } from "@/lib/portal/queries";
import { requireStaffPage } from "@/lib/portal/session";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffPage();
  const { id } = await params;
  const [approvals, docs, msgs] = await Promise.all([loadApprovals(staff, id), loadDocuments(staff, id), loadMessages(staff, id)]);
  return <><Approvals items={approvals} mode="staff" ventureId={id} docs={docs} /><Documents items={docs} ventureId={id} /><Messages items={msgs} ventureId={id} /></>;
}
export default function Page(props: PageProps<"/admin/ventures/[id]/work">) {
  return <Suspense fallback={<Skeleton className="h-96" />}><Content params={props.params} /></Suspense>;
}
