import { getSession } from "@/lib/auth";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) return fail("Unauthorized", 401);

  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  const data = {
    label: str(body.label, 40) || null,
    name: str(body.name, 80),
    line1: str(body.line1, 120),
    line2: str(body.line2, 120) || null,
    city: str(body.city, 80),
    state: str(body.state, 80) || null,
    postalCode: str(body.postalCode, 20),
    country: str(body.country, 2).toUpperCase(),
    phone: str(body.phone, 30) || null,
  };
  const isDefault = body.isDefault === true;

  const missing = (["name", "line1", "city", "postalCode", "country"] as const).filter((k) => !data[k]);
  if (missing.length) return fail(`Please fill in: ${missing.join(", ")}.`);
  if (data.country.length !== 2) return fail("Use a 2-letter country code (e.g. US, GB).");

  const userId = session.user.id;
  const count = await prisma.address.count({ where: { userId } });

  const address = await prisma.$transaction(async (tx) => {
    if (isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
    return tx.address.create({ data: { ...data, userId, isDefault: isDefault || count === 0 } });
  });
  return json({ id: address.id }, 201);
}
