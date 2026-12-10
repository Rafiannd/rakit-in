import type {
  ComponentDefinition,
  ComponentType,
  PinDefinition,
  PlacedComponent,
  RotationDeg,
} from "@/types/circuit";

export const GRID_PITCH = 16;
export const BB_LEFT_OFFSET = 32; // 2 * 16
export const BB_HEIGHT = 304; // 19 * 16
export const BB_400_WIDTH = 528; // 32 + 29*16 + 32
export const BB_830_WIDTH = 1056; // 32 + 62*16 + 32

export type BreadboardRowKey =
  | "tp"
  | "tm"
  | "a"
  | "b"
  | "c"
  | "d"
  | "e"
  | "f"
  | "g"
  | "h"
  | "i"
  | "j"
  | "bp"
  | "bm";

export interface BreadboardHoleCoord {
  holeId: string;
  row: BreadboardRowKey;
  col: number;
  localX: number;
  localY: number;
  netKey: string;
}

export const ROW_INDEX_TO_KEY: Record<number, BreadboardRowKey> = {
  1: "tp",
  2: "tm",
  4: "a",
  5: "b",
  6: "c",
  7: "d",
  8: "e",
  11: "f",
  12: "g",
  13: "h",
  14: "i",
  15: "j",
  17: "bp",
  18: "bm",
};

export const ROW_KEY_TO_INDEX: Record<BreadboardRowKey, number> = {
  tp: 1,
  tm: 2,
  a: 4,
  b: 5,
  c: 6,
  d: 7,
  e: 8,
  f: 11,
  g: 12,
  h: 13,
  i: 14,
  j: 15,
  bp: 17,
  bm: 18,
};

export const TERMINAL_ROWS_TOP: BreadboardRowKey[] = ["a", "b", "c", "d", "e"];
export const TERMINAL_ROWS_BOT: BreadboardRowKey[] = ["f", "g", "h", "i", "j"];
export const POWER_RAIL_ROWS: BreadboardRowKey[] = ["tp", "tm", "bp", "bm"];

// 5 groups of 5 holes = 25 holes per rail for 400-pin (cols 1..30)
export const POWER_COLS_400: number[] = [
  2, 3, 4, 5, 6,
  8, 9, 10, 11, 12,
  14, 15, 16, 17, 18,
  20, 21, 22, 23, 24,
  26, 27, 28, 29, 30,
];

// 10 groups of 5 holes = 50 holes per rail for 830-pin (cols 1..63)
export const POWER_COLS_830: number[] = [
  2, 3, 4, 5, 6,
  8, 9, 10, 11, 12,
  14, 15, 16, 17, 18,
  20, 21, 22, 23, 24,
  26, 27, 28, 29, 30,
  34, 35, 36, 37, 38,
  40, 41, 42, 43, 44,
  46, 47, 48, 49, 50,
  52, 53, 54, 55, 56,
  58, 59, 60, 61, 62,
];

const POWER_COL_SET_400 = new Set(POWER_COLS_400);
const POWER_COL_SET_830 = new Set(POWER_COLS_830);

export function isBreadboardType(type: ComponentType): boolean {
  return type === "breadboard-400" || type === "breadboard-830";
}

export function getBreadboardCols(type: ComponentType): number {
  return type === "breadboard-830" ? 63 : 30;
}

export function getPowerCols(type: ComponentType): number[] {
  return type === "breadboard-830" ? POWER_COLS_830 : POWER_COLS_400;
}

export function isPowerRailRow(row: BreadboardRowKey): boolean {
  return row === "tp" || row === "tm" || row === "bp" || row === "bm";
}

export function formatHoleId(row: BreadboardRowKey, col: number): string {
  return `${row}${col}`;
}

export function parseHoleId(
  holeId: string
): { row: BreadboardRowKey; col: number } | null {
  const match = /^(tp|tm|bp|bm|[a-j])(\d+)$/.exec(holeId);
  if (!match) return null;
  return {
    row: match[1] as BreadboardRowKey,
    col: Number(match[2]),
  };
}

