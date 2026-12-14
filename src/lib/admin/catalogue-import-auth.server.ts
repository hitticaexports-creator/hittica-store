import "server-only";
import { catalogueUser, isCatalogueOrigin } from "@/lib/catalogue-access.server";
import { fail } from "@/lib/http";

export async function withCatalogueImporter(req: Request, run: (staff: boolean) => Promise<Response>) {
  const user = await catalogueUser();
  if (!user) return fail("Catalogue access required.", 403);
  const staff = user.role === "CATALOGUE_STAFF";
  if (staff && !isCatalogueOrigin(req)) return fail("Open the catalogue workspace to import drafts.", 403);
  try {
    return await run(staff);
  } catch (error) {
    console.error("[catalogue import]", error);
    return fail("The import could not be completed. Check the draft list before trying again.", 500);
  }
}
