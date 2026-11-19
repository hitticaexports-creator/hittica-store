import { getSession } from "@/lib/auth";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) return fail("Please sign in to contact the atelier.", 401);

  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  const subject = str(body.subject, 140);
  const message = str(body.message, 4000);
  const orderId = str(body.orderId, 64) || null;
  const priority = PRIORITIES.includes(body.priority as (typeof PRIORITIES)[number])
    ? (body.priority as (typeof PRIORITIES)[number])
    : "MEDIUM";

  if (subject.length < 3) return fail("Please add a subject.");
  if (message.length < 10) return fail("Please describe how we can help (10+ characters).");

  if (orderId) {
    const order = await prisma.order.findFirst({ where: { id: orderId, userId: session.user.id } });
    if (!order) return fail("That order was not found on your account.", 404);
  }

  const ticket = await prisma.supportTicket.create({
    data: {
      subject,
      message,
      priority,
      orderId,
      userId: session.user.id,
      email: session.user.email ?? "",
      name: session.user.name ?? null,
    },
  });
  return json({ id: ticket.id }, 201);
}
