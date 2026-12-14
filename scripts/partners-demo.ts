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
import { waiveOnboarding } from "../src/lib/portal/onboarding";
import * as F from "../src/lib/portal/finance";
import * as SO from "../src/lib/portal/social";
import * as AN from "../src/lib/portal/analytics";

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
    await waiveOnboarding(staff, venture.id, "Local demo venture: waiver for fixtures");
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
/** Phase 3 records: a test invoice + payment, a signed-off month, social posts and imported figures. Idempotent per venture. */
async function phase3() {
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@hittica.com" } });
  const staff = { id: admin.id, role: "ADMIN" };
  for (const k of ["a", "b"]) {
    const founderUser = await prisma.user.findUnique({ where: { email: `founder.${k}@demo.hittica.test` } });
    if (!founderUser) continue;
    const m = await prisma.ventureMember.findFirstOrThrow({ where: { userId: founderUser.id } });
    const vv = await prisma.venture.findUniqueOrThrow({ where: { id: m.ventureId } });
    if (vv.accessState === "ONBOARDING") await waiveOnboarding(staff, m.ventureId, "Local demo venture: waiver for fixtures");
    if (vv.settlementReserveBps === null && !(await prisma.settlement.count({ where: { ventureId: m.ventureId } }))) await F.confirmSettlementTerms(staff, m.ventureId, { reserveBps: 1000, note: "DEMO terms only, not an agreement" });
    if (await prisma.invoice.count({ where: { ventureId: m.ventureId } })) { console.log(`phase 3 ${k}: exists`); continue; }
    const inv = await F.createInvoice(staff, m.ventureId, { lines: [{ description: "Founder launch fee (demo)", quantity: 1, unitCents: 99900 }], isDemo: true });
    await F.issueInvoice(staff, inv.id);
    await F.recordPayment(staff, inv.id, { amountCents: 50000, currency: "USD", method: "TEST", reference: "Demo deposit", idempotencyKey: `demo-payment-${k}-000001` });
    // Demo ventures are opened by an audited waiver (a TEST payment never activates); agreed terms + one confirmed cash-close.
    const day = new Date().toISOString().slice(0, 10), period = day.slice(0, 7);
    for (const e of [{ kind: "RECEIPT", amountCents: 28500, taxCents: 0, reference: "DEMO-BANK-1", label: "Customer receipts (demo)" }, { kind: "COST", amountCents: 12000, taxCents: 0, reference: "DEMO-SUP-1", label: "Production (demo)" }]) {
      const row = await F.recordLedgerEntry(staff, m.ventureId, { ...e, occurredOn: day });
      await F.confirmLedgerEntry(staff, row.id);
    }
    const st = await F.prepareSettlement(staff, m.ventureId, { period });
    await F.signOffSettlement(staff, st.id);
    const post = await SO.createPost(staff, m.ventureId, { channel: "instagram", caption: "Meet the first belt from our atelier. Demo caption.", scheduledFor: new Date(Date.now() + 5 * 86400_000).toISOString() });
    await SO.submitPost(staff, post.id);
    await AN.importMetrics(staff, m.ventureId, "SALES", "CSV", { csv: "date,channel,orders,revenue\n2026-12-08,website,2,190.00\n2026-12-09,website,1,95.00\n2026-12-09,instagram,1,95.00\n", fileName: "demo-sales.csv" });
    await AN.importMetrics(staff, m.ventureId, "SOCIAL", "MANUAL", { records: [{ date: "2026-12-10", channel: "instagram", followers: "240", reach: "1800", engagements: "96" }] });
    console.log(`phase 3 ${k}: ready`);
  }
}
async function ops() {
  // Local demo FINANCE user + a named manager on each demo venture (idempotent).
  const { hashPassword } = await import("../src/lib/password");
  const fin = (await prisma.user.findUnique({ where: { email: "finance@demo.hittica.test" } })) ?? (await prisma.user.create({ data: { email: "finance@demo.hittica.test", name: "Demo Finance", role: "FINANCE", passwordHash: await hashPassword("Demo-Finance-1!"), emailVerified: new Date() } }));
  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@hittica.com" } });
  for (const k of ["a", "b"]) {
    const m = await prisma.ventureMember.findFirst({ where: { user: { email: `founder.${k}@demo.hittica.test` } } });
    if (m) await V.assignManager({ id: admin.id, role: "ADMIN" }, m.ventureId, fin.id);
  }
  console.log("ops: demo finance user + managers ready");
}

main().then(phase3).then(ops).finally(() => prisma.$disconnect());
