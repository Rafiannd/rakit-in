const DIGIT_COLORS: string[] = [
  "#1E293B", // 0: Black
  "#78350F", // 1: Brown
  "#DC2626", // 2: Red
  "#EA580C", // 3: Orange
  "#EAB308", // 4: Yellow
  "#16A34A", // 5: Green
  "#2563EB", // 6: Blue
  "#9333EA", // 7: Violet
  "#64748B", // 8: Gray
  "#F8FAFC", // 9: White
];

const HEX_COLOR_NAMES_ID: Record<string, string> = {
  "#1E293B": "Hitam",
  "#78350F": "Cokelat",
  "#DC2626": "Merah",
  "#EA580C": "Oranye",
  "#EAB308": "Kuning",
  "#16A34A": "Hijau",
  "#2563EB": "Biru",
  "#9333EA": "Ungu",
  "#64748B": "Abu-abu",
  "#F8FAFC": "Putih",
  "#D97706": "Emas",
  "#CBD5E1": "Perak",
};

const MULTIPLIER_COLORS: Record<number, string> = {
  [-2]: "#CBD5E1", // Silver (0.01)
  [-1]: "#D97706", // Gold (0.1)
  0: "#1E293B", // Black (1)
  1: "#78350F", // Brown (10)
  2: "#DC2626", // Red (100)
  3: "#EA580C", // Orange (1k)
  4: "#EAB308", // Yellow (10k)
  5: "#16A34A", // Green (100k)
  6: "#2563EB", // Blue (1M)
  7: "#9333EA", // Violet (10M)
};

/**
 * Computes 4-band EIA resistor color hex codes for any resistance in Ohms.
 */
export function getResistorColorBands(
  ohms: number
): [string, string, string, string] {
  const safe = Math.max(1, Math.min(99_000_000, ohms || 220));
  const exp = Math.floor(Math.log10(safe));
  const normalized = safe / Math.pow(10, exp);
  let twoDigits = Math.round(normalized * 10);
  let multExp = exp - 1;

  if (twoDigits >= 100) {
    twoDigits = Math.round(twoDigits / 10);
    multExp += 1;
  }

  const d1 = Math.max(0, Math.min(9, Math.floor(twoDigits / 10)));
  const d2 = Math.max(0, Math.min(9, twoDigits % 10));
  const clampedMult = Math.max(-2, Math.min(7, multExp));

  return [
    DIGIT_COLORS[d1],
    DIGIT_COLORS[d2],
    MULTIPLIER_COLORS[clampedMult] ?? "#1E293B",
    "#D97706", // Gold +-5%
  ];
}

export function getResistorColorBandDetails(
  ohms: number
): { hex: string; name: string }[] {
  const bands = getResistorColorBands(ohms);
  return bands.map((hex) => ({
    hex,
    name: HEX_COLOR_NAMES_ID[hex] ?? "Hitam",
  }));
}

export function formatOhms(ohms: number): string {
  if (!Number.isFinite(ohms) || ohms < 0) return "OL";
  if (ohms >= 1_000_000) {
    const val = ohms / 1_000_000;
    return `${Number.isInteger(val) ? val : val.toFixed(2).replace(/\.?0+$/, "")} MΩ`;
  }
  if (ohms >= 1_000) {
    const val = ohms / 1_000;
    return `${Number.isInteger(val) ? val : val.toFixed(2).replace(/\.?0+$/, "")} kΩ`;
  }
  return `${Number.isInteger(ohms) ? ohms : ohms.toFixed(1).replace(/\.0$/, "")} Ω`;
}
