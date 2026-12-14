import { createFounderApplication, hashIp, idempotencyKey, originAllowed, parseFounder, SubmissionError } from "@/lib/partners/submissions.server";
import { after } from "next/server";
import { notifyFounderApplication } from "@/lib/partners/notify";
import { fail, json, readBody, str } from "@/lib/http";

/** Free founder application (hittica.store). No payment, no account. */
export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("Forbidden", 403);
  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  // Honeypot: real people never see this field. Bots get a plausible success and nothing is saved.
  if (str(body.website, 200)) return json({ reference: "HF-RECEIVED" }, 201);

  try {
    const key = idempotencyKey(body);
    const input = parseFounder(body);
    const { application, replay } = await createFounderApplication(input, key, hashIp(req));
    if (!replay) after(() => notifyFounderApplication(application).then(() => undefined, (e) => console.error("[partners] notify failed", e)));
    return json({ reference: application.reference, replay }, replay ? 200 : 201);
  } catch (error) {
    if (error instanceof SubmissionError) return json({ error: error.message, field: error.field ?? null }, error.status);
    console.error("[partners] application failed", error);
    return fail("We couldn't save your application. Please try again.", 500);
  }
}
