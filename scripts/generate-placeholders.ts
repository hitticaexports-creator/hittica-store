/**
 * Writes on-brand SVG placeholders to public/images/products/<slug>.svg for
 * every catalog product that has no real photo (<slug>.jpg) yet.
 * Run: npx tsx scripts/generate-placeholders.ts
 */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { catalog } from "../prisma/catalog";

const OUT_DIR = path.join(process.cwd(), "public", "images", "products");
mkdirSync(OUT_DIR, { recursive: true });

const tone: Record<string, string> = {
  Cognac: "#9A5B25",
  Tan: "#B07A45",
  Espresso: "#4A2C1A",
  "Obsidian Black": "#2A2622",
};


let written = 0;
for (const p of catalog) {
  if (existsSync(path.join(OUT_DIR, `${p.slug}.jpg`))) continue;
  const c = tone[p.color] ?? "#9A5B25";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="60%">
      <stop offset="0" stop-color="${c}" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="${c}" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#0A0A0A" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="s" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#C5A059" stop-opacity="0.9"/>
      <stop offset="1" stop-color="#C5A059" stop-opacity="0.2"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="1500" fill="#0A0A0A"/>
  <rect width="1200" height="1500" fill="url(#g)"/>
  <rect x="48" y="48" width="1104" height="1404" fill="none" stroke="#C5A059" stroke-opacity="0.25"/>
  <text x="600" y="860" text-anchor="middle" font-family="'Cormorant Garamond',Georgia,serif" font-size="420" font-style="italic" fill="url(#s)">H</text>
  <text x="600" y="1400" text-anchor="middle" font-family="Syne,Inter,Arial,sans-serif" font-size="22" letter-spacing="14" fill="#F2EFE9" fill-opacity="0.45">HITTICA</text>
</svg>
`;
  writeFileSync(path.join(OUT_DIR, `${p.slug}.svg`), svg);
  written++;
}
console.log(`Placeholders written: ${written}/${catalog.length}`);
