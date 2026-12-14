import { after } from "next/server";
import { expireTags } from "@/lib/admin/api";
import { withCatalogueImporter } from "@/lib/admin/catalogue-import-auth.server";
import { createAllocator, importRow, parseWorkbook, type RowResult } from "@/lib/admin/bulk-import.server";
import { importGrouped, MAX_GROUPED_BYTES, parseGroupedUpload, previewGrouped } from "@/lib/admin/grouped-import.server";
import { fail, json } from "@/lib/http";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

async function readUpload(req: Request, staff: boolean) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new Error("Send a workbook or grouped ZIP as multipart/form-data.");
  }
  const file = form.get("file");
  if (!file || typeof file === "string") throw new Error("Choose an Excel workbook or grouped ZIP.");
  if (/\.zip$/i.test(file.name)) {
    if (file.size > MAX_GROUPED_BYTES) throw new Error("The ZIP is larger than 20 MB. Export a smaller batch.");
    const { rows, files, invalid, duplicates } = await parseGroupedUpload(await file.arrayBuffer());
    return {
      invalid,
      duplicates,
      rows: rows.map((row) => ({
        preview: previewGrouped(row),
        run: (alloc: Awaited<ReturnType<typeof createAllocator>>) => importGrouped(row, files, alloc),
      })),
    };
  }
  if (staff) throw new Error("Choose a grouped ZIP from Listing Preparation.");
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Choose an .xlsx workbook or a grouped .zip file.");
  if (file.size > MAX_FILE_BYTES) throw new Error("The workbook is larger than 5 MB.");
  const { rows, invalid, duplicates } = await parseWorkbook(await file.arrayBuffer());
  return {
    invalid,
    duplicates,
    rows: rows.map((row) => ({
      preview: {
        row: row.row,
        name: row.name,
        category: row.category,
        price: row.price,
        stock: row.stock,
        color: row.color,
        sizes: row.sizes,
        images: 1 + row.gallery.length,
        isActive: row.isActive,
        featured: row.featured,
        heroFeatured: row.heroFeatured,
      },
      run: (alloc: Awaited<ReturnType<typeof createAllocator>>) => importRow(row, alloc),
    })),
  };
}

/**
 * POST multipart { file } to /api/admin/products/bulk-upload
 *   ?mode=preview (default) → JSON validation summary; downloads nothing, creates nothing.
 *   ?mode=import            → NDJSON stream: {type:"start"} · {type:"row",…} per product · {type:"done", summary}.
 *                             Streaming keeps long imports alive behind Nginx's 60 s proxy timeout.
 */
export async function POST(req: Request) {
  return withCatalogueImporter(req, async (staff) => {
    const mode = new URL(req.url).searchParams.get("mode") === "import" ? "import" : "preview";

    let parsed;
    try {
      parsed = await readUpload(req, staff);
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Couldn't read the product upload.", 422);
    }

    if (mode === "preview") {
      return json({
        ready: parsed.rows.map((entry) => entry.preview),
        invalid: parsed.invalid,
        duplicates: parsed.duplicates,
      });
    }

    // Cache expiry must run inside the request scope: revalidateTag called from the
    // stream body (after the Response is returned) is silently ignored. `after()` keeps
    // the scope alive and waits for the import to finish.
    let finished!: (slugs: string[]) => void;
    const importDone = new Promise<string[]>((resolve) => (finished = resolve));
    after(async () => {
      const slugs = await importDone;
      if (slugs.length) expireTags("products", ...slugs.map((s) => `product:${s}`));
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (o: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`));
        const results: RowResult[] = [];
        send({ type: "start", total: parsed.rows.length, invalid: parsed.invalid, duplicates: parsed.duplicates });
        try {
          const alloc = await createAllocator();
          for (const row of parsed.rows) {
            const result = await row.run(alloc);
            results.push(result);
            send({ type: "row", ...result });
          }
        } catch (err) {
          send({ type: "error", message: err instanceof Error ? err.message : "Import stopped unexpectedly." });
        } finally {
          const created = results.filter((r) => r.status === "created");
          finished(created.flatMap((r) => (r.status === "created" ? [r.slug] : [])));
          send({
            type: "done",
            created: created.length,
            failed: results.filter((r) => r.status === "failed").length,
            invalid: parsed.invalid.length,
            skipped: parsed.duplicates.length,
          });
          controller.close();
        }
      },
    });
    return new Response(stream, {
      headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
    });
  });
}
