import { sendEmail } from "@/lib/brevo";
import { otpEmail } from "@/lib/email-templates";
import { fail, isEmail, json, readBody, str } from "@/lib/http";
import { discardOtp, isOtpPurpose, issueOtp, OTP_MINUTES } from "@/lib/otp.server";
import { prisma } from "@/lib/prisma";

/**
 * POST { email, purpose: "LOGIN" | "VERIFY" } → emails a 6-digit code.
 * LOGIN requires a customer account (admins sign in with their password).
 */
export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request");
  const email = str(body.email, 254).toLowerCase();
  const purpose = body.purpose ?? "LOGIN";
  if (!isEmail(email)) return fail("Please enter a valid email address.");
  if (!isOtpPurpose(purpose)) return fail("Invalid request");

  const user = await prisma.user.findUnique({ where: { email }, select: { name: true, role: true, emailVerified: true } });
  if (purpose === "LOGIN" && !user) return fail("We couldn't find an account with that email. Create one instead?", 404);
  if (user?.role === "ADMIN") return fail("Administrators sign in with their password.", 403);
  if (purpose === "VERIFY" && !user) return fail("Create your account first.", 404);
  if (purpose === "VERIFY" && user?.emailVerified) return fail("This email is already verified — sign in instead.", 409);

  const issued = await issueOtp(email, purpose);
  if (!issued.ok) return json({ error: issued.error, retryAfter: issued.retryAfter }, 429);

  const mail = otpEmail({ name: user?.name ?? null, code: issued.code, purpose, minutes: OTP_MINUTES });
  const sent = await sendEmail({ to: { email, name: user?.name }, ...mail, tags: [`otp-${purpose.toLowerCase()}`] });
  // In development a rejected send is printed to the console, so the code stays usable there.
  if (!sent.ok && process.env.NODE_ENV === "production") {
    await discardOtp(issued.id);
    return fail("We couldn't send the email just now. Please try again.", 502);
  }

  return json({ ok: true, expiresIn: OTP_MINUTES * 60, resendIn: 60 });
}
