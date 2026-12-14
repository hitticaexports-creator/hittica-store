# Hittica Partners: release state (verified readiness; live cutover pending)

Branch `feature/hittica-partners-phase1`. **Local rehearsal complete. Live cutover pending the owner.** Nothing has been pushed, deployed, emailed, charged or paid out; no DNS, SSH, GitHub or live-credential action was taken. Phase details: `partners-build-state.md`.

## 1. Current state (consolidated)
- **Built and verified locally:** founder/lead-gen site, B2B trade catalogue + RFQ, founder portal, admin onboarding console, **invoices + receipts, manual/TEST payment records, immutable ledger and settlements** (guard triggers), **FINANCE console `/finance`** (ADMIN or FINANCE; invoices, payments, ledger, settlements, no catalogue/orders/settings), named Hittica manager per venture, private in-portal Support, invitation/status-link emails as explicit admin intents (dry-run unless `PARTNERS_NOTIFY_LIVE=1`; no token in logs/audit), **Stripe Checkout (test mode only, demo invoices only)** with signed-webhook reconciliation, read-only **Shopify sales ingest** (mocked contract only), tracking links, host-aware robots/sitemap, photo credits.
- **Legacy `.store` retail redirects are BUILT, behind `PARTNERS_LEGACY_REDIRECTS=1` (off by default):** on the partner host only. Public catalogue `/shop`, `/shop/:cat`, `/product/:slug` and `/b2b/**` (to partner `/trade`) are 301; private/session paths `/account/**`, `/checkout`, `/order-confirmation/:n` are 307 to the retail entry page with query and order number dropped. Verified live on the local preview. Customer sessions/order cookies do not travel between domains, so those visitors sign in again and an old confirmation link cannot be honoured (cutover limitation). Retail hosts and retail 404s untouched. Needs `RETAIL_SITE_URL` (target origin).
- **Not built / by design:** real card payment for real invoices (Stripe is TEST + demo only; real invoices are staff-confirmed MANUAL receipts), payouts (`PAYOUTS_ENABLED=false`), dual-control sign-off (sign-off is a single recorded approval; accounting policy unchanged), invite of an existing retail email (one role per user; use a different email), courier/Meta/TikTok/PayPal adapters, per-venture Shopify credentials, a FINANCE-user creation screen (only the demo script makes one), unknown `/trade/product/<slug>` status 200 + `noindex` (Next 16 Cache Components limit).

## 2. Verification (local, synthetic data only)
| Check | Result |
|---|---|
| `npx tsc --noEmit` / `npm run lint` | 0 errors / 0 errors, 0 warnings |
| `npm test` | **93 tests, 93 pass, 0 fail** (76 at `839dc1f`; +17 for ops, Stripe, channels, review fixes). Not re-run for the docs-only commit. |
| `npm run build` | passes, 153/153 static pages |
| `node scripts/partners-smoke.mjs` | 29 checks against the preview, all pass (host isolation, canonicals, robots, founder + finance sessions, tenant view, manager name only, application POST; fresh applicant email per run because the endpoint rate-limits repeats) |
| Migrations | **19**, clean replay applies (Codex independently re-checked all 19 incl. checkout attempt/session uniqueness and settlement immutability). Settlement guard triggers verified in raw SQLite (signed-off row refuses UPDATE/DELETE; draft finalises once; integrity triggers and the one-onboarding-invoice index present). All additive. |
| Rehearsal (production build) | retail 200s with Founders strip off/on; partner host pages 200 with partner canonicals; retail paths 404 on partner host; no cart wording; forms 201/replay 200/cross-origin 403; 375 px + reduced-motion no overflow; tenant isolation (receipts/documents 404 across tenants, guests 404); finance/founder/admin gating. |

## 3. Read-only go-live preflight (2026-12-15; public endpoints, no secrets, no SSH, no writes)
| Probe | Result |
|---|---|
| `http://hittica.store/` | 301 to `https://hittica.store/` |
| `https://hittica.store/`, `https://www.hittica.store/` | 200 (currently the **retail** store, i.e. the "old site") |
| `http://hittica.com/` | 301 to `https://hittica.com/` |
| `https://hittica.com/` | 200; `https://www.hittica.com/` 301 to `https://hittica.com/` |
| TLS | both valid (verify result 0): `hittica.store` Let's Encrypt to 2027-02-17; `hittica.com` Let's Encrypt to 2027-03-14 |
| DNS | both A records = `169.58.212.219` (the same VPS); `partners.hittica.store` did not resolve in one lookup (not needed for the apex model) |
| GitHub remote (public `ls-remote`) | reachable; `master` = `972989c` ("Log release 52493b9"). It is already contained in the feature branch history, which is 23 commits ahead: a fast-forward merge, no conflicts. |
| Local preview `localhost:3100` | **not reachable: stopped** (it ended with the previous session). Restart: `scripts/partners-preview.ps1`. |
Conclusion: both domains already resolve to the VPS with valid certificates, so cutover on the existing hostnames needs **no DNS or certificate change**; it is a code deploy plus server env. Not verified (needs SSH): that nginx routes both `Host` values to the one app and forwards `Host`, the live `.env`, the live DB state.

