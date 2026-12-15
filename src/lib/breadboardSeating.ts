import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  BB_400_WIDTH,
  getBreadboardCols,
  getHoleNetKey,
  getHoleWorldCoords,
  getPinWorldCoords,
  getRotatedDimensions,
  isBreadboardType,
  isPowerRailRow,
  parseHoleId,
  snapToGrid,
  snapWorldToBreadboardHole,
  type BreadboardRowKey,
} from "@/lib/breadboardMath";
import type { ComponentType, PlacedComponent, Wire } from "@/types/circuit";

export interface PinHoleMatch {
  pinId: string;
  breadboardId: string;
  holeId: string;
  worldX: number;
  worldY: number;
}

export function isBreadboardMountableType(type: ComponentType): boolean {
  const def = COMPONENT_CATALOG[type];
  if (!def) return false;
  if (type === "servo-sg90" || type === "dc-motor") return false;
  return (
    def.category === "passive" ||
    def.category === "io" ||
    def.category === "active-ic"
  );
}

/**
 * Returns all breadboard holes matched by a mountable component's pins (within tolerance).
 */
export function getComponentBreadboardPinMatches(
  component: PlacedComponent,
  breadboards: PlacedComponent[],
  maxRadius = 10
): PinHoleMatch[] {
  if (!isBreadboardMountableType(component.type) || breadboards.length === 0) {
    return [];
  }
  const def = COMPONENT_CATALOG[component.type];
  if (!def) return [];

  const matches: PinHoleMatch[] = [];
  for (const pin of def.pins) {
    const pos = getPinWorldCoords(component, def, pin);
    const snap = snapWorldToBreadboardHole(pos.x, pos.y, breadboards, maxRadius);
    if (snap) {
      matches.push({
        pinId: pin.id,
        breadboardId: snap.breadboard.id,
        holeId: snap.hole.holeId,
        worldX: snap.worldX,
        worldY: snap.worldY,
      });
    }
  }
  return matches;
}

/**
 * Finds all breadboard-mountable components currently seated on the given breadboard.
 */
export function getComponentsSeatedOnBreadboard(
  breadboard: PlacedComponent,
  components: PlacedComponent[],
  maxRadius = 10
): PlacedComponent[] {
  const seated: PlacedComponent[] = [];
  for (const comp of components) {
    if (comp.id === breadboard.id || isBreadboardType(comp.type)) continue;
    const matches = getComponentBreadboardPinMatches(
      comp,
      [breadboard],
      maxRadius
    );
    if (matches.length > 0) {
      seated.push(comp);
    }
  }
  return seated;
}

const SINGLE_ROW_PREF: BreadboardRowKey[] = [
  "h",
  "c",
  "i",
  "b",
  "g",
  "d",
  "a",
  "j",
  "e",
  "f",
];
const TRENCH_ROW_PREF: BreadboardRowKey[] = ["e"];

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  pad = 4
): boolean {
  return (
    ax < bx + bw + pad &&
    ax + aw + pad > bx &&
    ay < by + bh + pad &&
    ay + ah + pad > by
  );
}

function hasComponentOverlap(
  x: number,
  y: number,
  width: number,
  height: number,
  existing: PlacedComponent[],
  ignoreBreadboards: boolean,
  pad = 4
): boolean {
  for (const comp of existing) {
    if (ignoreBreadboards && isBreadboardType(comp.type)) continue;
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;
    const dim = getRotatedDimensions(def, comp.rotation);
    if (rectsOverlap(x, y, width, height, comp.x, comp.y, dim.width, dim.height, pad)) {
      return true;
    }
  }
  return false;
}

/**
 * Finds an empty, non-overlapping placement coordinate when clicking "+" in the catalog.
 * Mountable components auto-seat onto unoccupied breadboard holes/strips; power & instruments
 * park neatly beside the breadboard.
 */
