# Hittica Partners: release-candidate state (local checkpoint, updated 2026-12-15 after the completion pass)

Branch `feature/hittica-partners-phase1`. **Nothing pushed, deployed, or sent. No DNS, live credentials, real mail, payments or payouts.** Details of each phase: `partners-build-state.md`.

**Staging link:** none exists. The rehearsal ran as a local production build (`next build` + `next start`) at `http://partners.localhost:3100` (partner host) and `http://localhost:3100` (retail host) on a throwaway SQLite copy, deleted afterwards. A real staging URL needs a remote the owner controls.

## Test results (this commit)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npm run lint` | 0 errors |
| `npm test` | **89 tests, 89 pass, 0 fail** (76 at `839dc1f`; +13: `ops` 4, `stripe-invoice` 5, `channels` 4) |
| `node scripts/partners-smoke.mjs` | 29 checks against the running preview, all pass (host isolation, canonicals, robots, founder + finance sessions, tenant view, manager name only, application POST) |
| `npm run build` | passes, 153/153 static pages |
| Migrations | 16, clean replay applies; `Settlement` guard triggers verified directly in raw SQLite (signed-off row refuses UPDATE and DELETE; draft finalises once; every integrity trigger and the one-onboarding-invoice index present). Upgrade-from-Phase-3 preservation was verified separately by Codex and not repeated. |

## Rehearsal results (production build, synthetic data only)
- **Retail home / deep links / footer:** `/`, `/shop`, `/shop/belts`, `/product/<slug>`, `/login` all 200 with `NEXT_PUBLIC_FOUNDERS_STRIP` **off** (0 Founders links) and **on** (2 links to `hittica.store/founders`; separate build, the flag is inlined at build time). Retail host serves no `/partners`, `/founders` (404).
- **Partner host:** `/ /founders /apply /trade /trade/equestrian /trade/pet /trade/rfq /about /contact /privacy /portal/login` 200, each with a partner canonical (`https://hittica.store/...`). Retail paths (`/shop /product /cart /checkout /account /login /register /admin /b2b /order-confirmation`) and unknown paths 404. No cart/checkout wording on partner pages. Unknown `/trade/product/<slug>` returns the not-found UI with status 200 + `noindex` (Next 16 Cache Components limitation, documented).
- **Forms:** founder application 201, replay 200 (same reference); two-category RFQ (equestrian + pet-products, 2 lines) 201, replay 200; cross-origin POST 403.
- **Mobile 375 px + `prefers-reduced-motion: reduce`:** no horizontal overflow on `/ /founders /apply /trade /trade/rfq /portal/login`; images load.
- **Tenants:** founders A and B: own receipt 200 / other tenant 404; own private document 200 / other tenant 404; guest 404 on both; a founder on `/admin` redirected. Founder on the retail host `/login` or `/register` goes to the partner host `/portal`; a retail customer is refused at the portal login. Onboarding-limited founder and activation paths were verified earlier today and not repeated.
- **Billing/settlement fixes:** covered by `finance.test.ts` / `portal.test.ts` (loss month then profit month, unpaid order excluded, onboarding payment outside gross, odd cent to reserve, chronological close, frozen rows, terms gate, MANUAL vs TEST, waiver audit).

## Added in this checkpoint
- **Robots/sitemap (host-aware):** `/robots.txt` on partner hosts is `Disallow: /` unless `PARTNERS_INDEXABLE=1` (then allows public pages, disallows `/portal /status /api`, links the sitemap); `/sitemap.xml` is 404 until the flag is on; both 404 on retail hosts (verified on and off). Page-level `noindex` meta is prerendered: going indexable needs the env var **and a rebuild**.
- **Notifications:** `src/lib/partners/notify.ts` (existing Brevo sender, fired once via `after()` per new submission, never on replay, never fails a submission). Disabled by default: with `PARTNERS_NOTIFY_LIVE` unset every message goes to an in-memory dry-run sink (log shows kind + masked address only). Test submissions never go live. No team mail unless `PARTNERS_TEAM_EMAIL` is set. Tested with the sink: both confirmations and both team notices, HTML escaping, replay not duplicated (rehearsal log: one confirmation each).
- **Photo credits:** Vlada Karpovich (two photos), Barbara Olsen (one), per the live Pexels pages.

