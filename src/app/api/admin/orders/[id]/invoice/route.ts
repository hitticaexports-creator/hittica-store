import { withAdmin } from "@/lib/admin/api";
import { fail } from "@/lib/http";
import { invoiceFileName } from "@/lib/invoice-pdf";
import { invoicePdfForOrder } from "@/lib/order-emails.server";

/** GET → the same A4 PDF invoice that is emailed to the client. */
export async function GET(_req: Request, ctx: RouteContext<"/api/admin/orders/[id]/invoice">) {
  return withAdmin(async () => {
    const { id } = await ctx.params;
    const result = await invoicePdfForOrder(id);
    if (!result) return fail("Order not found.", 404);
    return new Response(new Uint8Array(result.pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${invoiceFileName(result.orderNumber)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
}
