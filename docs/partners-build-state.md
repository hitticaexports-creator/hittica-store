# Hittica Partners — build state

Branch `feature/hittica-partners-phase1` (worktree `.claude/worktrees/hittica-partners`), cut from `972989c` of
`claude/hittica-b2b-catalogue-d03ede` (it carries the approved B2B catalogue data). Not merged, not pushed, not deployed.

## Checklist
- [x] **Phase 1** — partner site, host isolation, founder application + multi-SKU RFQ (persisted), admin queue, retail footer strip (off)
- [x] **Phase 2** (`e157376`) — portal sign-in + tenant isolation; milestones/approvals/documents; stock + movements; supply-order quote/approval/history; partial shipments; customer orders + returns (separate); messages; admin workflows; scoped status link (see below)
- [x] **Phase 3** (`ce33409`) — invoices/receipts, manual/test payments, 50:50 settlements, social calendar, CSV/manual analytics, adapter boundary (see below)
- [ ] **Phase 4** — verified staging; release / DNS / canonical decision

## How it is isolated
- One Next app, two surfaces. `src/proxy.ts` → `surface()`: on a partner host, clean URLs (`/founders`) are rewritten to `/partners/*`; staff paths (`/admin`, `/login`, `/api/admin|auth|partners`) pass through; **everything else (all retail paths) is 404, never a redirect**. Retail hosts answer 404 on `/partners/*`.
- Two ROOT layouts via route groups: `src/app/(retail)/layout.tsx` (all existing retail/admin routes, moved unchanged into the group) and `src/app/partners/layout.tsx` (own `<html>`, header/footer; no cart, catalogue, session or Lenis providers). A runtime layout-segment hook was tried first and rejected: it blocks prerendering of dynamic routes. Partner motion = CSS + one-shot Framer reveals, all off under `prefers-reduced-motion`; no scroll hijacking. Fonts shared via `src/lib/fonts.ts`.
- Config (`src/lib/partners/site.ts`): `PARTNER_HOSTS` (default `partners.localhost` only — **set `hittica.store,www.hittica.store` at release**), `PARTNERS_SITE_URL` (default `https://hittica.store`), `RETAIL_SITE_URL` (default `https://hittica.com`), `PARTNERS_INDEXABLE` (default off → `noindex`), `NEXT_PUBLIC_FOUNDERS_STRIP` (default off).
- Partner pages set canonicals on the partner origin; retail root layout only sets `metadataBase` (per-page retail canonicals wait for the release decision).
- Legacy `.store` retail mapping kept for review in `LEGACY_RETAIL_MAP` (site.ts); not applied.

## Preview (local)
`npm run dev -- -p 3100`, then `http://partners.localhost:3100/` (`*.localhost` resolves to loopback in Chromium/Firefox/curl; `allowedDevOrigins` is set). Retail stays on `http://localhost:3100/`. Seed: `npx prisma db seed` (admin `admin@hittica.com` per CLAUDE.md) and `npx tsx scripts/partners-fixtures.ts` (4 `[FIXTURE]` B2B listings, local DB only; refuses production / non-`file:./` URLs).

## Data
Migration `partners_phase1`: `FounderApplication` (journey: APPLIED → DISCOVERY → PROPOSAL_SENT → PROPOSAL_SIGNED → INVOICED → PAID → PORTAL_ACTIVE, + DECLINED/CLOSED), `PartnerRfq` + `PartnerRfqItem`. Both: stable reference (`HF-…`, `HR-…`), unique `idempotencyKey`, `isTest`, status history JSON, HMAC'd IP only. B2B listings reuse the existing published `B2BProduct` rows (equestrian, pet-products); RFQ line titles are snapshotted server-side from the catalogue.

## Verified (local, prod build)
build / `tsc` / lint / `npm test` (54) pass. Host isolation checked with `PARTNER_HOSTS=partners.localhost,hittica.store`: partner pages 200; `/shop`, `/product/*`, `/checkout`, `/b2b`, `/partners/*`, unknown → 404; retail host `/founders`, `/partners/*` → 404; `/admin` → login redirect. Founder application + RFQ submitted through the UI; retry with the same key returns the same reference; bad/missing Origin → 403; honeypot silently dropped; admin advanced a submission (APPLIED → DISCOVERY) with a role-checked API.