## Safe route map for old `.store` retail paths (not applied; owner decides)
`/shop`, `/shop/:category`, `/product/:slug`, `/account`, `/checkout`, `/order-confirmation/:n` -> same path on `hittica.com`; `/b2b` -> `hittica.store/trade`. Until chosen they 404 on partner hosts (listed in `LEGACY_RETAIL_MAP`, `src/lib/partners/site.ts`). Search-indexed `.store` product URLs would lose their pages at cutover; 301s should be in place first.

## Environment names (no values)
`PARTNER_HOSTS` `PARTNERS_SITE_URL` `RETAIL_SITE_URL` `PARTNERS_INDEXABLE` `NEXT_PUBLIC_FOUNDERS_STRIP` `TRUST_FORWARDED_HOST` `PRIVATE_DIR` `PARTNERS_NOTIFY_LIVE` `PARTNERS_TEAM_EMAIL`, plus existing `DATABASE_URL` `NEXTAUTH_URL` `NEXTAUTH_SECRET` `NEXT_PUBLIC_SITE_URL` `BREVO_*`.

## Migration, backup, rollback checks (to run on the real server, not run here)
1. `deploy.sh` already takes a consistent SQLite backup + integrity check, then `prisma migrate deploy` (additive; never reset/seed). 2. Before release confirm the 16 migrations apply on a **copy** of `prod.db` and re-check that `sqlite_master` lists the `Settlement_frozen_*`, `LedgerEntry_*` triggers. 3. Rollback = `git revert` + push + `deploy.sh`; DB restore from `backups/` only with explicit owner confirmation. All migrations are additive, so reverted code runs on the migrated schema. 4. Set `PRIVATE_DIR` outside the web root and back it up with the DB (documents are not in SQLite).

## Known gaps / what still needs the owner or a live remote
- **Owner:** release decision; sign-off of the accounting rules (equal split, reserve %, odd cent to reserve, loss carry-forward); `PARTNER_HOSTS`/`PARTNERS_INDEXABLE` values; chosen legacy-URL mapping; Brevo key + authorised IP and `PARTNERS_TEAM_EMAIL` before turning on `PARTNERS_NOTIFY_LIVE`; photographer-approved replacement of the Pexels stand-ins with Hittica's own photography.
- **Live remote:** a real staging host, GitHub push (deploy key still not added), DNS/cert for any new hostname, a backup-restore rehearsal on the VPS, post-deploy smoke.
- **Studio images:** not produced. The Unsplash connector failed every call with "email address has not been confirmed" (account/plugin cause, not product rights or network); Pexels editorial stand-ins are used instead. Real Hittica studio/product imagery is a separate rights/production task.
- **Integration gaps:** payments are records only (no Stripe/PayPal link for the $999 invoice), `PAYOUTS_ENABLED=false`, FINANCE role has no screen, dual-control sign-off not enforced, existing retail accounts cannot be invited (use a different email), adapters (shipping/accounting/social) are NOT CONNECTED.

