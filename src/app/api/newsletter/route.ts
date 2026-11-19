import { fail, isEmail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const body = await readBody(req);
  const email = str(body?.email, 254).toLowerCase();
  if (!isEmail(email)) return fail("Please enter a valid email address.");

  await prisma.newsletterSubscriber.upsert({
    where: { email },
    create: { email },
    update: {},
  });
  return json({ ok: true });
}
