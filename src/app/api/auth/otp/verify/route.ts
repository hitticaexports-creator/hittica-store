import { fail, isEmail, json, readBody, str } from "@/lib/http";
import { createOtpTicket, isOtpPurpose, verifyOtp } from "@/lib/otp.server";
import { prisma } from "@/lib/prisma";

/**
 * POST { email, code, purpose } → { ticket }.
 * The ticket is passed to signIn("email-otp", { ticket }) to start the
 * normal NextAuth JWT session (valid for 2 minutes).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request");
  const email = str(body.email, 254).toLowerCase();
  const code = str(body.code, 12).replace(/\s+/g, "");
  const purpose = body.purpose ?? "LOGIN";
  if (!isEmail(email) || !isOtpPurpose(purpose)) return fail("Invalid request");

  const result = await verifyOtp(email, purpose, code);
  if (!result.ok) return fail(result.error, 422);

  if (purpose === "VERIFY") {
    await prisma.user.updateMany({ where: { email, emailVerified: null }, data: { emailVerified: new Date() } });
  }
  return json({ ok: true, ticket: createOtpTicket(email, purpose) });
}