## Fix pass (Codex review)
- Admin PATCH: forward-only transitions, one compare-and-set UPDATE on `updatedAt` (409 on conflict) writing status + audit entry together. PAID / PORTAL_ACTIVE are not reachable by a click (422); terminal states are final.
- Consent: `FounderApplication.consentVersion/consentAt` (server clock) from `PRIVACY_CONSENT_VERSION`; `/privacy` is draft wording pending legal review.
- RFQ: server accepts only published `equestrian`/`pet-products` items; `PartnerRfq.isGeneral` enquiry allowed only while none is live (form switches automatically).
- Isolation: partner host serves only partner pages + `/api/partners` + `/api/auth`; `/login`, `/admin`, `/api/admin` are 404 there (admins use the retail host). Partner pages sit in their own root layout and carry no retail data (checked in HTML). Host is read from `Host` only; `X-Forwarded-Host` is ignored unless `TRUST_FORWARDED_HOST=1`. **Deploy must still ensure nginx sets `proxy_set_header Host $host;` (not verified, production untouched).**
- Photos: Unsplash connector still refuses ("Your email address has not been confirmed"); polished placeholders + source registry in `src/lib/partners/photos.ts`.

## Phase 2 (portal)
- **Tenant = `Venture`.** Every tenant row carries `ventureId`; all access goes through `src/lib/portal/core.ts` (`requireAccess` / `requireMember` / `scoped`): non-members and wrong-tenant ids get 404. Indirect ids (order line, attached document) are checked against the parent. Founders decide approvals/quotes; staff (ADMIN) quote, produce, ship, receive, restock; staff cannot decide for founders.
- **Onboarding:** staff create a venture from a PROPOSAL_SIGNED/INVOICED/PAID application, create a single-use 7-day invite (opaque token, only the sha256 is stored, shown once as a path; **no email is sent**). Accepting creates the FOUNDER user + owner membership and moves the application to PORTAL_ACTIVE. Status link: opaque, 30 days, revocable, shows only reference + stage.
- **Immutable:** `AuditEvent` and `StockMovement` have SQLite triggers that abort UPDATE/DELETE. Restock-once = status CAS (RECEIVED→RESTOCKED) + unique ledger key.
- **Where:** founder portal `/portal` (login `/portal/login`, accept `/portal/accept/<token>`, status `/status/<token>`); admin `/admin/ventures` (retail host, ADMIN only). Documents are stored outside `public/` (`.private/documents`, or `PRIVATE_DIR`) and served only by `/api/portal/documents/<id>`.
- **Demo data:** `npx tsx --conditions react-server scripts/partners-demo.ts` → two unrelated ventures A/B (`founder.a|b@demo.hittica.test`, password `Demo-Founder-1!`, local only; refuses non-local DB). All flagged demo.
- **Evidence:** tsc, lint, `npm test` (60 pass, incl. 4 DB-backed portal tests: tenant isolation incl. indirect ids, partial shipments + stock ledger, restock once under concurrency, supply flow history, invite single-use, status link scope, audit immutability), `npm run build`. Prod-build smoke: founder A/B each see only their venture; guest → login; founder cookie → admin 307 / admin API 401; approval clicked through the UI; admin ventures pages 200.

## Phase 3 (finance, social, analytics)
- **Finance** (`lib/portal/finance.ts`): invoices (totals computed server-side, DRAFT→ISSUED→PART_PAID/PAID, VOID only when unpaid), payments are **manual/test records only** (no provider call, no card data). `recordPayment` is idempotent on a key (replay returns the same receipt, same key + different amount = 409), checks currency = invoice currency and amount ≤ balance, and recomputes invoice state from the ledger; `reconcileInvoices` heals drift. `Payment` is append-only (trigger). Mutations need ADMIN or FINANCE (services); founders only read their own non-draft invoices. The admin UI is ADMIN-only (proxy); a FINANCE login has no UI yet — services are ready.
- **Settlements:** per venture per month from *approved* customer orders (APPROVED/PARTIALLY_SHIPPED/SHIPPED) − received/restocked return refunds − entered costs − reserve (default 10%, 0–50%). **Cents rule:** reserve = floor(pool × bps / 10 000); distributable = pool − reserve (never < 0; a loss month distributes 0, no carry-forward); founder = floor(distributable / 2); Hittica = the rest, so an odd cent goes to Hittica and the shares always sum exactly. Sign-off freezes the row (trigger) and records who/when. **No payout is made or modelled.** Founders see only signed-off months.
- **Social:** staff draft → staff send → founder approves/requests changes (staff cannot decide for them) → staff mark posted by hand. Nothing publishes to a network. Filters: month, channel, status.
- **Analytics:** SALES / ADS / SOCIAL via CSV (≤ 512 KB, ≤ 2 000 rows) or manual entry. All-or-nothing: any invalid row rejects the batch and lists every problem by row. Later values for the same day/channel/metric supersede earlier ones. Pages show "Source: CSV import | Manual entry · last updated …" or "No data loaded yet" and state they are not a live connection. Filters: channel, date range.
- **Adapters** (`lib/integrations/adapters.ts`): Shopify, Meta, TikTok, courier, Stripe, PayPal. All report **NOT CONNECTED**: `no_credentials` without env keys, `off` unless `PARTNERS_SYNC_<ID>=1`, `not_built` otherwise. `connected` is a literal false until a real `sync` exists.
- **Where:** portal `/portal/billing | settlements | social | analytics`; admin `/admin/ventures/<id>/finance | social | analytics`; receipts `/api/portal/receipts/<paymentId>` (printable, labelled test/demo, 404 across tenants).
- **Migration:** `partners_finance` (additive; triggers for Payment append-only + signed-off Settlement). Demo data: same `scripts/partners-demo.ts` (adds a part-paid test invoice, signed-off month, post, imported figures).
- **Evidence:** tsc, lint, `npm test` (66 pass; 6 new finance tests: finance-only, tenant isolation on reads/receipts, idempotent + concurrent payment, currency/overpay, reconcile, ledger append-only, cents rule incl. property loop + loss month, DB settlement from approved order + partial shipment + one return, sign-off freeze, social flow, CSV/manual validation + supersede, adapters), `npm run build`. Prod-build smoke on `partners.localhost:3100`: founders A and B each see only their own invoice/settlement/post/figures; A's receipt 200 for A and admin, 404 for B and guest; founder → admin 307; admin finance page lists adapters as NOT CONNECTED; founder approved a social post in the UI (persisted); 375 px billing page has no horizontal overflow.