## 4. What blocks live cutover
**Blockers to publishing the lead-gen site (owner actions):**
1. **Release decision** and an explicit yes to: merge to `master`, push (public remote; the VPS pulls via its deploy key), run `deploy.sh`. Per project rules this is one release at a time, summary first.
2. **Hostname model:** confirm Partners should occupy `hittica.store` (+ `www`) and retail stays on `hittica.com`. Then set on the server: `PARTNER_HOSTS`, `PARTNERS_SITE_URL`, `RETAIL_SITE_URL=https://hittica.com`, `TRUST_FORWARDED_HOST` if nginx requires it (`NEXT_PUBLIC_*` need the rebuild `deploy.sh` performs). Confirm over SSH that nginx passes both hosts to the app.
3. **Legacy redirect flag:** decide `PARTNERS_LEGACY_REDIRECTS=1` at cutover (recommended: otherwise indexed `.store` shop/product URLs 404 and shoppers on the old address are lost). Accept the sign-in-again limitation for old `/account` `/checkout` links.
4. **Data safety:** apply the 19 migrations to a **copy** of `prod.db` first and re-check the guard triggers in `sqlite_master`; take/verify the `deploy.sh` backup; set `PRIVATE_DIR` outside the web root and include it in backups; do not run demo scripts on production.
5. **Security hygiene:** change the seeded admin password (`Admin@123` is public in project docs) before widening exposure.
6. **Imagery acceptance:** Pexels editorial stand-ins (credited) are acceptable for launch, or supply Hittica photography.
7. **Indexing choice:** leave `PARTNERS_INDEXABLE` off (site hidden from search, safe default) or turn on with a rebuild. A decision, not a technical blocker.

**Not blockers for the lead-gen site (optional, off by default; the site works without them):**
- Live mail: Brevo key + authorised IP + `PARTNERS_TEAM_EMAIL`, then `PARTNERS_NOTIFY_LIVE=1`. Without it, applications and RFQs are saved and visible in admin but nobody is emailed (staff must check admin).
- Stripe: test key + webhook secret + `PARTNERS_CHECKOUT_RETURN_BASE` (sandbox run never done), and a separate decision on any live card payments.
- Shopify (store domain, `read_orders` token, pilot venture), courier choice, Meta, TikTok, PayPal.
- Accounting sign-off (equal split, reserve %, odd cent, loss carry-forward) and who signs off: required before onboarding founders into settlements, not for lead capture.
- Creating a real FINANCE user; dual-control approval; multi-role accounts.

## 5. Environment names (no values)
`PARTNER_HOSTS` `PARTNERS_SITE_URL` `RETAIL_SITE_URL` `PARTNERS_INDEXABLE` `NEXT_PUBLIC_FOUNDERS_STRIP` `TRUST_FORWARDED_HOST` `PRIVATE_DIR` `PARTNERS_NOTIFY_LIVE` `PARTNERS_TEAM_EMAIL` `PARTNERS_LEGACY_REDIRECTS` `PARTNERS_STRIPE_CHECKOUT` `STRIPE_PARTNERS_WEBHOOK_SECRET` `PARTNERS_CHECKOUT_RETURN_BASE` `PARTNERS_SYNC_SHOPIFY` `SHOPIFY_STORE_DOMAIN` `SHOPIFY_ADMIN_TOKEN` `SHOPIFY_VENTURE_ID` `SHOPIFY_API_VERSION`, plus existing `DATABASE_URL` `NEXTAUTH_URL` `NEXTAUTH_SECRET` `NEXT_PUBLIC_SITE_URL` `STRIPE_SECRET_KEY` `BREVO_*`.

## 6. Rollback
`git revert <release commits>` on `master` then push then `deploy.sh`; migrations are additive so the previous build runs on the migrated schema. Restore `/var/www/hittica-data/backups/prod-*.db` only on explicit owner confirmation (it discards orders/users created since). Never `reset --hard` or force-push `master`.

## 7. Behaviour details worth keeping
- **Stripe test Checkout:** gate = flag + `sk_test_` key + webhook secret + `PARTNERS_CHECKOUT_RETURN_BASE` (local or https sandbox; live origins refused, no default). Amount is the server balance; attempt claimed and persisted first so retries send an identical payload under one idempotency key. Only the signed webhook settles (event-id state machine: failed/stale `received` retaken, unlinked Hittica session retryable, foreign session ignored); money write idempotent on the session id; recorded as TEST (never opens a venture). Superseded sessions are expired at Stripe; `reconcileOpenCheckouts` exists (mock-tested, not scheduled). No sandbox call was ever made (no test key in the repo).
- **Shopify:** store domain is pinned to one venture on first sync (409 otherwise); orders are sales analytics only, never ledger entries or cash receipts.
- **Notifications:** dry-run sink by default; test submissions never live; log carries kind + masked address only.
- **Robots/sitemap:** partner hosts `Disallow: /` unless `PARTNERS_INDEXABLE=1` (plus rebuild); `/sitemap.xml` 404 until then; both 404 on retail hosts.
- **Preview:** `powershell -ExecutionPolicy Bypass -File scripts/partners-preview.ps1` (isolated `preview.db`, production build, `next start -H localhost -p 3100`, IPv6 loopback; **not** `-H 127.0.0.1`, Next proxies its own rewrites to `localhost`). Partner `http://partners.localhost:3100`, retail `http://localhost:3100`. Demo logins in `scripts/partners-demo.ts`. Check with `node scripts/partners-smoke.mjs`.
- **Photo credits:** Vlada Karpovich (two photos), Barbara Olsen (one). Studio imagery from Unsplash was never produced (connector refused every call).
