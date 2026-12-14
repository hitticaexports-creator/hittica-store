import "server-only";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Check the stored role on every request so access removal also applies to existing sessions. */
export async function catalogueUser() {
  const session = await getCurrentUser();
  if (!session?.id) return null;
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, email: true, role: true },
  });
  return user?.role === "ADMIN" || user?.role === "CATALOGUE_STAFF" ? user : null;
}

export function isCatalogueOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const site = process.env.NEXTAUTH_URL;
  return !!origin && origin === new URL(site || req.url).origin;
}
