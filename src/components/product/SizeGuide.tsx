"use client";

import Overlay from "@/components/ui/Overlay";
import { Eyebrow } from "@/components/ui/atoms";

const GUIDES: Record<string, { note: string; head: string[]; rows: string[][] }> = {
  BELTS: {
    note: "Order your trouser waist size. The belt is measured from the buckle fold to the middle hole.",
    head: ["Size", "Waist (in)", "Waist (cm)", "Total length (cm)"],
    rows: ["30", "32", "34", "36", "38", "40", "42"].map((s) => {
      const n = Number(s);
      return [s, `${n}`, `${Math.round(n * 2.54)}`, `${Math.round(n * 2.54 + 18)}`];
    }),
  },
  JACKETS: {
    note: "Cut close through the body. If you are between sizes, or plan to layer knitwear underneath, size up.",
    head: ["Size", "Chest (in)", "Chest (cm)", "Sleeve (cm)"],
    rows: [
      ["XS", "34–35", "86–89", "62"],
      ["S", "36–37", "91–94", "63"],
      ["M", "38–40", "97–102", "64"],
      ["L", "41–43", "104–109", "65"],
      ["XL", "44–46", "112–117", "66"],
      ["XXL", "47–49", "119–124", "67"],
    ],
  },
  SHOES: {
    note: "US men's sizing. Leather soles and uppers relax by about half a size over the first weeks.",
    head: ["US", "UK", "EU", "Foot length (cm)"],
    rows: [
      ["7", "6", "40", "25.0"],
      ["8", "7", "41", "25.8"],
      ["9", "8", "42", "26.7"],
      ["10", "9", "43", "27.5"],
      ["11", "10", "44.5", "28.4"],
      ["12", "11", "46", "29.2"],
    ],
  },
};
GUIDES.SANDALS = { ...GUIDES.SHOES, note: "US sizing. Straps adjust; the footbed moulds to your foot with wear." };

export function hasSizeGuide(category: string) {
  return category in GUIDES;
}

export default function SizeGuide({
  category,
  open,
  onClose,
}: {
  category: string;
  open: boolean;
  onClose: () => void;
}) {
  const g = GUIDES[category];
  if (!g) return null;
  return (
    <Overlay open={open} onClose={onClose} label="Size guide" variant="right">
      <div className="flex-1 overflow-y-auto p-8 pt-16">
        <Eyebrow>Fit &amp; measurements</Eyebrow>
        <h2 className="mt-4 font-serif text-4xl italic">Size guide</h2>
        <p className="mt-4 text-sm leading-relaxed text-bone/60">{g.note}</p>
        <table className="mt-10 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-bone/15">
              {g.head.map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="pb-3 font-display text-[10px] font-normal uppercase tracking-[0.25em] text-gold"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {g.rows.map((r) => (
              <tr key={r[0]} className="border-b border-bone/[0.07]">
                {r.map((c, i) => (
                  <td key={i} className={`py-3 tabular-nums ${i === 0 ? "font-serif text-lg" : "text-bone/70"}`}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-10 text-xs leading-relaxed text-bone/40">
          Still unsure? Raise a ticket from your account and an atelier specialist will reply within a day.
        </p>
      </div>
    </Overlay>
  );
}
