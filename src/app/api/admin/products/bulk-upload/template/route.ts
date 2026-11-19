import { withAdmin } from "@/lib/admin/api";
import { buildTemplate } from "@/lib/admin/bulk-template.server";

/** GET → hittica-bulk-product-upload-template.xlsx (dropdowns + field guide). */
export async function GET() {
  return withAdmin(async () => {
    const buf = await buildTemplate();
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": 'attachment; filename="hittica-bulk-product-upload-template.xlsx"',
        "Cache-Control": "private, no-store",
      },
    });
  });
}
