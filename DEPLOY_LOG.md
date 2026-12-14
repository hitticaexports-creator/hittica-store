# Hittica — Deploy Log

Every live release to `hittica-vps` (169.58.212.219), newest first.
Process and rollback rules: see **Deployment & Rollback Protocol** in `CLAUDE.md`.

| Date / time (server) | Commit | Summary | DB backup (`/var/www/hittica-data/backups/`) |
| --- | --- | --- | --- |
| 2026-12-14 08:53 | `52493b9` | Catalogue uploads up to 20 MiB (Next proxy body limit 22 MiB); retail drafts deduped by stored source-URL hash instead of name; stronger Hittica copy prompts + supplier-name rejection; manual B2B drafts keep separate identities. No migrations; `hittica-catalogue` worker restarted. | `prod-2026-12-14-0853.db` |
| 2026-12-14 07:40 | `e16a0eb` | Hosted Listing Preparation: load `hosted.js` in both workspace pages (fixes disabled seller/category dropdowns); "Upload as drafts" for retail and B2B via existing importers. No migrations; `hittica-catalogue` worker restarted. | `prod-2026-12-14-0740.db` |
| 2026-12-14 06:34 | `3840b31` | Hosted Listing Preparation: `CATALOGUE_STAFF` role (workspace + draft imports only), loopback worker relay, Admin → Catalogue Staff; B2B ZIP limit 10. No schema migration. Worker venv/unit/token/seller registry installed; worker stays stopped until `OPENAI_API_KEY` is added to `/etc/hittica-catalogue/worker.env`. | `prod-2026-12-14-0634.db` |
| 2026-12-10 15:08 | `6b35fcb` | Admin products: row checkboxes, delete selected / delete all (typed confirm), bulk edit (visibility, featured, 3D hero, category, price set/%), per-row edit + delete; `POST /api/admin/products/bulk`. No migrations. | `prod-2026-12-10-1508.db` |
| 2026-12-10 14:10 | `9879907` | B2B quote-only catalogue (`/b2b`, 8 categories), Request a quote + enquiry queue, B2B ZIP importer (drafts, explicit publish), hidden-until-configured WhatsApp action, shared supplier-name copy validator. Migration `b2b_catalogue` (additive: `B2BProduct`, `B2BEnquiry`). No listings published; WhatsApp unset. | `prod-2026-12-10-1410.db` |
| 2026-12-10 11:35 | `90cb58f` | Bulk stock tools (set/paste with preview, IDs + SKUs kept), real colour swatches, Catalog Covers (64:85 grid), grouped ZIP v2 (exact per-size stock, swatches, cover, 640x850). Migration `catalog_covers_swatches` (additive). Health 200; braided-belt v2 ZIP previewed locally on this commit (1 ready, $349, 32 variants) - live preview left to the admin. | `prod-2026-12-10-1135.db` |
| 2026-12-10 09:43 | `55cf047` | Grouped product ZIP import + per-colour galleries (`81fe74e`) with hotfix: build no longer traces the symlinked `public/uploads` (Turbopack aborted once live uploads existed). Live Bulk Upload previewed a grouped ZIP OK (preview only). | `prod-2026-12-10-0943.db` |
| 2026-12-10 09:40 | `81fe74e` | **Failed at build** — migration `grouped_product_galleries` applied, then Turbopack symlink error; app not reloaded (old build kept serving). Superseded by `55cf047`. Pre-migration rollback point: | `prod-2026-12-10-0940.db` |
| 2026-11-19 19:46 | `c1cf955` | Docs only: live domain `https://hittica.store` (Let's Encrypt SSL, HTTP/IP → HTTPS redirects, `.env` URLs switched — done on the server before this release); release 5cdd210 logged. No migrations. | `prod-2026-11-19-1946.db` |
| 2026-11-19 19:09 | `5cdd210` | Bulk Excel (.xlsx) product importer in `/admin/products`: preview + streamed import, auto SKU/slug, safe image downloads to persistent uploads, template download; `exceljs` added. No migrations. | `prod-2026-11-19-1909.db` |
| 2026-11-19 18:32 | `c718e20` | Docs only: Deployment & Rollback Protocol in `CLAUDE.md`, `DEPLOY_LOG.md`, Step 8 deploy notes. First release pulled from GitHub via the deploy key; no migrations. | `prod-2026-11-19-1832.db` |
| 2026-11-19 18:23 | `0375cf1` | First production release: storefront, multi-currency checkout (demo mode), admin portal, 3D buckle hero, email OTP + verification, branded emails, PDF invoices; Nginx + pm2 + persistent data in `/var/www/hittica-data`. | `prod-2026-11-19-1823.db` |

<!-- Add new releases at the top of the table. Rollbacks: note the reverted hash and "Rollback" in the summary. -->
