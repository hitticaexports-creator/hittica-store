import { catalogueUser, isCatalogueOrigin } from "@/lib/catalogue-access.server";
import { fail } from "@/lib/http";

const SERVICE = "http://127.0.0.1:8791";
const MAX_BODY = 21 * 1024 * 1024;
const READ = new Set(["", "b2b", "b2b/styles.css", "b2b/app.js", "hosted.js", "api/config", "api/b2b/config"]);
const WRITE = new Set(["api/prepare", "api/covers", "api/categories", "api/pose-default",
  "api/b2b/prepare", "api/b2b/image", "api/b2b/export"]);
const OWNER_ONLY = new Set(["api/categories", "api/pose-default"]);
const ASSET = /^(?:assets\/[a-f\d]{32}\/p[1-9]\d{0,2}-(?:cover(?:-[a-f\d]{12})?|pose|color[1-9]\d*-(?:hero|photo[1-9]\d*))\.jpg|b2b\/assets\/[a-f\d]{32}\/(?:original|[a-f\d]{32})\.jpg|api\/jobs\/[a-f\d]{32})$/;

async function relay(request: Request, context: RouteContext<"/api/admin/catalogue-tool/[[...path]]">) {
  const user = await catalogueUser();
  if (!user) return fail("Catalogue access required.", 403);
  const parts = (await context.params).path ?? [];
  if (parts.some((part) => !part || part === "." || part === ".." || /[\\/\u0000-\u001f]/.test(part))) {
    return fail("Unknown catalogue tool route.", 404);
  }
  const path = parts.join("/");
  const post = request.method === "POST";
  const pose = parts.length === 2 && parts[0] === "pose-default" && parts[1].length <= 50;
  if (post ? !WRITE.has(path) : !READ.has(path) && !ASSET.test(path) && !pose) {
    return fail("Unknown catalogue tool route.", 404);
  }
  if (post && (!isCatalogueOrigin(request) || (OWNER_ONLY.has(path) && user.role !== "ADMIN"))) {
    return fail("This action requires catalogue administrator access.", 403);
  }
  const token = process.env.HITTICA_CATALOGUE_PROXY_TOKEN;
  if (!token || token.length < 32) return fail("Listing Preparation has not been configured.", 503);

  let body: ArrayBuffer | undefined;
  if (post) {
    const length = Number(request.headers.get("content-length"));
    if (!Number.isInteger(length) || length < 1 || length > MAX_BODY) {
      return fail("The request is too large or empty.", 413);
    }
    if (!request.headers.get("content-type")?.startsWith("application/json")) return fail("Send JSON.", 415);
    body = await request.arrayBuffer();
    if (body.byteLength !== length) return fail("The request size is invalid.", 400);
  }

  try {
    const response = await fetch(`${SERVICE}/${parts.map(encodeURIComponent).join("/")}`, {
      method: request.method,
      headers: {
        "Content-Type": "application/json",
        "X-Hittica-Token": token,
        "X-Hittica-User": user.id,
        "X-Hittica-Role": user.role,
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25_000),
      body,
    });
    const type = response.headers.get("content-type") ?? "application/octet-stream";
    return new Response(response.body, {
      status: response.status,
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "SAMEORIGIN",
        "Content-Security-Policy": "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      },
    });
  } catch {
    return fail("Listing Preparation is unavailable. Please try again shortly.", 503);
  }
}

export const GET = relay;
export const POST = relay;
