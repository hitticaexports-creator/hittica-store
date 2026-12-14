# Reproducible local Partners preview: isolated demo DB (preview.db), production build, loopback-only server (::1).
#   powershell -ExecutionPolicy Bypass -File scripts/partners-preview.ps1
# Partner site: http://partners.localhost:3100   Retail: http://localhost:3100   (127.0.0.1 only; nothing is exposed)
# Local-only logins are listed in scripts/partners-demo.ts. No mail is sent (dry-run), no payments, no live credentials.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
$env:DATABASE_URL = "file:./preview.db"
Remove-Item preview.db* -ErrorAction SilentlyContinue
npx prisma migrate deploy
npm run db:seed
npx tsx scripts/partners-fixtures.ts
npx tsx --conditions react-server scripts/partners-demo.ts
npm run build
$env:NEXTAUTH_URL = "http://partners.localhost:3100"
$env:PARTNERS_SITE_URL = "http://partners.localhost:3100"
$env:PRIVATE_DIR = (Join-Path (Get-Location) ".preview-private")
npx next start -H localhost -p 3100   # NOT 127.0.0.1: Next proxies its own rewrites to "localhost"