## Release / DNS / canonical / rollback notes (prepared — NOT executed)
1. **Do not** merge, push `master`, deploy, or touch DNS until the owner confirms. Codex review of Phase 1–3 commits first.
2. **Host config on the VPS** (`/var/www/hittica-store/.env`): `PARTNER_HOSTS=hittica.store,www.hittica.store`, `PARTNERS_SITE_URL=https://hittica.store`, `RETAIL_SITE_URL=https://hittica.com`, `PARTNERS_INDEXABLE=1` only at launch, `NEXT_PUBLIC_FOUNDERS_STRIP=1` only once `/founders` is live on .store. `NEXT_PUBLIC_*` need `npm run build`. Admin stays on the retail host, so before launch decide where staff sign in (`/admin` is 404 on a partner host by design): e.g. keep a retail-host alias for staff (`hittica.com`) or a dedicated staff host added to the retail side.
3. **Nginx must forward the original Host** (`proxy_set_header Host $host;`) and must NOT set `TRUST_FORWARDED_HOST`; verify with `curl -H "X-Forwarded-Host: x" ` that it is ignored. Confirm current vhost before release (not checked: production untouched).
4. **Canonicals:** `https://hittica.store` = Partners; `https://hittica.com` = retail. No blanket redirect between them; `LEGACY_RETAIL_MAP` (old .store retail URLs → .com) must be reviewed and enabled deliberately, as 301s only for URLs that actually exist on .com.
5. **Data:** `deploy.sh` already backs up the DB and runs `prisma migrate deploy` (Phase 1 → 3 migrations are additive). Documents go to `PRIVATE_DIR` (default `.private/documents` inside the checkout): set `PRIVATE_DIR=/var/www/hittica-data/private` and include it in backups before first use. Seeded admin password must be changed first. Do not run `partners-demo.ts` / fixtures on production (they refuse non-`file:./` DBs).
6. **Rollback:** `git revert <release commits>` on `master` → push → `deploy.sh`. The migrations are additive, so the previous build keeps working against the migrated DB (unused tables). Restore `/var/www/hittica-data/backups/prod-*.db` only on explicit owner confirmation (it discards orders/users created since).

## Still missing / real dependencies
- No approved photography (Unsplash connector blocked: email unconfirmed); placeholders remain.
- No emails: invites, status links and OTP-style notices are copied by staff by hand (Brevo key invalid / IP unauthorised — see CLAUDE.md Step 7b).
- No channel/courier/payment sync (needs credentials + builds); no payout or live charge by design.
- FINANCE role has services but no dedicated UI; dual-control sign-off (second person) not enforced.
- Currency: invoices/settlements assume the venture currency (USD); multi-currency settlement is refused, not converted.
- Owner sign-off on public numbers ($999 / $4,000 / 12 / 3 months / 50:50) still pending.

## Open items
- Retail unknown URLs now show Next's default 404 without retail chrome (there is no top-level layout any more); add `globalNotFound` or a retail catch-all if that matters.
- Public-facing `$999` / `$4,000` / 12 months / 3 months social / 50:50 are worded as *proposed*; final figures come from the signed proposal. Needs owner sign-off before release.
- No approved lifestyle photography exists: slots are labelled "Photo placeholder".
- Submission emails (confirmation to applicant/buyer, team notification) are not wired yet; the page shows the reference.
- Partner-host `robots.txt` / sitemap not added (site is `noindex` until release).
