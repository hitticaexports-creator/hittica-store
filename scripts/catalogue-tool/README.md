# Hosted Listing Preparation

The workspace is at `/admin/catalogue-preparation`. A member registers or signs in with a
Hittica account and verifies their email. An administrator grants or removes access using
**Admin → Catalogue Staff**. Staff can prepare retail and B2B listings and upload
them directly as drafts from the review workflow. The importer also accepts existing
ZIPs. Publishing and Excel import remain administrator actions.

## Server setup

1. Deploy the website through its regular release procedure. Prisma client generation picks
   up the new role. SQLite stores the role in the existing text column.
2. On the website host, create the Python environment with
   `python3 -m venv /opt/hittica-catalogue/venv`. Install this directory's
   `requirements.txt` in that environment. Install the included unit at
   `/etc/systemd/system/hittica-catalogue.service`.
3. Generate a random shared proxy token using `openssl rand -hex 32`. Add it as
   `HITTICA_CATALOGUE_PROXY_TOKEN` in the website server's environment and in the
   root-readable **0600** worker file `/etc/hittica-catalogue/worker.env`. Add
   `OPENAI_API_KEY` for the Hittica project only to the worker file. Keep both secrets
   out of source control and staff environments.
4. Install the workstation tool's `sellers.json` privately in the worker state directory
   and make it readable by the worker. Set `NEXTAUTH_URL` to the canonical HTTPS site URL.
   Run `systemctl daemon-reload`, then `systemctl enable --now hittica-catalogue`.
   Reload the website with its updated environment. After releases that change the
   worker files, run `systemctl restart hittica-catalogue`.
5. Sign in as an admin and check that sellers appear in Listing Preparation. Verify a
   staff account can prepare and import a draft. Remove that account's access and
   confirm the workspace and imports are denied on its existing session.

The worker listens on `127.0.0.1:8791` and requires the private relay token. It needs
outbound HTTPS for configured suppliers and OpenAI. Browser requests use the website's
existing HTTPS endpoint. Preparation jobs run in the worker while the browser polls
for progress. Save a ZIP before leaving the page or restarting the worker.

Use an image file for pose references. Administrators can create categories and save
shared default poses. The worker stores these settings under its systemd state directory.
To carry over existing workstation settings, migrate its `custom-categories.json`
and the contents of `pose-references/saved-defaults/` into the worker state directory
and its `saved-defaults/` subdirectory. Apply the state directory's service ownership
to the copied files. Built-in reference images are included with the worker.
