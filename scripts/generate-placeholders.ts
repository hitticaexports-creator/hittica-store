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

/** Leather tones — dark pieces must read with high contrast on the warm stone backdrop. */
const tone: Record<string, string> = {
  Cognac: "#9A5B25",
  Tan: "#A8743F",
  Espresso: "#3B2416",
  "Obsidian Black": "#1A1817",
};

let written = 0;
for (const p of catalog) {
  if (existsSync(path.join(OUT_DIR, `${p.slug}.jpg`))) continue;
  const c = tone[p.color] ?? "#9A5B25";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1500" viewBox="0 0 1200 1500">
  <defs>
    <radialGradient id="sky" cx="50%" cy="30%" r="75%">
      <stop offset="0" stop-color="#F4F1EB"/>
      <stop offset="1" stop-color="#EAE6DF"/>
    </radialGradient>
    <radialGradient id="floor" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="#1A1817" stop-opacity="0.28"/>
      <stop offset="1" stop-color="#1A1817" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="leather" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${c}"/>
      <stop offset="1" stop-color="${c}" stop-opacity="0.82"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="1500" fill="url(#sky)"/>
  <ellipse cx="600" cy="1085" rx="330" ry="46" fill="url(#floor)"/>
  <text x="600" y="1010" text-anchor="middle" font-family="'Cormorant Garamond',Georgia,serif" font-size="560" font-style="italic" fill="url(#leather)">H</text>
  <rect x="48" y="48" width="1104" height="1404" fill="none" stroke="#DFDAD2"/>
  <text x="600" y="1400" text-anchor="middle" font-family="Syne,Inter,Arial,sans-serif" font-size="22" letter-spacing="14" fill="#6B655E" fill-opacity="0.6">HITTICA</text>
</svg>
`;
  writeFileSync(path.join(OUT_DIR, `${p.slug}.svg`), svg);
  written++;
}
console.log(`Placeholders written: ${written}/${catalog.length}`);
