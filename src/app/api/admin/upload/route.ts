import { withAdmin } from "@/lib/admin/api";
import { saveImage, sniffImage, type ImageKind } from "@/lib/admin/images.server";
import { fail, json } from "@/lib/http";

const MAX_FILES = 10;
const MAX_BYTES = 8 * 1024 * 1024;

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
    const accepted: { file: File; buf: Buffer; ext: ImageKind }[] = [];
    for (const file of files) {
      if (file.size > MAX_BYTES) return fail(`${file.name} is larger than 8 MB.`, 413);
      const buf = Buffer.from(await file.arrayBuffer());
      const ext = sniffImage(buf);
      if (!ext) return fail(`${file.name} isn't a JPEG, PNG, WebP, AVIF or GIF image.`, 415);
      accepted.push({ file, buf, ext });
    }

    const saved = [];
    for (const { file, buf, ext } of accepted) {
      const url = await saveImage(buf, ext, file.name.replace(/\.[^.]+$/, ""));
      saved.push({ url, name: file.name, size: file.size });
    }
    return json({ files: saved }, 201);
  });
}
