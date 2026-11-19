import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

/*
 * Email one-time codes.
 * - 6 digits, 10-minute expiry, single use, 5 wrong guesses max per code.
 * - Rate limits: one code per 60 s, five per hour, per email + purpose.
 * - Codes are stored as HMAC-SHA256 (keyed by NEXTAUTH_SECRET), never in clear.
 * - A correct code is exchanged for a short-lived signed "ticket" that the
 *   NextAuth "email-otp" provider accepts to issue the normal JWT session.
 */

export type OtpPurpose = "LOGIN" | "VERIFY";
export const OTP_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const HOURLY_LIMIT = 5;
const TICKET_SECONDS = 120;

const secret = () => {
  const s = process.env.NEXTAUTH_SECRET;
  if (!s) throw new Error("NEXTAUTH_SECRET is required for email codes");
  return s;
};
const hmac = (v: string) => createHmac("sha256", secret()).update(v).digest("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const codeHash = (email: string, purpose: OtpPurpose, code: string) => hmac(`otp|${purpose}|${email}|${code}`);

export const isOtpPurpose = (v: unknown): v is OtpPurpose => v === "LOGIN" || v === "VERIFY";

/** Issue a code, or explain why not (rate limit). Previous unused codes are invalidated. */
export async function issueOtp(email: string, purpose: OtpPurpose): Promise<{ ok: true; code: string; id: string } | { ok: false; error: string; retryAfter?: number }> {
  const now = Date.now();
  const recent = await prisma.emailOtp.findMany({
    where: { email, purpose, createdAt: { gte: new Date(now - 3600_000) } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  if (recent[0]) {
    const wait = RESEND_SECONDS - Math.floor((now - recent[0].createdAt.getTime()) / 1000);
    if (wait > 0) return { ok: false, error: `Please wait ${wait}s before requesting another code.`, retryAfter: wait };
  }
  if (recent.length >= HOURLY_LIMIT) return { ok: false, error: "Too many codes requested. Please try again in an hour.", retryAfter: 3600 };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const [, created] = await prisma.$transaction([
    prisma.emailOtp.updateMany({ where: { email, purpose, consumedAt: null }, data: { consumedAt: new Date(now) } }),
    prisma.emailOtp.create({
      data: { email, purpose, codeHash: codeHash(email, purpose, code), expiresAt: new Date(now + OTP_MINUTES * 60_000) },
      select: { id: true },
    }),
  ]);
  // Housekeeping: drop codes older than a day.
  await prisma.emailOtp.deleteMany({ where: { createdAt: { lt: new Date(now - 86_400_000) } } });
  return { ok: true, code, id: created.id };
}

/** Forget a code whose email could not be delivered (so it doesn't count toward rate limits). */
export async function discardOtp(id: string) {
  await prisma.emailOtp.deleteMany({ where: { id } });
}

/** Check a code; consumes it on success, counts a failed attempt otherwise. */
export async function verifyOtp(email: string, purpose: OtpPurpose, code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!/^\d{6}$/.test(code)) return { ok: false, error: "Enter the 6-digit code from your email." };
  const otp = await prisma.emailOtp.findFirst({
    where: { email, purpose, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt.getTime() < Date.now()) return { ok: false, error: "That code has expired. Request a new one." };
  if (otp.attempts >= MAX_ATTEMPTS) return { ok: false, error: "Too many attempts. Request a new code." };

  if (!same(otp.codeHash, codeHash(email, purpose, code))) {
    const left = MAX_ATTEMPTS - otp.attempts - 1;
    await prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, error: left > 0 ? `That code isn't right — ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many attempts. Request a new code." };
  }
  // Atomic single use.
  const used = await prisma.emailOtp.updateMany({ where: { id: otp.id, consumedAt: null }, data: { consumedAt: new Date() } });
  return used.count === 1 ? { ok: true } : { ok: false, error: "That code was already used. Request a new one." };
}

/** Signed, short-lived proof that `email` passed OTP for `purpose`. */
export function createOtpTicket(email: string, purpose: OtpPurpose) {
  const payload = Buffer.from(JSON.stringify({ e: email, p: purpose, x: Date.now() + TICKET_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${hmac(`ticket|${payload}`)}`;
}

export function readOtpTicket(ticket: unknown): { email: string; purpose: OtpPurpose } | null {
  if (typeof ticket !== "string" || ticket.length > 600) return null;
  const [payload, sig] = ticket.split(".");
  if (!payload || !sig || !same(sig, hmac(`ticket|${payload}`))) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, "base64url").toString()) as { e?: string; p?: string; x?: number };
    if (typeof d.e !== "string" || !isOtpPurpose(d.p) || typeof d.x !== "number" || d.x < Date.now()) return null;
    return { email: d.e, purpose: d.p };
  } catch {
    return null;
  }
}
