import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import B2BImport from "@/components/admin/b2b/B2BImport";
import BulkUpload from "@/components/admin/products/BulkUpload";
import { requireUser } from "@/lib/auth";
import { CATALOGUE_PREPARATION, CATALOGUE_TOOL_API } from "@/lib/catalogue-access";
import { catalogueUser } from "@/lib/catalogue-access.server";

export const metadata: Metadata = { title: "Listing Preparation | Hittica", robots: { index: false, follow: false } };
const VIEWS = [
  ["retail", "Prepare retail"],
  ["b2b", "Prepare B2B"],
  ["retail-import", "Import retail drafts"],
  ["b2b-import", "Import B2B drafts"],
] as const;

async function Workspace({ searchParams }: PageProps<"/admin/catalogue-preparation">) {
  await requireUser(CATALOGUE_PREPARATION);
  const user = await catalogueUser();
  if (!user) {
    return <main id="main" className="mx-auto max-w-3xl px-6 py-16">Catalogue access is required. Ask your Hittica administrator to grant access to this account.</main>;
  }
  const requested = (await searchParams).view;
  const view = VIEWS.find(([key]) => key === requested)?.[0] ?? "retail";
  const src = view === "b2b" ? `${CATALOGUE_TOOL_API}/b2b` : CATALOGUE_TOOL_API;

  return (
    <main id="main" className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-4xl">Listing Preparation</h1>
          <p className="mt-2 text-sm text-taupe">{user.email}</p>
        </div>
        {user.role === "ADMIN" && <Link href="/admin" className="text-sm underline">Admin dashboard</Link>}
        {user.role === "CATALOGUE_STAFF" && <Link href="/account" className="text-sm underline">My account</Link>}
      </div>
      <nav aria-label="Catalogue workspace" className="my-6 flex flex-wrap gap-2 border-b border-hairline pb-3">
        {VIEWS.map(([key, label]) => (
          <Link key={key} href={`${CATALOGUE_PREPARATION}?view=${key}`} aria-current={view === key ? "page" : undefined}
            className={`border px-4 py-2 text-sm ${view === key ? "border-ink bg-ink text-canvas" : "border-hairline text-taupe hover:text-ink"}`}>
            {label}
          </Link>
        ))}
      </nav>
      {view === "retail-import" ? <BulkUpload zipOnly /> : view === "b2b-import" ? <B2BImport /> : (
        process.env.HITTICA_CATALOGUE_PROXY_TOKEN
          ? <iframe title={view === "b2b" ? "B2B listing preparation" : "Retail listing preparation"} src={src}
              className="h-[82vh] min-h-[580px] w-full border border-hairline" />
          : <p role="status">Listing Preparation is waiting for server configuration.</p>
      )}
    </main>
  );
}

export default function CataloguePreparation(props: PageProps<"/admin/catalogue-preparation">) {
  return <Suspense fallback={<p className="p-8">Loading catalogue workspace…</p>}><Workspace {...props} /></Suspense>;
}
