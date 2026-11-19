import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withAdmin } from "@/lib/admin/api";
import { slugify } from "@/lib/admin/products.server";
import { fail, json } from "@/lib/http";

const MAX_FILES = 10;
const MAX_BYTES = 8 * 1024 * 1024;
const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

type Kind = "jpg" | "png" | "webp" | "gif" | "avif";

/** Detect the image type from its magic bytes (never trust the filename or MIME header). SVG is refused. */
function sniff(buf: Buffer): Kind | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf.toString("ascii", 0, 4) === "GIF8") return "gif";
  if (buf.toString("ascii", 4, 8) === "ftyp" && /avi[fs]/.test(buf.toString("ascii", 8, 12))) return "avif";
  return null;
}

/**
 * Multi-image upload for product photos, saved to /public/uploads/.
 * Body: multipart/form-data with one or more `files` fields.
 * Returns { files: [{ url, name, size }] } — `url` is the public path, e.g. "/uploads/saddle-tote-m3x9a1b2c3.jpg".
 */
export async function POST(req: Request) {
  return withAdmin(async () => {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return fail("Send the images as multipart/form-data.");
    }
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (!files.length) return fail("No images received.");
    if (files.length > MAX_FILES) return fail(`Upload up to ${MAX_FILES} images at a time.`);

    // Validate everything before writing anything.
    const accepted: { file: File; buf: Buffer; ext: Kind }[] = [];
    for (const file of files) {
      if (file.size > MAX_BYTES) return fail(`${file.name} is larger than 8 MB.`, 413);
      const buf = Buffer.from(await file.arrayBuffer());
      const ext = sniff(buf);
      if (!ext) return fail(`${file.name} isn't a JPEG, PNG, WebP, AVIF or GIF image.`, 415);
      accepted.push({ file, buf, ext });
    }

    await mkdir(UPLOAD_DIR, { recursive: true });
    const saved = [];
    for (const { file, buf, ext } of accepted) {
      const base = slugify(file.name.replace(/\.[^.]+$/, "")).slice(0, 48) || "image";
      const name = `${base}-${Date.now().toString(36)}${randomBytes(3).toString("hex")}.${ext}`;
      await writeFile(path.join(UPLOAD_DIR, name), buf);
      saved.push({ url: `/uploads/${name}`, name: file.name, size: file.size });
    }
    return json({ files: saved }, 201);
  });
}
