/* Hittica Partners: host isolation helpers and submission validation (no database). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPartnerHost, isPartnerRoute, isPassthrough, partnerCanonical, retailOrigin } from "@/lib/partners/site";
import { SubmissionError, idempotencyKey, parseFounder, parseRfq } from "@/lib/partners/submissions.server";
import { nextFounderStatus, nextRfqStatus } from "@/lib/partners/journey";

const founder = { fullName: "Ada Test", email: "ADA@Example.test", country: "Ireland", track: "CATALOG", stage: "IDEA", categories: ["Belts", "Belts", "Nope"], message: "A sufficiently long idea message.", consent: true };
const ref = "HT-B2B-0000000F1001";

test("partner hosts: default is local preview only; ports ignored", () => {
  assert.equal(isPartnerHost("partners.localhost:3100"), true);
  assert.equal(isPartnerHost("hittica.store"), false); // flipped only by PARTNER_HOSTS at release
  assert.equal(isPartnerHost("hittica.com"), false);
  process.env.PARTNER_HOSTS = "hittica.store, www.hittica.store";
  assert.equal(isPartnerHost("HITTICA.store"), true);
  assert.equal(isPartnerHost("www.hittica.store:443"), true);
  delete process.env.PARTNER_HOSTS;
});

test("routes: partner pages vs retail paths vs passthrough", () => {
  for (const p of ["/", "/founders", "/trade/equestrian", "/trade/product/x", "/apply", "/portal"]) assert.equal(isPartnerRoute(p), true, p);
  for (const p of ["/shop", "/product/x", "/checkout", "/account", "/b2b", "/founders-x"]) assert.equal(isPartnerRoute(p), false, p);
  for (const p of ["/admin", "/admin/partners", "/api/partners/apply", "/api/auth/session", "/login"]) assert.equal(isPassthrough(p), true, p);
  assert.equal(isPassthrough("/api/checkout/demo"), false);
});

test("canonicals never share an origin", () => {
  assert.equal(partnerCanonical("/founders"), "https://hittica.store/founders");
  assert.equal(partnerCanonical("/"), "https://hittica.store");
  assert.notEqual(new URL(retailOrigin()).host, new URL(partnerCanonical("/")).host);
});

test("founder application: normalises and validates", () => {
  const ok = parseFounder(founder);
  assert.equal(ok.email, "ada@example.test");
  assert.deepEqual(ok.categories, ["Belts"]);
  for (const [bad, field] of [[{ fullName: "" }, "fullName"], [{ email: "x" }, "email"], [{ track: "X" }, "track"], [{ categories: [] }, "categories"], [{ message: "short" }, "message"], [{ consent: false }, "consent"]] as const) {
    assert.throws(() => parseFounder({ ...founder, ...bad }), (e) => e instanceof SubmissionError && e.field === field);
  }
});

test("rfq: needs valid, unique SKU lines with whole-number quantities", () => {
  const base = { company: "Stables Ltd", contactName: "Tess", email: "t@example.test", country: "UK", timing: "ASAP", lines: [{ reference: ref, quantity: "1,200" }] };
  assert.equal(parseRfq(base).lines[0].quantity, 1200);
  for (const lines of [[], [{ reference: "nope", quantity: 1 }], [{ reference: ref, quantity: 0 }], [{ reference: ref, quantity: 1.5 }], [{ reference: ref, quantity: 1 }, { reference: ref, quantity: 2 }]]) {
    assert.throws(() => parseRfq({ ...base, lines }), (e) => e instanceof SubmissionError && e.field === "lines");
  }
  assert.throws(() => parseRfq({ ...base, timing: "SOON" }), (e) => e instanceof SubmissionError && e.field === "timing");
});

test("idempotency key shape and journey order", () => {
  assert.throws(() => idempotencyKey({ idempotencyKey: "short" }));
  assert.equal(idempotencyKey({ idempotencyKey: "abcdefghijklmnop1234" }), "abcdefghijklmnop1234");
  assert.equal(nextFounderStatus("APPLIED"), "DISCOVERY");
  assert.equal(nextFounderStatus("PORTAL_ACTIVE"), null);
  assert.equal(nextFounderStatus("DECLINED"), null);
  assert.equal(nextRfqStatus("NEW"), "REVIEWING");
  assert.equal(nextRfqStatus("CLOSED"), null);
});
