import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Serves admin uploads from /public/uploads/.
 * `next start` only serves public files that existed at build time, so photos
 * uploaded later fall through to this handler (in dev the static file wins).
 */
const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
};

export async function GET(_req: Request, ctx: RouteContext<"/uploads/[file]">) {
  const { file } = await ctx.params;
  const match = /^[a-z0-9-]+\.(jpg|png|webp|gif|avif)$/.exec(file);
  if (!match) return new Response("Not found", { status: 404 });
  try {
    // turbopackIgnore: runtime-only path to the symlinked uploads folder (see lib/admin/images.server.ts).
    const buf = await readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "public", "uploads", file));
    return new Response(new Uint8Array(buf), {
      headers: {
        "Content-Type": TYPES[match[1]],
        // Upload names are unique per upload, so they never change.
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
