import { getSession } from "@/lib/auth";
import { fail, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";

async function own(id: string) {
  const session = await getSession();
  if (!session?.user) return { error: fail("Unauthorized", 401) } as const;
  const address = await prisma.address.findFirst({ where: { id, userId: session.user.id } });
  if (!address) return { error: fail("Address not found", 404) } as const;
  return { address, userId: session.user.id } as const;
}

/** Make this address the default. */
export async function PATCH(_req: Request, ctx: RouteContext<"/api/account/addresses/[id]">) {
  const { id } = await ctx.params;
  const r = await own(id);
  if ("error" in r) return r.error;
  await prisma.$transaction([
    prisma.address.updateMany({ where: { userId: r.userId }, data: { isDefault: false } }),
    prisma.address.update({ where: { id }, data: { isDefault: true } }),
  ]);
  return json({ ok: true });
}

export async function DELETE(_req: Request, ctx: RouteContext<"/api/account/addresses/[id]">) {
  const { id } = await ctx.params;
  const r = await own(id);
  if ("error" in r) return r.error;
  await prisma.address.delete({ where: { id } });
  if (r.address.isDefault) {
    const next = await prisma.address.findFirst({ where: { userId: r.userId }, orderBy: { createdAt: "asc" } });
    if (next) await prisma.address.update({ where: { id: next.id }, data: { isDefault: true } });
  }
  return json({ ok: true });
}