export function getHoleNetKey(
  breadboardType: ComponentType,
  row: BreadboardRowKey,
  col: number,
  splitPowerRail = false
): string {
  if (isPowerRailRow(row)) {
    if (breadboardType === "breadboard-830" && splitPowerRail) {
      const half = col <= 30 ? "L" : "R";
      return `rail:${row}:${half}`;
    }
    return `rail:${row}`;
  }
  const half =
    row === "a" || row === "b" || row === "c" || row === "d" || row === "e"
      ? "top"
      : "bot";
  return `strip:${half}:${col}`;
}

export function getHoleLocalCoords(
  row: BreadboardRowKey,
  col: number
): { x: number; y: number } {
  const rowIndex = ROW_KEY_TO_INDEX[row];
  return {
    x: BB_LEFT_OFFSET + (col - 1) * GRID_PITCH,
    y: rowIndex * GRID_PITCH,
  };
}

export function getHoleWorldCoords(
  breadboard: PlacedComponent,
  holeId: string
): { x: number; y: number } | null {
  const parsed = parseHoleId(holeId);
  if (!parsed) return null;
  const local = getHoleLocalCoords(parsed.row, parsed.col);
  return {
    x: breadboard.x + local.x,
    y: breadboard.y + local.y,
  };
}

/**
 * O(1) Grid Math snapping from world coordinates to the nearest valid breadboard hole.
 */
export function snapWorldToBreadboardHole(
  wx: number,
  wy: number,
  breadboards: PlacedComponent[],
  maxRadius = 28
): {
  breadboard: PlacedComponent;
  hole: BreadboardHoleCoord;
  worldX: number;
  worldY: number;
  distance: number;
} | null {
  let best: {
    breadboard: PlacedComponent;
    hole: BreadboardHoleCoord;
    worldX: number;
    worldY: number;
    distance: number;
  } | null = null;

  for (const bb of breadboards) {
    const cols = getBreadboardCols(bb.type);
    const powerSet =
      bb.type === "breadboard-830" ? POWER_COL_SET_830 : POWER_COL_SET_400;

    const approxCol = Math.round((wx - (bb.x + BB_LEFT_OFFSET)) / GRID_PITCH) + 1;
    const approxRowIdx = Math.round((wy - bb.y) / GRID_PITCH);

    // Check candidate neighborhood (+-1 row/col) in case pointer is near a gap
    for (let rDelta = -1; rDelta <= 1; rDelta++) {
      const rIdx = approxRowIdx + rDelta;
      const rowKey = ROW_INDEX_TO_KEY[rIdx];
      if (!rowKey) continue;

      for (let cDelta = -1; cDelta <= 1; cDelta++) {
        const col = approxCol + cDelta;
        if (col < 1 || col > cols) continue;
        if (isPowerRailRow(rowKey) && !powerSet.has(col)) continue;

        const localX = BB_LEFT_OFFSET + (col - 1) * GRID_PITCH;
        const localY = rIdx * GRID_PITCH;
        const hx = bb.x + localX;
        const hy = bb.y + localY;
        const dist = Math.hypot(wx - hx, wy - hy);

        if (dist <= maxRadius && (!best || dist < best.distance)) {
          best = {
            breadboard: bb,
            hole: {
              holeId: formatHoleId(rowKey, col),
              row: rowKey,
              col,
              localX,
              localY,
              netKey: getHoleNetKey(
                bb.type,
                rowKey,
                col,
                Boolean(bb.props.splitPowerRail)
              ),
            },
            worldX: hx,
            worldY: hy,
            distance: dist,
          };
        }
      }
    }
  }

  return best;
}

/**
 * Generates ONE combined SVG path string for all 400 or 830 breadboard holes.
 * Keeps DOM node count ultra-low (1 <path> element instead of 830 <circle> elements).
 */
