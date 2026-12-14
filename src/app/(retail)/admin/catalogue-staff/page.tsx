import { Suspense } from "react";
import { redirect } from "next/navigation";
import { catalogueUser } from "@/lib/catalogue-access.server";
import { requireAdmin } from "@/lib/auth";
import { isEmail } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { btnInk, btnLine } from "@/components/admin/ui";

const HOME = "/admin/catalogue-staff";
const MESSAGES: Record<string, string> = {
  granted: "Catalogue access granted.",
  revoked: "Catalogue access removed.",
  missing: "Enter the email of an existing, verified Hittica customer account.",
};

async function changeAccess(data: FormData) {
  "use server";
  const user = await catalogueUser();
  if (user?.role !== "ADMIN") redirect("/login?reason=admin");
  const email = String(data.get("email") ?? "").trim().toLowerCase();
  const action = data.get("action");
  if (!isEmail(email) || (action !== "grant" && action !== "revoke")) redirect(`${HOME}?result=missing`);
  const grant = action === "grant";
  const { count } = await prisma.user.updateMany({
    where: { email, role: grant ? "CUSTOMER" : "CATALOGUE_STAFF", emailVerified: { not: null } },
    data: { role: grant ? "CATALOGUE_STAFF" : "CUSTOMER" },
  });
  redirect(`${HOME}?result=${count ? (grant ? "granted" : "revoked") : "missing"}`);
}

async function Staff({ searchParams }: PageProps<"/admin/catalogue-staff">) {
  await requireAdmin();
  const user = await catalogueUser();
  if (user?.role !== "ADMIN") redirect("/login?reason=admin");
  const members = await prisma.user.findMany({
    where: { role: "CATALOGUE_STAFF" }, select: { id: true, email: true }, orderBy: { email: "asc" },
  });
  const result = (await searchParams).result;
  return (
    <section className="max-w-2xl">
      <h1 className="font-serif text-4xl">Catalogue Staff</h1>
      <p className="mt-2 text-sm text-taupe">Grant access to prepare listings and import drafts. Staff sign in with their own verified Hittica account.</p>
      <form action={changeAccess} className="mt-6 flex flex-wrap items-end gap-3">
        <label className="grid grow gap-2 text-sm">Staff email
          <input name="email" type="email" required maxLength={254} className="border border-hairline bg-cream px-3 py-2" />
        </label>
        <button type="submit" name="action" value="grant" className={btnInk}>Grant access</button>
      </form>
      {typeof result === "string" && Object.hasOwn(MESSAGES, result) && <p role="status" className="mt-4 text-sm">{MESSAGES[result]}</p>}
      <ul className="mt-6 divide-y divide-hairline border-y border-hairline">
        {members.map((member) => <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <span>{member.email}</span>
          <form action={changeAccess}>
            <input type="hidden" name="email" value={member.email} />
            <button type="submit" name="action" value="revoke" className={btnLine}>Remove access</button>
          </form>
        </li>)}
      </ul>
      {members.length === 0 && <p className="mt-3 text-sm text-taupe">No staff accounts have catalogue access.</p>}
    </section>
  );
}

export default function CatalogueStaff(props: PageProps<"/admin/catalogue-staff">) {
  return <Suspense fallback={<p>Loading catalogue staff…</p>}><Staff {...props} /></Suspense>;
}
