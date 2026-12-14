"use server";

import { PortalError } from "@/lib/portal/core";
import { actorOrThrow } from "@/lib/portal/session";
import * as S from "@/lib/portal/portal";
import * as O from "@/lib/portal/orders";
import * as V from "@/lib/portal/ventures";
import * as F from "@/lib/portal/finance";
import { waiveOnboarding } from "@/lib/portal/onboarding";
import * as SO from "@/lib/portal/social";
import * as AN from "@/lib/portal/analytics";
import { syncShopifySales } from "@/lib/portal/channel-sync";
import { dollarsToCents } from "@/lib/admin/api";
import { notifyInvite, notifyStatusLink } from "@/lib/partners/notify";
import { prisma } from "@/lib/prisma";
import { startInvoiceCheckout } from "@/lib/payments/invoice-checkout";
import { audit } from "@/lib/portal/core";

/*
 * Server actions for the venture portal and the admin venture workspace. Each one re-reads the actor,
 * then delegates to a service that enforces role + venture membership. Returns { ok, error?, message? }.
 */
export type Result = { ok: boolean; error?: string; message?: string; data?: string };

async function run(fn: (a: Awaited<ReturnType<typeof actorOrThrow>>) => Promise<string | void>): Promise<Result> {
  try {
    const message = await fn(await actorOrThrow());
    return { ok: true, message: message || "Saved." };
  } catch (e) {
    if (e instanceof PortalError) return { ok: false, error: e.message };
    console.error("[portal]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

/** "SKU, qty[, name|price]" per line → rows. */
const rows = (raw: string) => raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => l.split(",").map((c) => c.trim()));

/* ───── founder + staff ───── */
export const decideApprovalAction = async (id: string, decision: "APPROVED" | "CHANGES_REQUESTED", fd: FormData) => run((a) => S.decideApproval(a, id, decision, s(fd, "comment")));
export const postMessageAction = async (ventureId: string, fd: FormData) => run((a) => S.postMessage(a, ventureId, s(fd, "body")).then(() => "Sent."));
export const decideQuoteAction = async (id: string, approve: boolean) => run((a) => S.decideSupplyQuote(a, id, approve));
export const requestSupplyAction = async (ventureId: string, fd: FormData) =>
  run((a) => S.requestSupplyOrder(a, ventureId, { kind: s(fd, "kind"), brief: s(fd, "brief"), lines: rows(s(fd, "lines")).map(([sku, qty, name]) => ({ sku, quantity: qty, name: name || sku })) }).then(() => "Request sent."));
export const createOrderAction = async (ventureId: string, fd: FormData) =>
  run((a) => O.createCustomerOrder(a, ventureId, { customer: s(fd, "customer"), channel: s(fd, "channel"), lines: rows(s(fd, "lines")).map(([sku, qty, price]) => ({ sku, quantity: qty, unitCents: dollarsToCents(price) ?? NaN })) }).then(() => "Order recorded."));
export const approveOrderAction = async (id: string) => run((a) => O.approveOrder(a, id).then(() => "Approved and stock reserved."));
export const requestReturnAction = async (orderId: string, fd: FormData) =>
  run((a) => {
    const lines = [...fd.entries()].filter(([k, v]) => k.startsWith("qty_") && Number(v) > 0).map(([k, v]) => ({ orderLineId: k.slice(4), quantity: String(v) }));
    return O.createReturn(a, orderId, { reason: s(fd, "reason"), lines }).then(() => "Return recorded.");
  });
export const uploadDocumentAction = async (ventureId: string, fd: FormData) =>
  run(async (a) => {
    const f = fd.get("file");
    if (!(f instanceof File) || f.size === 0) throw new PortalError("Choose a file.");
    await S.addDocument(a, ventureId, { title: s(fd, "title") || f.name, kind: s(fd, "kind"), fileName: f.name, data: Buffer.from(await f.arrayBuffer()) });
    return "Uploaded.";
  });

/* ───── staff ───── */
export const createVentureAction = async (applicationId: string) => run((a) => V.createVenture(a, applicationId).then(() => "Venture created."));
/** Email is an explicit, per-link choice (checkbox). The outcome is audited; the token never is. */
const intentNote = (o: string) => (o === "dry-run" ? " Email intent recorded as DRY-RUN: nothing was delivered (live sending is off)." : o === "sent" ? " Emailed." : " Email could not be sent; copy the link instead.");
export const inviteAction = async (ventureId: string, fd: FormData) =>
  run(async (a) => {
    const email = s(fd, "email");
    const { path } = await V.createInvite(a, ventureId, email);
    if (fd.get("notify") !== "1") return path;
    const v = await prisma.venture.findUniqueOrThrow({ where: { id: ventureId }, select: { name: true, isDemo: true } });
    const outcome = await notifyInvite({ to: email.toLowerCase(), ventureName: v.name, path, isTest: v.isDemo });
    await audit(prisma, { actor: a, ventureId, action: "invite.email_intent", entityType: "Venture", entityId: ventureId, meta: { outcome } });
    return `${path}\n${intentNote(outcome).trim()}`;
  });
export const statusLinkAction = async (applicationId: string, fd?: FormData) =>
  run(async (a) => {
    const { path } = await V.createStatusLink(a, applicationId);
    if (fd?.get("notify") !== "1") return path;
    const app = await prisma.founderApplication.findUniqueOrThrow({ where: { id: applicationId }, select: { email: true, reference: true, isTest: true } });
    const outcome = await notifyStatusLink({ to: app.email, reference: app.reference, path, isTest: app.isTest });
    await audit(prisma, { actor: a, action: "statuslink.email_intent", entityType: "FounderApplication", entityId: applicationId, meta: { outcome } });
    return `${path}\n${intentNote(outcome).trim()}`;
  });
export const assignManagerAction = async (ventureId: string, fd: FormData) => run((a) => V.assignManager(a, ventureId, s(fd, "managerId") || null).then(() => "Manager saved."));
export const suspendVentureAction = async (ventureId: string, fd: FormData) => run((a) => V.suspendVenture(a, ventureId, s(fd, "reason")).then((r) => (r.changed ? "Founder access paused." : "Already paused. Nothing changed.")));
export const resumeVentureAction = async (ventureId: string, fd: FormData) => run((a) => V.resumeVenture(a, ventureId, s(fd, "reason")).then((r) => (r.changed ? "Founder access restored." : "Not paused. Nothing changed.")));
export const revokeLinkAction = async (id: string) => run((a) => V.revokeLink(a, id).then(() => "Link revoked."));
export const addMilestoneAction = async (ventureId: string, fd: FormData) => run((a) => S.addMilestone(a, ventureId, s(fd, "title"), s(fd, "detail"), s(fd, "dueAt") || null).then(() => "Added."));
export const setMilestoneAction = async (id: string, status: string) => run((a) => S.setMilestoneStatus(a, id, status));
export const requestApprovalAction = async (ventureId: string, fd: FormData) => run((a) => S.requestApproval(a, ventureId, { kind: s(fd, "kind"), title: s(fd, "title"), detail: s(fd, "detail"), documentId: s(fd, "documentId") || null }).then(() => "Requested."));
export const quoteAction = async (id: string, fd: FormData) => run((a) => S.quoteSupplyOrder(a, id, dollarsToCents(s(fd, "amount")) ?? NaN, s(fd, "note")));
export const supplyStepAction = async (id: string, step: "start" | "ready" | "receive") => run((a) => (step === "start" ? S.startProduction(a, id) : step === "ready" ? S.markReady(a, id) : S.receiveSupply(a, id)));
export const adjustStockAction = async (ventureId: string, fd: FormData) => run((a) => O.adjustStock(a, ventureId, { sku: s(fd, "sku"), name: s(fd, "name"), delta: s(fd, "delta") }).then(() => "Stock adjusted."));
export const shipAction = async (orderId: string, fd: FormData) =>
  run((a) => {
    const lines = [...fd.entries()].filter(([k, v]) => k.startsWith("qty_") && Number(v) > 0).map(([k, v]) => ({ orderLineId: k.slice(4), quantity: String(v) }));
    return O.createShipment(a, orderId, { carrier: s(fd, "carrier"), tracking: s(fd, "tracking"), lines }).then(() => "Shipment recorded.");
  });
export const returnStepAction = async (id: string, step: "receive" | "restock" | "reject", fd?: FormData) =>
  run((a) => (step === "receive" ? O.receiveReturn(a, id, fd ? dollarsToCents(s(fd, "refund")) || undefined : undefined) : step === "restock" ? O.restockReturn(a, id) : O.rejectReturn(a, id)));

/* ───── finance (ADMIN or FINANCE; the services enforce it) ───── */
export const createInvoiceAction = async (ventureId: string, fd: FormData) =>
  run((a) => F.createInvoice(a, ventureId, { kind: s(fd, "kind") || undefined, currency: s(fd, "currency") || undefined, dueAt: s(fd, "dueAt") || null, lines: rows(s(fd, "lines")).map(([description, qty, price]) => ({ description, quantity: Number(qty) as number, unitCents: dollarsToCents(price) ?? NaN })) }).then(() => "Invoice drafted."));
export const issueInvoiceAction = async (id: string) => run((a) => F.issueInvoice(a, id).then(() => "Invoice issued."));
export const voidInvoiceAction = async (id: string) => run((a) => F.voidInvoice(a, id).then(() => "Invoice voided."));
export const recordPaymentAction = async (invoiceId: string, fd: FormData) =>
  run((a) => F.recordPayment(a, invoiceId, { amountCents: dollarsToCents(s(fd, "amount")) ?? NaN, currency: s(fd, "currency"), method: s(fd, "method"), reference: s(fd, "reference"), idempotencyKey: s(fd, "key"), receivedAt: s(fd, "receivedAt") || null }).then((r) => (r.replayed ? "Already recorded (same request): receipt " : "Recorded. Receipt ") + r.payment.receiptNumber + (r.activated ? ". Onboarding paid: operational portal is now open." : "")));
/** Founder: open Stripe Checkout (test mode) for the invoice balance. Returns the hosted page URL as the message. */
export const startCheckoutAction = async (invoiceId: string) => run(async (a) => (await startInvoiceCheckout(a, invoiceId)).url);
export const reconcileAction = async (ventureId: string) => run((a) => F.reconcileInvoices(a, ventureId).then((r) => `Checked ${r.checked} invoices; ${r.fixed.length} corrected.`));
export const prepareSettlementAction = async (ventureId: string, fd: FormData) => run((a) => F.prepareSettlement(a, ventureId, { period: s(fd, "period") }).then(() => "Settlement drafted from confirmed ledger entries."));
export const confirmTermsAction = async (ventureId: string, fd: FormData) => run((a) => F.confirmSettlementTerms(a, ventureId, { reserveBps: Math.round(Number(s(fd, "reserve")) * 100), note: s(fd, "note") }).then(() => "Agreed terms recorded."));
export const recordEntryAction = async (ventureId: string, fd: FormData) =>
  run((a) => F.recordLedgerEntry(a, ventureId, { kind: s(fd, "kind"), occurredOn: s(fd, "occurredOn"), amountCents: dollarsToCents(s(fd, "amount")) ?? NaN, taxCents: s(fd, "tax") ? (dollarsToCents(s(fd, "tax")) ?? NaN) : 0, customerOrderId: s(fd, "orderId") || null, reference: s(fd, "reference"), label: s(fd, "label") }).then(() => "Entry recorded (unconfirmed)."));
export const confirmEntryAction = async (id: string) => run((a) => F.confirmLedgerEntry(a, id).then(() => "Confirmed."));
export const deleteEntryAction = async (id: string) => run((a) => F.deleteLedgerEntry(a, id).then(() => "Deleted."));
export const waiveOnboardingAction = async (ventureId: string, fd: FormData) => run((a) => waiveOnboarding(a, ventureId, s(fd, "reason")).then(() => "Operational portal opened by waiver (audited)."));
export const signOffAction = async (id: string) => run((a) => F.signOffSettlement(a, id).then(() => "Signed off. This records the agreed split; no payout is made."));

/* ───── social calendar ───── */
export const createPostAction = async (ventureId: string, fd: FormData) => run((a) => SO.createPost(a, ventureId, { channel: s(fd, "channel"), caption: s(fd, "caption"), scheduledFor: s(fd, "scheduledFor") }).then(() => "Post drafted."));
export const editPostAction = async (id: string, fd: FormData) => run((a) => SO.editPost(a, id, { caption: s(fd, "caption"), scheduledFor: s(fd, "scheduledFor") }).then(() => "Saved."));
export const submitPostAction = async (id: string) => run((a) => SO.submitPost(a, id).then(() => "Sent for approval."));
export const markPostedAction = async (id: string) => run((a) => SO.markPosted(a, id).then(() => "Marked as posted."));
export const decidePostAction = async (id: string, decision: "APPROVED" | "CHANGES_REQUESTED", fd: FormData) => run((a) => SO.decidePost(a, id, decision, s(fd, "comment")).then(() => "Saved."));

/* ───── analytics import ───── */
export const importCsvAction = async (ventureId: string, kind: AN.Kind, fd: FormData): Promise<Result> => {
  try {
    const f = fd.get("file");
    if (!(f instanceof File) || f.size === 0) return { ok: false, error: "Choose a CSV file." };
    if (f.size > AN.MAX_CSV_BYTES) return { ok: false, error: "File is larger than 512 KB." };
    const r = await AN.importMetrics(await actorOrThrow(), ventureId, kind, "CSV", { csv: await f.text(), fileName: f.name });
    return r.ok ? { ok: true, message: `Imported ${r.rows} rows.` } : { ok: false, error: `${r.total} problem(s), nothing imported. ${r.errors.map((e) => (e.row ? `Row ${e.row}: ` : "") + e.message).join(" · ")}` };
  } catch (e) {
    if (e instanceof PortalError) return { ok: false, error: e.message };
    console.error("[portal]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
};
/** Staff: pull the last 30 complete days of Shopify sales into SALES analytics (read-only, pilot venture only). */
export const syncShopifyAction = async (ventureId: string) => run((a) => syncShopifySales(a, ventureId).then((r) => `Synced ${r.from} to ${r.to}: ${r.orders} orders across ${r.days} days.`));
export const manualMetricAction = async (ventureId: string, kind: AN.Kind, fd: FormData): Promise<Result> => {
  try {
    const rec = Object.fromEntries(AN.KINDS[kind].columns.map((c) => [c, s(fd, c)]));
    const r = await AN.importMetrics(await actorOrThrow(), ventureId, kind, "MANUAL", { records: [rec] });
    return r.ok ? { ok: true, message: "Saved." } : { ok: false, error: r.errors.map((e) => e.message).join(" · ") };
  } catch (e) {
    if (e instanceof PortalError) return { ok: false, error: e.message };
    console.error("[portal]", e);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
};