---
## Completion pass (commits `d7e7a61`, `7e261cf`, `14eb7dc`, on top of `839dc1f`)
**Founder operations (`d7e7a61`).** Named manager per venture (`Venture.managerId`, migration `partners_manager`): admin assigns an ADMIN/FINANCE user on the venture page; the founder sees the name only (no email) on the portal home and in **Support** (the existing private messages thread, relabelled). Invitation and status-link emails are explicit per-link admin intents (checkbox, off by default) through `notify.ts`: dry-run unless `PARTNERS_NOTIFY_LIVE=1`, demo/test targets never live; the link is the body, the log line carries only kind + masked address, audit stores only the outcome (tested for no token in logs or audit). **FINANCE console** at `/finance` (retail host; ADMIN or FINANCE): venture list + per-venture invoices, payments, ledger, settlements; no catalogue/orders/settings, `/admin` stays ADMIN-only, ADMIN-only actions (agree terms, waiver, invite, assign manager) refused and hidden. Sign-off remains a **single recorded approval, not dual control**; accounting authorisation policy unchanged. **Legacy redirects** behind `PARTNERS_LEGACY_REDIRECTS=1` (off): partner host only, 301 `/shop`, `/shop/:cat`, `/product/:slug`, `/account/**`, `/checkout`, `/order-confirmation/:n` to `hittica.com`, `/b2b/**` to partner `/trade`; partner routes win collisions; retail hosts and retail 404s untouched.
**Existing retail accounts: constraint kept.** A user has one role, so accepting an invite for an existing retail email would overwrite it or need a multi-role model. Not built; invite a different email.
**Unknown partner product still returns 200 + noindex not-found UI.** Fixing the status means doing the lookup outside the page's Suspense, which Cache Components rejects for uncached data; not feasible without refactoring the catalogue caching. Left as is.
**Stripe Checkout, test mode (`7e261cf`).** Founder pays a **demo** invoice's server-calculated balance via hosted Checkout (`PARTNERS_STRIPE_CHECKOUT=1`, `sk_test_` key required: a live key disables it, webhook secret `STRIPE_PARTNERS_WEBHOOK_SECRET` required). Session: inline price_data, metadata + client_reference_id bind invoice and venture, idempotency key `partners-inv-<id>-<amount>-<n>` plus a stored open row (double click reuses it). Only a signed `/api/partners/stripe/webhook` event settles: signature on the raw body, event-id dedupe table, session matched to our own row, amount/currency/mode/metadata/livemode/paid status all must agree, recorded through the existing `recordPayment` as **TEST** (never opens a venture, never counts as MANUAL), balance changes flag `NEEDS_REVIEW`. Tested with a mocked Stripe client + real SDK signatures; **no sandbox call made: the repo holds no Stripe test key** (STRIPE_SECRET_KEY empty). Real invoices stay on staff-confirmed MANUAL receipts; no payout, FX or inventory costing added.
**Channels (`14eb7dc`).** Built: read-only **Shopify** sales ingest (Admin GraphQL, last ≤60 days, paid/part-refunded non-cancelled orders only) into SALES analytics, staff-triggered for one pilot venture (`SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_TOKEN`, `SHOPIFY_VENTURE_ID`, `PARTNERS_SYNC_SHOPIFY=1`; `SHOPIFY_API_VERSION` optional). Verified against a **mocked** contract only (URL, token header, cursor pagination, throttle/401/429, currency mismatch, store-domain guard); it never feeds the settlement ledger. CSV and manual entry remain the fallback. Not built, not chosen on Bimal's behalf: courier API (portal shows a public Track link when the number format identifies UPS/FedEx/DHL/USPS), Meta, TikTok, card/PayPal reconciliation. Adapter panel states "ready" vs "not connected" honestly.

## One onboarding list: what is needed from Bimal / providers
1. **Shopify:** the store domain, an Admin API token with `read_orders` (add `read_all_orders` only if history beyond 60 days is wanted), which venture it belongs to; per-venture credential storage is not built (one pilot venture).
2. **Courier:** which provider/account, then an API key (nothing chosen).
3. **Meta / TikTok:** business accounts + app access (nothing chosen).
4. **Stripe:** a TEST secret key and a webhook signing secret for `/api/partners/stripe/webhook` to run the sandbox end to end; a decision on live card payments for real invoices.
5. **Accounting sign-off** (reserve %, odd-cent rule, carry-forward) and who may sign off; second-person approval is not implemented.
6. **Mail:** Brevo key + authorised IP and `PARTNERS_TEAM_EMAIL` before `PARTNERS_NOTIFY_LIVE`; a real FINANCE user must be created (the script-free path is none yet: only the demo script makes one).
7. Release decisions from above (hosts, indexing, legacy redirect flag, VPS migration/backup rehearsal, push).

## Preview
Reproduce: `powershell -ExecutionPolicy Bypass -File scripts/partners-preview.ps1` (isolated `preview.db`, production build, `next start -H localhost -p 3100`: IPv6 loopback only; **not** `-H 127.0.0.1`, because Next proxies its own rewrites to `localhost` and the partner site then hangs). Partner site `http://partners.localhost:3100`, retail `http://localhost:3100`. Demo logins are in `scripts/partners-demo.ts` (founders A/B, `finance@demo.hittica.test`, admin from the seed). Check with `node scripts/partners-smoke.mjs`.
