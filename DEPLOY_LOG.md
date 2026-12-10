# Hittica — Deploy Log

Every live release to `hittica-vps` (169.58.212.219), newest first.
Process and rollback rules: see **Deployment & Rollback Protocol** in `CLAUDE.md`.

| Date / time (server) | Commit | Summary | DB backup (`/var/www/hittica-data/backups/`) |
| --- | --- | --- | --- |
| 2026-11-19 19:46 | `c1cf955` | Docs only: live domain `https://hittica.store` (Let's Encrypt SSL, HTTP/IP → HTTPS redirects, `.env` URLs switched — done on the server before this release); release 5cdd210 logged. No migrations. | `prod-2026-11-19-1946.db` |
| 2026-11-19 19:09 | `5cdd210` | Bulk Excel (.xlsx) product importer in `/admin/products`: preview + streamed import, auto SKU/slug, safe image downloads to persistent uploads, template download; `exceljs` added. No migrations. | `prod-2026-11-19-1909.db` |
| 2026-11-19 18:32 | `c718e20` | Docs only: Deployment & Rollback Protocol in `CLAUDE.md`, `DEPLOY_LOG.md`, Step 8 deploy notes. First release pulled from GitHub via the deploy key; no migrations. | `prod-2026-11-19-1832.db` |
| 2026-11-19 18:23 | `0375cf1` | First production release: storefront, multi-currency checkout (demo mode), admin portal, 3D buckle hero, email OTP + verification, branded emails, PDF invoices; Nginx + pm2 + persistent data in `/var/www/hittica-data`. | `prod-2026-11-19-1823.db` |

<!-- Add new releases at the top of the table. Rollbacks: note the reverted hash and "Rollback" in the summary. -->
