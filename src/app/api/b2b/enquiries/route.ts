import { after } from "next/server";
import { siteUrl, sendEmail } from "@/lib/brevo";
import { createEnquiry, EnquiryError, hashIp, parseEnquiry, tooManyEnquiries } from "@/lib/b2b/enquiry.server";
import { quoteReceivedEmail, quoteTeamEmail } from "@/lib/email-templates";
import { fail, json, readBody, str } from "@/lib/http";

/** Public B2B quote request. No account, no payment, no price data. */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  // Honeypot: real buyers never see this field. Bots get a convincing success and nothing is saved.
  if (str(body.website, 200)) return json({ reference: "HQ-RECEIVED" }, 201);

  let input;
  try {
    input = parseEnquiry(body);
  } catch (error) {
    if (error instanceof EnquiryError) return json({ error: error.message, field: error.field ?? null }, 422);
    throw error;
  }

  const ipHash = hashIp(req);
  if (await tooManyEnquiries(input.email, ipHash)) {
    return fail("We have received several requests from you recently. Please wait a little before sending another.", 429);
  }

  let enquiry;
  try {
    enquiry = await createEnquiry(input, ipHash);
  } catch (error) {
    if (error instanceof EnquiryError) return json({ error: error.message, field: error.field ?? null }, 422);
    console.error("[b2b] enquiry failed", error);
    return fail("We couldn't save your request. Please try again.", 500);
  }

  // Notifications run after the response. The team address is opt-in (B2B_NOTIFY_EMAIL) so
  // local and test environments never email the live team.
  after(async () => {
    const mail = {
      reference: enquiry.reference,
      company: enquiry.company,
      contactName: enquiry.contactName,
      email: enquiry.email,
      country: enquiry.country,
      quantity: enquiry.quantity,
      requirements: enquiry.requirements,
      productTitle: enquiry.productTitle,
      productReference: enquiry.productReference,
    };
    const buyer = quoteReceivedEmail(mail);
    await sendEmail({ to: { email: enquiry.email, name: enquiry.contactName }, ...buyer, tags: ["b2b-quote-received"] });
    const team = process.env.B2B_NOTIFY_EMAIL?.trim();
    if (team) {
      const internal = quoteTeamEmail({ ...mail, adminUrl: siteUrl("/admin/b2b/enquiries") });
      await sendEmail({ to: { email: team }, ...internal, tags: ["b2b-quote-team"] });
    }
  });

  return json({ reference: enquiry.reference }, 201);
}