export function buildBreadboardHolesPath(type: ComponentType): string {
  const cols = getBreadboardCols(type);
  const powerCols = getPowerCols(type);
  const halfSize = 2.7;
  const fullSize = halfSize * 2;
  const parts: string[] = [];

  const pushHole = (cx: number, cy: number) => {
    const x = cx - halfSize;
    const y = cy - halfSize;
    parts.push(`M${x} ${y}h${fullSize}v${fullSize}h-${fullSize}Z`);
  };

  // Power rails (4 rows)
  for (const row of POWER_RAIL_ROWS) {
    const y = ROW_KEY_TO_INDEX[row] * GRID_PITCH;
    for (const col of powerCols) {
      const x = BB_LEFT_OFFSET + (col - 1) * GRID_PITCH;
      pushHole(x, y);
    }
  }

  // Terminal strips (10 rows x cols)
  const terminalRows: BreadboardRowKey[] = [
    ...TERMINAL_ROWS_TOP,
    ...TERMINAL_ROWS_BOT,
  ];
  for (const row of terminalRows) {
    const y = ROW_KEY_TO_INDEX[row] * GRID_PITCH;
    for (let col = 1; col <= cols; col++) {
      const x = BB_LEFT_OFFSET + (col - 1) * GRID_PITCH;
      pushHole(x, y);
    }
  }

  return parts.join("");
}

/**
 * Generates ONE combined SVG path string for X-Ray copper strips inside the breadboard.
 */
export function buildBreadboardXRayPath(
  type: ComponentType,
  splitPowerRail: boolean
): string {
  const cols = getBreadboardCols(type);
  const parts: string[] = [];

  // Horizontal power rails
  const drawRail = (y: number, colStart: number, colEnd: number) => {
    const x1 = BB_LEFT_OFFSET + (colStart - 1) * GRID_PITCH;
    const x2 = BB_LEFT_OFFSET + (colEnd - 1) * GRID_PITCH;
    parts.push(`M${x1} ${y}H${x2}`);
  };

  for (const row of POWER_RAIL_ROWS) {
    const y = ROW_KEY_TO_INDEX[row] * GRID_PITCH;
    if (type === "breadboard-830" && splitPowerRail) {
      drawRail(y, 2, 30);
      drawRail(y, 34, 62);
    } else if (type === "breadboard-830") {
      drawRail(y, 2, 62);
    } else {
      drawRail(y, 2, 30);
    }
  }

  // Vertical 5-hole terminal strips
  const yTopStart = ROW_KEY_TO_INDEX.a * GRID_PITCH;
  const yTopEnd = ROW_KEY_TO_INDEX.e * GRID_PITCH;
  const yBotStart = ROW_KEY_TO_INDEX.f * GRID_PITCH;
  const yBotEnd = ROW_KEY_TO_INDEX.j * GRID_PITCH;

  for (let col = 1; col <= cols; col++) {
    const x = BB_LEFT_OFFSET + (col - 1) * GRID_PITCH;
    parts.push(`M${x} ${yTopStart}V${yTopEnd}`);
    parts.push(`M${x} ${yBotStart}V${yBotEnd}`);
  }

  return parts.join("");
}

export function getRotatedDimensions(
  def: ComponentDefinition,
  rotation: RotationDeg
): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: def.height, height: def.width };
  }
  return { width: def.width, height: def.height };
}

export function getRotatedPinLocalCoords(
  def: ComponentDefinition,
  pin: PinDefinition,
  rotation: RotationDeg
): { x: number; y: number } {
  switch (rotation) {
    case 90:
      return { x: def.height - pin.y, y: pin.x };
    case 180:
      return { x: def.width - pin.x, y: def.height - pin.y };
    case 270:
      return { x: pin.y, y: def.width - pin.x };
    case 0:
    default:
      return { x: pin.x, y: pin.y };
  }
}

