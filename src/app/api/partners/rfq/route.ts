import { createRfq, hashIp, idempotencyKey, originAllowed, parseRfq, SubmissionError } from "@/lib/partners/submissions.server";
import { after } from "next/server";
import { notifyRfq } from "@/lib/partners/notify";
import { fail, json, readBody, str } from "@/lib/http";

/** Multi-SKU B2B request for quote. No cart, no payment, no price data. */
export async function POST(req: Request) {
  if (!originAllowed(req)) return fail("Forbidden", 403);
  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  if (str(body.website, 200)) return json({ reference: "HR-RECEIVED" }, 201);

  try {
    const key = idempotencyKey(body);
    const input = parseRfq(body);
    const { rfq, replay } = await createRfq(input, key, hashIp(req));
    if (!replay) after(() => notifyRfq({ ...rfq, lineCount: rfq.items.length }).then(() => undefined, (e) => console.error("[partners] notify failed", e)));
    return json({ reference: rfq.reference, replay }, replay ? 200 : 201);
  } catch (error) {
    if (error instanceof SubmissionError) return json({ error: error.message, field: error.field ?? null }, error.status);
    console.error("[partners] rfq failed", error);
    return fail("We couldn't save your request. Please try again.", 500);
  }
}
