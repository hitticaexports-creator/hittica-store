/* Release-candidate checks: migrated schema guards (raw SQLite) and the disabled-by-default notification sink. */
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { createRequire } from "node:module";

const Database = createRequire(import.meta.url)("better-sqlite3") as new (file: string) => RawDb;
interface RawDb { prepare(sql: string): { run(...a: unknown[]): unknown; get(...a: unknown[]): unknown; all(...a: unknown[]): unknown[] }; close(): void }

const dir = mkdtempSync(path.join(tmpdir(), "hittica-rc-"));
const dbFile = path.join(dir, "t.db");
process.env.DATABASE_URL = `file:${dbFile.replace(/\\/g, "/")}`;
let db: RawDb;

before(() => {
  execSync("npx prisma migrate deploy", { env: process.env, stdio: "pipe", shell: true as never });
  db = new Database(dbFile);
  db.prepare("insert into Venture (id,name) values ('v1','V1')").run();
});
after(() => { db?.close(); try { rmSync(dir, { recursive: true, force: true }); } catch { /* Windows file lock */ } });

const settlement = (id: string, status: string) =>
  db.prepare(`insert into Settlement (id,ventureId,period,currency,status,grossCents,refundsCents,costs,costsCents,reserveBps,reserveCents,distributableCents,hitticaCents,founderCents,updatedAt)
              values (?, 'v1', ?, 'USD', ?, 100,0,'[]',0,1000,10,90,45,45, 0)`).run(id, id, status);

test("clean migration chain: Settlement is guarded directly in SQLite", () => {
  settlement("2026-01", "SIGNED_OFF");
  assert.throws(() => db.prepare("update Settlement set founderCents = 1 where id = '2026-01'").run(), /immutable/);
  assert.throws(() => db.prepare("delete from Settlement where id = '2026-01'").run(), /immutable/);
  assert.equal((db.prepare("select founderCents f from Settlement where id='2026-01'").get() as { f: number }).f, 45);
  // a draft can be edited and finalised exactly once
  settlement("2026-02", "DRAFT");
  db.prepare("update Settlement set founderCents = 44, hitticaCents = 44 where id = '2026-02'").run();
  db.prepare("update Settlement set status = 'SIGNED_OFF' where id = '2026-02'").run();
  assert.throws(() => db.prepare("update Settlement set status = 'DRAFT' where id = '2026-02'").run(), /immutable/);
  assert.throws(() => db.prepare("delete from Settlement where id = '2026-02'").run(), /immutable/);
});

test("clean migration chain: every integrity trigger and the onboarding index exist", () => {
  const triggers = (db.prepare("select name from sqlite_master where type='trigger'").all() as { name: string }[]).map((t) => t.name);
  for (const t of ["AuditEvent_no_update", "AuditEvent_no_delete", "StockMovement_no_update", "StockMovement_no_delete", "Payment_no_update", "Payment_no_delete", "Settlement_frozen_update", "Settlement_frozen_delete", "LedgerEntry_frozen", "LedgerEntry_core_immutable", "LedgerEntry_no_delete_confirmed"]) assert.ok(triggers.includes(t), `missing ${t}`);
  const idx = db.prepare("select sql from sqlite_master where name = 'Invoice_onboarding_once'").get() as { sql: string };
  assert.match(idx.sql, /kind" = 'ONBOARDING'/);
  // the index really bites: a second live onboarding invoice for one venture is refused by SQLite itself
  const inv = (id: string, status: string) => db.prepare("insert into Invoice (id,ventureId,number,kind,currency,lines,totalCents,paidCents,status,isDemo,updatedAt) values (?,'v1',?, 'ONBOARDING','USD','[]',1,0,?,0,0)").run(id, id, status);
  inv("i1", "ISSUED");
  assert.throws(() => inv("i2", "DRAFT"), /UNIQUE/);
  inv("i3", "VOID");
});

test("notifications: dry-run sink by default; live flag never applies to test submissions; no team mail without an address", async () => {
  delete process.env.PARTNERS_NOTIFY_LIVE; delete process.env.PARTNERS_TEAM_EMAIL;
  for (const k of ["BREVO_API_KEY", "BREVO_SMTP_USER", "BREVO_SMTP_PASS"]) delete process.env[k];
  const N = await import("@/lib/partners/notify");
  const app = { reference: "HF-TEST01", fullName: "Test Founder", email: "founder@example.test", brandName: "Test Brand", track: "CATALOG", isTest: false };
  assert.deepEqual(await N.notifyFounderApplication(app), ["dry-run"]); // confirmation only: no team address configured
  process.env.PARTNERS_TEAM_EMAIL = "team@example.test";
  assert.deepEqual(await N.notifyFounderApplication(app), ["dry-run", "dry-run"]);
  assert.deepEqual(await N.notifyRfq({ reference: "HR-TEST01", contactName: "Buyer One", email: "buyer@example.test", company: "Buyer Co", lineCount: 2, isGeneral: false, isTest: false }), ["dry-run", "dry-run"]);
  const sink = N.dryRunSink();
  assert.deepEqual(sink.map((n: { kind: string; html: string }) => n.kind), ["founder-confirmation", "founder-confirmation", "founder-team", "rfq-confirmation", "rfq-team"]);
  assert.match(sink[0].text, /HF-TEST01/);
  assert.match(sink[3].html, /HR-TEST01/);
  assert.equal(sink.some((n: { kind: string; html: string }) => /<script/i.test(n.html)), false);
  // hostile text is escaped in HTML
  await N.notifyFounderApplication({ ...app, fullName: "<img src=x onerror=1> Eve" });
  assert.doesNotMatch(N.dryRunSink().at(-2)!.html, /<img/);
  // live flag on: test submissions still stay in the sink
  process.env.PARTNERS_NOTIFY_LIVE = "1";
  const n0 = N.dryRunSink().length;
  assert.deepEqual(await N.notifyFounderApplication({ ...app, isTest: true }), ["dry-run", "dry-run"]);
  assert.equal(N.dryRunSink().length, n0 + 2);
  delete process.env.PARTNERS_NOTIFY_LIVE; delete process.env.PARTNERS_TEAM_EMAIL;
});
