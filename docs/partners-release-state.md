# Hittica Partners: release-candidate state (local checkpoint, 2026-12-15)

Branch `feature/hittica-partners-phase1`. **Nothing pushed, deployed, or sent. No DNS, live credentials, real mail, payments or payouts.** Details of each phase: `partners-build-state.md`.

**Staging link:** none exists. The rehearsal ran as a local production build (`next build` + `next start`) at `http://partners.localhost:3100` (partner host) and `http://localhost:3100` (retail host) on a throwaway SQLite copy, deleted afterwards. A real staging URL needs a remote the owner controls.

## Test results (this commit)
| Check | Result |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npm run lint` | 0 errors |
| `npm test` | **76 tests, 76 pass, 0 fail** (incl. 3 new in `tests/release.test.ts`) |
| `npm run build` | passes, 150/150 static pages |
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
