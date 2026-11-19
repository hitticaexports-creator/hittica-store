import type { Metadata } from "next";
import { Suspense } from "react";
import SettingsForm from "@/components/admin/settings/SettingsForm";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { getAdminSettings } from "@/lib/admin/queries";

export const metadata: Metadata = { title: "Settings" };

async function Settings() {
  const { settings, updatedAt } = await getAdminSettings();
  return <SettingsForm settings={settings} updatedAt={updatedAt} />;
}

export default function AdminSettingsPage() {
  return (
    <>
      <PageHeader eyebrow="Store" title="Settings" description="Storefront announcement, shipping and currency — saved to the database and applied immediately." />
      <div className="mt-2">
        <Suspense fallback={<Skeleton className="mt-8 h-[640px]" />}>
          <Settings />
        </Suspense>
      </div>
    </>
  );
}
