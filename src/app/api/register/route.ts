import { fail, isEmail, json, readBody, str } from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  const name = str(body.name, 80);
  const email = str(body.email, 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2) return fail("Please enter your name.");
  if (!isEmail(email)) return fail("Please enter a valid email address.");
  if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password))
    return fail("Password must be at least 8 characters and include a letter and a number.");

  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true, emailVerified: true, role: true } });
  if (exists && (exists.emailVerified || exists.role !== "CUSTOMER"))
    return fail("An account with this email already exists. Sign in instead.", 409);

  // New accounts stay inactive (emailVerified = null) until the emailed code is confirmed.
  // Re-registering an unverified email simply refreshes the pending details.
  const data = { name, passwordHash: await hashPassword(password) };
  if (exists) await prisma.user.update({ where: { id: exists.id }, data });
  else await prisma.user.create({ data: { ...data, email, role: "CUSTOMER" } });
  return json({ ok: true, verify: true }, exists ? 200 : 201);
}
