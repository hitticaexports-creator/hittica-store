/**
 * Local demo data for the Partners portal: two UNRELATED ventures (tenant isolation fixtures), each with a
 * founder, stock, milestones and an approval. Everything is flagged demo; no mail is sent; local DB only.
 *   npx tsx --conditions react-server scripts/partners-demo.ts
 * Founder logins (local only): founder.a@demo.hittica.test / founder.b@demo.hittica.test — password "Demo-Founder-1!"
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import * as O from "../src/lib/portal/orders";
import * as S from "../src/lib/portal/portal";
import * as V from "../src/lib/portal/ventures";

if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production.");
if (!(process.env.DATABASE_URL ?? "file:./dev.db").startsWith("file:./")) throw new Error("Refusing to seed a non-local database.");

async function main() {
  const admin = await prisma.user.findUnique({ where: { email: "admin@hittica.com" } });
  if (!admin) throw new Error("Run `npx prisma db seed` first (admin user missing).");
  const staff = { id: admin.id, role: "ADMIN" };

  for (const [k, brand] of [["a", "Demo Atelier A"], ["b", "Demo Atelier B"]] as const) {
    const email = `founder.${k}@demo.hittica.test`;
    if (await prisma.user.findUnique({ where: { email } })) { console.log(`${brand}: exists`); continue; }
    const app = await prisma.founderApplication.create({
      data: { reference: `HF-DEMO${k.toUpperCase()}1`, idempotencyKey: `demo-founder-${k}-0123456789`, fullName: `Demo Founder ${k.toUpperCase()}`, email, country: "Ireland", track: "CATALOG", stage: "IDEA", brandName: brand, message: "Local demo application for the partners portal.", status: "PROPOSAL_SIGNED", isTest: true, consentVersion: "2026-12-14", consentAt: new Date() },
    });
    const venture = await V.createVenture(staff, app.id);
    const { token } = await V.createInvite(staff, venture.id, email);
    await V.acceptInvite(token, `Demo Founder ${k.toUpperCase()}`, "Demo-Founder-1!");
    const founder = { id: (await prisma.user.findUniqueOrThrow({ where: { email } })).id, role: "FOUNDER" };
    await O.adjustStock(staff, venture.id, { sku: `${k.toUpperCase()}-BELT-34`, name: `${brand} belt 34`, delta: 12 });
    await S.requestApproval(staff, venture.id, { kind: "BRANDING", title: "Logo and monogram, round 1", detail: "Demo approval" });
    const so = await S.requestSupplyOrder(founder, venture.id, { kind: "SAMPLE", brief: "Two sample belts in cognac for the launch shoot", lines: [{ sku: `${k.toUpperCase()}-BELT-34`, name: `${brand} belt 34`, quantity: 2 }] });
    await S.quoteSupplyOrder(staff, so.id, 18000, "Demo quote");
    const co = await O.createCustomerOrder(founder, venture.id, { customer: "Demo Customer", lines: [{ sku: `${k.toUpperCase()}-BELT-34`, quantity: 3, unitCents: 9500 }], isDemo: true });
    await O.approveOrder(founder, co.id);
    await S.postMessage(staff, venture.id, "Welcome to your portal. This is demo data.");
    console.log(`${brand}: ready (${email})`);
  }
}
main().finally(() => prisma.$disconnect());
