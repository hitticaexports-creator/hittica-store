// Smoke test for a RUNNING local preview (see scripts/partners-preview.ps1). Synthetic demo users only; exits 1 on any failure.
//   node scripts/partners-smoke.mjs [baseUrl=http://localhost:3100]
const base = process.argv[2] || "http://localhost:3100";
const P = "partners.localhost:3100", R = "localhost:3100";
let failed = 0;
const check = (name, ok, extra = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? "  " + extra : ""}`); if (!ok) failed++; };
import http from "node:http";
// fetch() cannot set the Host header, and host isolation depends on it, so use node:http.
const req = (host, path, init = {}) =>
  new Promise((resolve, reject) => {
    const u = new URL(base + path);
    const body = init.body ? String(init.body) : undefined;
    const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: init.method || "GET", headers: { Host: host, ...(init.headers || {}), ...(body ? { "Content-Length": Buffer.byteLength(body) } : {}) } }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => { const text = Buffer.concat(chunks).toString("utf8"); resolve({ status: res.statusCode, headers: res.headers, text: async () => text, json: async () => JSON.parse(text), cookies: res.headers["set-cookie"] || [] }); });
    });
    r.on("error", reject);
    if (body) r.write(body);
    r.end();
  });

async function login(host, email, password) {
  const c = await req(host, "/api/auth/csrf");
  const jar = c.cookies.map((x) => x.split(";")[0]);
  const { csrfToken } = await c.json();
  const r = await req(host, "/api/auth/callback/credentials", { method: "POST", headers: { Origin: `http://${host}`, "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.join("; ") }, body: new URLSearchParams({ csrfToken, email, password, json: "true" }).toString() });
  return [...jar, ...r.cookies.map((x) => x.split(";")[0])].join("; ");
}

for (const p of ["/", "/founders", "/apply", "/trade", "/trade/rfq", "/about", "/contact", "/privacy", "/portal/login"]) check(`partner ${p} 200`, (await req(P, p)).status === 200);
for (const p of ["/shop", "/cart", "/checkout", "/admin", "/finance"]) check(`partner host hides retail ${p}`, (await req(P, p)).status === 404);
const home = await (await req(P, "/")).text();
check("partner canonical", /rel="canonical" href="https:\/\/hittica\.store"/.test(home));
check("partner has no cart wording", !/add to bag|add to cart/i.test(home));
check("robots disallow-all by default", (await (await req(P, "/robots.txt")).text()).includes("Disallow: /"));
check("retail home 200 / shop 200", (await req(R, "/")).status === 200 && (await req(R, "/shop")).status === 200);
check("retail host has no /founders", (await req(R, "/founders")).status === 404);

const founderA = await login(P, "founder.a@demo.hittica.test", "Demo-Founder-1!");
const founderB = await login(P, "founder.b@demo.hittica.test", "Demo-Founder-1!");
check("founder A portal 200", (await req(P, "/portal", { headers: { Cookie: founderA } })).status === 200);
const manager = await (await req(P, "/portal", { headers: { Cookie: founderA } })).text();
check("founder sees named manager (name only)", manager.includes("Demo Finance") && !manager.includes("finance@demo"));
check("founder A cannot open /admin or /finance", (await req(P, "/admin", { headers: { Cookie: founderA } })).status !== 200 && (await req(R, "/finance", { headers: { Cookie: founderA } })).status === 307);

const bText = await (await req(P, "/portal", { headers: { Cookie: founderB } })).text();
check("founder B sees only own venture", bText.includes("Demo Atelier B") && !bText.includes("Demo Atelier A"));

const finance = await login(R, "finance@demo.hittica.test", "Demo-Finance-1!");
const fin = await req(R, "/finance", { headers: { Cookie: finance } });
check("finance console 200", fin.status === 200);
const finText = await fin.text();
check("finance console lists ventures", finText.includes("Demo Atelier A") && finText.includes("Demo Atelier B"));
check("finance cannot open /admin", (await req(R, "/admin", { headers: { Cookie: finance } })).status === 307);
check("finance venture page 200", (await req(R, "/finance/" + (finText.match(/\/finance\/([a-z0-9]+)"/) || [])[1], { headers: { Cookie: finance } })).status === 200);
check("guest /finance redirected to sign-in", (await req(R, "/finance")).status === 307);

const post = (path, body) => req(P, path, { method: "POST", headers: { Origin: `http://${P}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const stamp = Date.now().toString(36).padEnd(12, "0");
const f = await post("/api/partners/apply", { idempotencyKey: `smoke-founder-${stamp}`, fullName: "Smoke Founder", email: `smoke.${stamp}@example.test`, country: "Ireland", track: "CATALOG", stage: "IDEA", categories: ["Belts"], message: "Smoke application, synthetic data only.", consent: true, consentVersion: "2026-12-14" });
check("founder application 201", f.status === 201);

console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll smoke checks passed");
process.exit(failed ? 1 : 0);
