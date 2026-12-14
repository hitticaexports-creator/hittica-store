import { currentActor } from "@/lib/portal/session";
import { PortalError } from "@/lib/portal/core";
import { readDocument } from "@/lib/portal/portal";

/** Authorised document download: founder of the owning venture or staff. Everything else is a 404. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const actor = await currentActor();
  if (!actor) return new Response("Not found", { status: 404 });
  try {
    const { doc, data } = await readDocument(actor, (await params).id);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": doc.mime,
        "Content-Disposition": `attachment; filename="${doc.fileName.replace(/"/g, "")}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof PortalError) return new Response("Not found", { status: 404 });
    throw e;
  }
}
