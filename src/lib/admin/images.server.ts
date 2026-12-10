import "server-only";
import { randomBytes } from "node:crypto";
import { lookup } from "node:dns/promises";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { isIP } from "node:net";
import path from "node:path";
import { slugify } from "@/lib/admin/products.server";

/*
 * Shared image handling for admin uploads and the bulk importer.
 * Files go to public/uploads (a symlink to /var/www/hittica-data/uploads in
 * production) and are served at /uploads/<name>.
 */

// Runtime-only path. `turbopackIgnore` stops the build from tracing this folder: in production
// it is a symlink to /var/www/hittica-data/uploads (outside the project), and Turbopack aborts
// the build on any symlink that leaves the project once the folder holds files.
export const UPLOAD_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "public", "uploads");
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export type ImageKind = "jpg" | "png" | "webp" | "gif" | "avif";

/** Detect the image type from its magic bytes (never trust names or headers). SVG is refused. */
export function sniffImage(buf: Buffer): ImageKind | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf.toString("ascii", 0, 4) === "GIF8") return "gif";
  if (buf.toString("ascii", 4, 8) === "ftyp" && /avi[fs]/.test(buf.toString("ascii", 8, 12))) return "avif";
  return null;
}

/** Write image bytes to public/uploads; returns the public path "/uploads/<name>". */
export async function saveImage(buf: Buffer, ext: ImageKind, baseName: string): Promise<string> {
  await mkdir(UPLOAD_DIR, { recursive: true });
  const base = slugify(baseName).slice(0, 48) || "image";
  const name = `${base}-${Date.now().toString(36)}${randomBytes(3).toString("hex")}.${ext}`;
  await writeFile(path.join(UPLOAD_DIR, name), buf);
  return `/uploads/${name}`;
}

/** Best-effort removal of files written for a row that later failed. */
export async function deleteUploads(paths: string[]) {
  await Promise.all(
    paths
      .filter((p) => /^\/uploads\/[a-z0-9-]+\.(jpg|png|webp|gif|avif)$/.test(p))
      .map((p) => unlink(path.join(UPLOAD_DIR, p.slice("/uploads/".length))).catch(() => {})),
  );
}

/* ───────────────────────── Remote downloads ───────────────────────── */

/** Google Drive share links → direct download URLs; everything else unchanged. */
export function normalizeImageUrl(raw: string): string {
  const url = raw.trim();
  const byPath = /^https:\/\/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]{10,})/.exec(url);
  if (byPath) return `https://drive.google.com/uc?export=download&id=${byPath[1]}`;
  try {
    const u = new URL(url);
    if (u.hostname === "drive.google.com" && (u.pathname === "/open" || u.pathname === "/uc")) {
      const id = u.searchParams.get("id");
      if (id && /^[A-Za-z0-9_-]{10,}$/.test(id)) return `https://drive.google.com/uc?export=download&id=${id}`;
    }
  } catch {
    /* validated by the caller */
  }
  return url;
}

/** Private, loopback, link-local, CGNAT, metadata and other non-public ranges. */
function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  const v6 = ip.toLowerCase();
  if (v6 === "::" || v6 === "::1") return true;
  if (v6.startsWith("::ffff:")) return isPrivateAddress(v6.slice(7));
  return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6);
}

async function assertPublicHttps(url: URL) {
  if (url.protocol !== "https:") throw new Error("only https:// image links are allowed");
  if (url.username || url.password) throw new Error("links with credentials are not allowed");
  if (url.port && url.port !== "443") throw new Error("non-standard ports are not allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error(`can't resolve ${host}`);
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new Error("link points to a private network address");
}

/**
 * Download one image over HTTPS: public hosts only (re-checked on every redirect),
 * 20 s timeout, ≤ 15 MB, real image bytes only. Throws a short, user-facing message.
 */
export async function downloadImage(rawUrl: string): Promise<{ buf: Buffer; ext: ImageKind }> {
  let url: URL;
  try {
    url = new URL(normalizeImageUrl(rawUrl));
  } catch {
    throw new Error("not a valid URL");
  }

  const deadline = AbortSignal.timeout(20_000);
  for (let hop = 0; hop <= 5; hop++) {
    await assertPublicHttps(url);
    let res: Response;
    try {
      res = await fetch(url, {
        redirect: "manual",
        signal: deadline,
        headers: { "User-Agent": "HitticaImporter/1.0", Accept: "image/avif,image/webp,image/png,image/jpeg,image/*;q=0.8" },
      });
    } catch (err) {
      throw new Error(deadline.aborted ? "timed out after 20 s" : `couldn't connect (${(err as Error).message})`);
    }

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error(`redirect without a location (${res.status})`);
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok) throw new Error(`server answered ${res.status}`);
    const declared = Number(res.headers.get("content-length") || 0);
    if (declared > MAX_IMAGE_BYTES) throw new Error("image is larger than 15 MB");
    if (!res.body) throw new Error("empty response");

    const chunks: Buffer[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error("image is larger than 15 MB");
      }
      chunks.push(Buffer.from(value));
    }
    const buf = Buffer.concat(chunks);
    const ext = sniffImage(buf);
    if (!ext) {
      const type = res.headers.get("content-type") ?? "unknown";
      throw new Error(
        type.includes("text/html") && url.hostname.endsWith("google.com")
          ? "Google Drive returned a web page — share the file as “Anyone with the link”"
          : `not a JPEG, PNG, WebP, AVIF or GIF image (got ${type})`,
      );
    }
    return { buf, ext };
  }
  throw new Error("too many redirects");
}
