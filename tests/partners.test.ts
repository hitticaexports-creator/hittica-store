/* Hittica Partners: host isolation helpers and submission validation (no database). */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isPartnerHost, isPartnerRoute, isPassthrough, legacyTarget, partnerCanonical, retailOrigin } from "@/lib/partners/site";
import { CATALOGUE_PREPARATION, CATALOGUE_TOOL_API } from "@/lib/catalogue-access";
import { SubmissionError, idempotencyKey, parseFounder, parseRfq } from "@/lib/partners/submissions.server";
import { PRIVACY_CONSENT_VERSION, allowedFounderTargets, allowedRfqTargets, nextFounderStatus, nextRfqStatus } from "@/lib/partners/journey";

const founder = { consentVersion: PRIVACY_CONSENT_VERSION, fullName: "Ada Test", email: "ADA@Example.test", country: "Ireland", track: "CATALOG", stage: "IDEA", categories: ["Belts", "Belts", "Nope"], message: "A sufficiently long idea message.", consent: true };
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
  for (const p of ["/api/partners/apply", "/api/auth/session"]) assert.equal(isPassthrough(p), true, p);
  for (const p of ["/admin", "/login", "/api/admin/x"]) assert.equal(isPassthrough(p), false, p); // retail-layout routes never on a partner host
  assert.equal(isPassthrough("/api/checkout/demo"), false);
});

test("canonicals never share an origin", () => {
  assert.equal(partnerCanonical("/founders"), "https://hittica.store/founders");
  assert.equal(partnerCanonical("/"), "https://hittica.store");
  assert.notEqual(new URL(retailOrigin()).host, new URL(partnerCanonical("/")).host);
});

test("legacy catalogue bookmarks redirect only to the retail workspace and keep its selected tab", (t) => {
  const saved = process.env.PARTNERS_LEGACY_REDIRECTS;
  t.after(() => {
    if (saved === undefined) delete process.env.PARTNERS_LEGACY_REDIRECTS;
    else process.env.PARTNERS_LEGACY_REDIRECTS = saved;
  });

  process.env.PARTNERS_LEGACY_REDIRECTS = "0";
  assert.equal(legacyTarget(CATALOGUE_PREPARATION), null);
  process.env.PARTNERS_LEGACY_REDIRECTS = "1";
  const url = new URL(CATALOGUE_PREPARATION, retailOrigin()).href;
  assert.deepEqual(legacyTarget(CATALOGUE_PREPARATION, "?view=b2b-import&next=https://other.example"), {
    url: `${url}?view=b2b-import`, sameHost: false, status: 307,
  });
  assert.equal(legacyTarget(CATALOGUE_PREPARATION, "?view=unknown")?.url, url);
  for (const path of ["/admin", "/admin/orders", CATALOGUE_TOOL_API]) assert.equal(legacyTarget(path), null);
});

test("founder application: normalises and validates", () => {
  const ok = parseFounder(founder);
  assert.equal(ok.email, "ada@example.test");
  assert.deepEqual(ok.categories, ["Belts"]);
  for (const [bad, field] of [[{ fullName: "" }, "fullName"], [{ email: "x" }, "email"], [{ track: "X" }, "track"], [{ categories: [] }, "categories"], [{ message: "short" }, "message"], [{ consent: false }, "consent"], [{ consentVersion: "old" }, "consent"]] as const) {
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

test("admin transitions: forward only; PAID / PORTAL_ACTIVE never by click", () => {
  assert.deepEqual(allowedFounderTargets("APPLIED"), ["DISCOVERY", "DECLINED", "CLOSED"]);
  assert.deepEqual(allowedFounderTargets("INVOICED"), ["DECLINED", "CLOSED"]);
  for (const s of ["APPLIED", "DISCOVERY", "PROPOSAL_SENT", "PROPOSAL_SIGNED", "INVOICED"]) {
    assert.ok(!allowedFounderTargets(s).includes("PAID" as never) && !allowedFounderTargets(s).includes("PORTAL_ACTIVE" as never), s);
  }
  for (const s of ["PAID", "PORTAL_ACTIVE", "DECLINED", "CLOSED"]) assert.deepEqual(allowedFounderTargets(s), [], s);
  assert.deepEqual(allowedRfqTargets("QUOTED"), ["CLOSED"]);
  assert.deepEqual(allowedRfqTargets("CLOSED"), []);
});

test("rfq: general enquiry needs notes and no lines", () => {
  const base = { company: "Co", contactName: "Tess", email: "t@example.test", country: "UK", timing: "ASAP" };
  const ok = parseRfq({ ...base, general: true, lines: [], notes: "Looking for bridles in bulk" });
  assert.equal(ok.general, true);
  assert.throws(() => parseRfq({ ...base, general: true, lines: [], notes: "x" }), (e) => e instanceof SubmissionError && e.field === "notes");
  assert.throws(() => parseRfq({ ...base, general: true, lines: [{ reference: ref, quantity: 1 }], notes: "long enough notes" }));
});
