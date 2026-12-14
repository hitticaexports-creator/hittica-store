"use server";

import { PortalError } from "@/lib/portal/core";
import { actorOrThrow } from "@/lib/portal/session";
import * as S from "@/lib/portal/portal";
import * as O from "@/lib/portal/orders";
import * as V from "@/lib/portal/ventures";
import { dollarsToCents } from "@/lib/admin/api";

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
export const inviteAction = async (ventureId: string, fd: FormData) => run(async (a) => (await V.createInvite(a, ventureId, s(fd, "email"))).path);
export const statusLinkAction = async (applicationId: string) => run(async (a) => (await V.createStatusLink(a, applicationId)).path);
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
