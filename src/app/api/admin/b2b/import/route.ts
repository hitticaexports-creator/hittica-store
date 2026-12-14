import { expireTags } from "@/lib/admin/api";
import { withCatalogueImporter } from "@/lib/admin/catalogue-import-auth.server";
import { ArchiveError, importRow, MAX_B2B_ZIP_BYTES, parseB2BUpload, previewRow } from "@/lib/b2b/import.server";
import { fail, json } from "@/lib/http";

/**
 * POST multipart { file } to /api/admin/b2b/import
 *   ?mode=preview (default) → validation summary and thumbnails. Writes nothing.
 *   ?mode=import            → saves new rows as DRAFT listings (never published). Repeats are skipped.
 */
export async function POST(req: Request) {
  return withCatalogueImporter(req, async () => {
    const mode = new URL(req.url).searchParams.get("mode") === "import" ? "import" : "preview";

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail("Send the B2B ZIP as multipart/form-data.", 422);
    }
    const file = form.get("file");
    if (!file || typeof file === "string") return fail("Choose the B2B catalogue ZIP.", 422);
    if (!/\.zip$/i.test(file.name)) return fail("Choose the hittica-b2b-catalogue.zip exported by Hittica Listing Preparation.", 422);
    if (file.size > MAX_B2B_ZIP_BYTES) return fail("The ZIP is larger than 20 MiB. Export a smaller batch.", 422);

    let parsed;
    try {
      parsed = await parseB2BUpload(await file.arrayBuffer());
    } catch (error) {
      if (error instanceof ArchiveError) return fail(error.message, 422);
      throw error;
    }

    if (mode === "preview") {
      return json({
        ready: parsed.rows.map((row) => previewRow(row, parsed.files)),
        invalid: parsed.invalid,
        duplicates: parsed.duplicates,
      });
    }

    const results = [];
    for (const row of parsed.rows) results.push(await importRow(row, parsed.files));
    if (results.some((r) => r.status === "created")) expireTags("b2b");
    return json({
      created: results.filter((r) => r.status === "created").length,
      failed: results.filter((r) => r.status === "failed").length,
      invalid: parsed.invalid,
      duplicates: parsed.duplicates,
      results,
    });
  });
}