export function findSmartComponentPlacement(
  type: ComponentType,
  components: PlacedComponent[],
  wires: Wire[] = []
): { x: number; y: number } {
  const def = COMPONENT_CATALOG[type];
  if (!def) return { x: 320, y: 160 };

  const breadboards = components.filter((c) => isBreadboardType(c.type));

  // 1. Breadboards: canonical center or stacked cleanly below existing boards
  if (isBreadboardType(type)) {
    if (breadboards.length === 0) {
      return { x: 288, y: 128 };
    }
    let maxBottom = 0;
    for (const bb of breadboards) {
      const bDef = COMPONENT_CATALOG[bb.type];
      maxBottom = Math.max(maxBottom, bb.y + (bDef?.height ?? 304));
    }
    return {
      x: snapToGrid(breadboards[0].x),
      y: snapToGrid(maxBottom + 32),
    };
  }

  // 2. Non-mountable components (power supplies, batteries, multimeter, MCU, servo, motor): dock neatly beside or below breadboard
  if (!isBreadboardMountableType(type) || breadboards.length === 0) {
    const primaryBb = breadboards[0];
    const primaryBbWidth = primaryBb
      ? (COMPONENT_CATALOG[primaryBb.type]?.width ?? BB_400_WIDTH)
      : BB_400_WIDTH;
    const baseLeftX = primaryBb
      ? Math.max(32, snapToGrid(primaryBb.x - def.width - 48))
      : 112;
    const startY = primaryBb ? primaryBb.y : 128;

    // Microcontrollers (Arduino / ESP32) dock cleanly below or left of the breadboard
    if (primaryBb && def.category === "microcontroller") {
      const belowY = snapToGrid(primaryBb.y + 304 + 28);
      for (let stepX = 0; stepX < 4; stepX++) {
        const cx = snapToGrid(primaryBb.x + stepX * (def.width + 24));
        if (!hasComponentOverlap(cx, belowY, def.width, def.height, components, false, 8)) {
          return { x: cx, y: belowY };
        }
      }
    }

    for (let colTry = 0; colTry < 4; colTry++) {
      const cx =
        colTry === 0
          ? baseLeftX
          : primaryBb
            ? snapToGrid(primaryBb.x + primaryBbWidth + 32 + (colTry - 1) * (def.width + 16))
            : snapToGrid(112 + colTry * 144);
      for (let rowStep = 0; rowStep < 8; rowStep++) {
        const cy = snapToGrid(startY + rowStep * 48);
        if (!hasComponentOverlap(cx, cy, def.width, def.height, components, false, 8)) {
          return { x: cx, y: cy };
        }
      }
    }

    const fallbackOffset = (components.length % 5) * 16;
    return {
      x: snapToGrid(320 + fallbackOffset),
      y: snapToGrid(160 + fallbackOffset),
    };
  }

  // 3. Breadboard-mountable components: find free breadboard holes & strips
  const occupiedHoles = new Set<string>();
  const occupiedStrips = new Set<string>();
  const bbMap = new Map(breadboards.map((bb) => [bb.id, bb]));

  const markHole = (bb: PlacedComponent, holeId: string) => {
    occupiedHoles.add(`${bb.id}:${holeId}`);
    const parsed = parseHoleId(holeId);
    if (parsed) {
      const netKey = getHoleNetKey(
        bb.type,
        parsed.row,
        parsed.col,
        Boolean(bb.props.splitPowerRail)
      );
      occupiedStrips.add(`${bb.id}:${netKey}`);
    }
  };

  for (const comp of components) {
    if (isBreadboardType(comp.type)) continue;
    for (const m of getComponentBreadboardPinMatches(comp, breadboards, 10)) {
      const bb = bbMap.get(m.breadboardId);
      if (bb) markHole(bb, m.holeId);
    }
  }

  for (const w of wires) {
    for (const end of [w.from, w.to]) {
      if (end.kind === "hole") {
        const bb = bbMap.get(end.breadboardId);
        if (bb) markHole(bb, end.holeId);
      }
    }
  }

  if (def.pins.length === 0) {
    return { x: snapToGrid(breadboards[0].x + 32), y: snapToGrid(breadboards[0].y + 64) };
  }

  const minPinX = Math.min(...def.pins.map((p) => p.x));
  const minPinY = Math.min(...def.pins.map((p) => p.y));
  const maxPinY = Math.max(...def.pins.map((p) => p.y));
  const isTrenchStraddler = maxPinY - minPinY >= 40;
  const candidateRows = isTrenchStraddler ? TRENCH_ROW_PREF : SINGLE_ROW_PREF;

  for (const requireCleanStrips of [true, false]) {
    for (const bb of breadboards) {
      const cols = getBreadboardCols(bb.type);
      for (const row of candidateRows) {
        for (let col = 2; col <= cols; col++) {
          const anchorCoord = getHoleWorldCoords(bb, `${row}${col}`);
          if (!anchorCoord) continue;

          const candX = anchorCoord.x - minPinX;
          const candY = anchorCoord.y - minPinY;

          if (
            hasComponentOverlap(candX, candY, def.width, def.height, components, true, -2)
          ) {
            continue;
          }

          let validPins = true;
          const localUsedHoles = new Set<string>();
          const localUsedStrips = new Set<string>();

          for (const pin of def.pins) {
            const worldPinX = candX + pin.x;
            const worldPinY = candY + pin.y;
            const snap = snapWorldToBreadboardHole(worldPinX, worldPinY, [bb], 3);
            if (!snap || isPowerRailRow(snap.hole.row)) {
              validPins = false;
              break;
            }
            const holeKey = `${bb.id}:${snap.hole.holeId}`;
            const stripKey = `${bb.id}:${snap.hole.netKey}`;
            if (
              localUsedHoles.has(holeKey) ||
              localUsedStrips.has(stripKey) ||
              occupiedHoles.has(holeKey)
            ) {
              validPins = false;
              break;
            }
            if (requireCleanStrips && occupiedStrips.has(stripKey)) {
              validPins = false;
              break;
            }
            localUsedHoles.add(holeKey);
            localUsedStrips.add(stripKey);
          }

          if (validPins) {
            return { x: candX, y: candY };
          }
        }
      }
    }
  }

  // Fallback if all breadboards are completely packed
  const fallbackOffset = (components.length % 5) * 16;
  return {
    x: snapToGrid(breadboards[0].x + 32 + fallbackOffset),
    y: snapToGrid(breadboards[0].y + 64 + fallbackOffset),
  };
}
