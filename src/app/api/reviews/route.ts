import { revalidateTag } from "next/cache";
import { getSession } from "@/lib/auth";
import { fail, json, readBody, str } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session?.user) return fail("Please sign in to write a review.", 401);

  const body = await readBody(req);
  if (!body) return fail("Invalid request");

  const productId = str(body.productId, 64);
  const rating = Number(body.rating);
  const title = str(body.title, 120) || null;
  const text = str(body.body, 2000);

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail("Rating must be 1–5 stars.");
  if (text.length < 10) return fail("Please write at least a few words (10+ characters).");

  const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true, slug: true } });
  if (!product) return fail("Product not found", 404);

  const existing = await prisma.review.findUnique({
    where: { productId_userId: { productId, userId: session.user.id } },
  });
  if (existing) return fail("You have already reviewed this piece.", 409);

  const purchased = await prisma.orderItem.count({
    where: {
      productId,
      order: { userId: session.user.id, paymentStatus: "PAID" },
    },
  });

  const review = await prisma.review.create({
    data: {
      productId,
      userId: session.user.id,
      rating,
      title,
      body: text,
      isVerifiedBuyer: purchased > 0,
      // Auto-published for now; admin moderation arrives with the admin console.
      isApproved: true,
    },
  });

  revalidateTag(`reviews:${productId}`, { expire: 0 });
  revalidateTag(`product:${product.slug}`, { expire: 0 });
  revalidateTag("products", "max");

  return json({ id: review.id }, 201);
}
