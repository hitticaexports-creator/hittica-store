# Founders command center — release note (NOT yet released)

Branch `feature/admin-founders-command`, cut from launched `master` `ab0a283`. Local QA only; **not pushed, not deployed**. Needs the owner's separate approval.

## What changes
- `/admin/ventures` (nav label "Founders"; URL unchanged) is a command center: status counts that link into filters (all / onboarding / active / paused / need action / no manager), server-side search (brand, founder, email, reference), filters (status, manager, demo/real, needs action), 20 per page, deep links to each venture's work / supply / fulfilment / finance modules. "Qualified applications" and "Application status link" sections are kept.
- `/admin/ventures/[id]`: current state, named manager, founder contact, application, launch progress, outstanding items with module links, members and invitations table, paginated newest-first audit trail with actor names and reasons.
- Sidebar badge on "Founders" = founders with something waiting on Hittica.
- **Pause / restore founder access** (ADMIN only, reason 15–300 chars, audited `venture.suspended` / `venture.resumed`, idempotent). A paused venture is closed to founders on every path through the single `hasAccess` gate (pages, actions, documents, receipts, finance loaders), the founder portal redirects to `/portal/paused`, and invitations for it cannot be viewed or accepted. Admin and finance access, onboarding state and all records are unchanged. Restore returns exactly the previous state.
- Finance immutability and founder-only approvals are untouched; no new product or payment policy.

## Release steps (when approved)
1. Standard deploy via `deploy.sh`: it takes a DB backup first.
2. Migration `20261216090000_venture_suspension` adds three nullable columns to `Venture` (additive, safe to roll back by reverting the code).

## Tests
`tests/founders.test.ts` (6 tests): authorization, idempotency, every founder path locked while paused, tenant boundary, state retention, invite refusal, listing filters, pagination, audit paging. Full suite 99/99.