export function getPinWorldCoords(
  component: PlacedComponent,
  def: ComponentDefinition,
  pin: PinDefinition
): { x: number; y: number } {
  const local = getRotatedPinLocalCoords(def, pin, component.rotation);
  return {
    x: component.x + local.x,
    y: component.y + local.y,
  };
}

export function snapToGrid(value: number, pitch = GRID_PITCH): number {
  return Math.round(value / pitch) * pitch;
}

function roundedRectSubpath(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): string {
  return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
}

/**
 * Returns the `${breadboardId}:${netKey}` key for a given hole on a breadboard.
 */
export function getStripKeyForHole(
  breadboard: PlacedComponent,
  holeId: string
): string | null {
  const parsed = parseHoleId(holeId);
  if (!parsed) return null;
  const netKey = getHoleNetKey(
    breadboard.type,
    parsed.row,
    parsed.col,
    Boolean(breadboard.props.splitPowerRail)
  );
  return `${breadboard.id}:${netKey}`;
}

/**
 * Builds ONE combined SVG path highlighting all requested breadboard strips/rails.
 * Keeps canvas SVG DOM under budget regardless of how many connected strips light up.
 */
export function buildBreadboardStripHighlightPath(
  breadboards: PlacedComponent[],
  stripKeys: string[]
): string {
  if (stripKeys.length === 0) return "";
  const bbMap = new Map(breadboards.map((bb) => [bb.id, bb]));
  const uniqueKeys = new Set(stripKeys);
  const parts: string[] = [];
  const pad = 6;

  for (const key of uniqueKeys) {
    const firstColon = key.indexOf(":");
    if (firstColon === -1) continue;
    const bbId = key.slice(0, firstColon);
    const netKey = key.slice(firstColon + 1);
    const bb = bbMap.get(bbId);
    if (!bb) continue;

    if (netKey.startsWith("strip:")) {
      const stripMatch = /^strip:(top|bot):(\d+)$/.exec(netKey);
      if (!stripMatch) continue;
      const half = stripMatch[1];
      const col = Number(stripMatch[2]);
      const cx = bb.x + BB_LEFT_OFFSET + (col - 1) * GRID_PITCH;
      const y1 =
        bb.y +
        (half === "top" ? ROW_KEY_TO_INDEX.a : ROW_KEY_TO_INDEX.f) * GRID_PITCH;
      const y2 =
        bb.y +
        (half === "top" ? ROW_KEY_TO_INDEX.e : ROW_KEY_TO_INDEX.j) * GRID_PITCH;
      parts.push(
        roundedRectSubpath(
          cx - pad,
          y1 - pad,
          pad * 2,
          y2 - y1 + pad * 2,
          pad
        )
      );
      continue;
    }

    if (netKey.startsWith("rail:")) {
      const railMatch = /^rail:(tp|tm|bp|bm)(?::(L|R))?$/.exec(netKey);
      if (!railMatch) continue;
      const row = railMatch[1] as BreadboardRowKey;
      const half = railMatch[2];
      const cy = bb.y + ROW_KEY_TO_INDEX[row] * GRID_PITCH;
      let colStart = 2;
      let colEnd = bb.type === "breadboard-830" ? 62 : 30;
      if (half === "L") {
        colStart = 2;
        colEnd = 30;
      } else if (half === "R") {
        colStart = 34;
        colEnd = 62;
      }
      const x1 = bb.x + BB_LEFT_OFFSET + (colStart - 1) * GRID_PITCH;
      const x2 = bb.x + BB_LEFT_OFFSET + (colEnd - 1) * GRID_PITCH;
      parts.push(
        roundedRectSubpath(
          x1 - pad,
          cy - pad,
          x2 - x1 + pad * 2,
          pad * 2,
          pad
        )
      );
    }
  }

  return parts.join("");
}

