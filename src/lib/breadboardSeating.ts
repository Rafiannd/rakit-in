import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  BB_400_WIDTH,
  BB_LEFT_OFFSET,
  GRID_PITCH,
  ROW_INDEX_TO_KEY,
  getBreadboardCols,
  getHoleLocalCoords,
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
 * Components that can magnetically snap their pins onto breadboard terminal holes.
 * Includes mountable parts plus Arduino Uno R3 and ESP32 DevKit V1 (which can also live off-board).
 */
export function isBreadboardSnappableType(type: ComponentType): boolean {
  return (
    isBreadboardMountableType(type) ||
    type === "arduino-uno" ||
    type === "esp32-devkit"
  );
}

/**
 * Returns all breadboard holes matched by a snappable component's pins (within tolerance).
 */
export function getComponentBreadboardPinMatches(
  component: PlacedComponent,
  breadboards: PlacedComponent[],
  maxRadius = 10
): PinHoleMatch[] {
  if (!isBreadboardSnappableType(component.type) || breadboards.length === 0) {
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
 * Magnetically snaps Arduino Uno R3 or ESP32 DevKit V1 onto breadboard terminal holes
 * when dragged close to the breadboard, returning exact aligned coordinates + matched holes.
 * Returns null when dragged away from the breadboard so the MCU can still move freely off-board.
 */
export function snapComponentToBreadboardIfNear(
  component: PlacedComponent,
  rawX: number,
  rawY: number,
  breadboards: PlacedComponent[],
  maxCaptureDist = 28
): { x: number; y: number; matches: PinHoleMatch[] } | null {
  if (
    (component.type !== "arduino-uno" && component.type !== "esp32-devkit") ||
    breadboards.length === 0
  ) {
    return null;
  }
  const def = COMPONENT_CATALOG[component.type];
  if (!def || def.pins.length === 0) return null;

  const pin0 = def.pins[0];
  const originComp: PlacedComponent = { ...component, x: 0, y: 0 };
  const pin0Offset = getPinWorldCoords(originComp, def, pin0);
  const approxPin0X = rawX + pin0Offset.x;
  const approxPin0Y = rawY + pin0Offset.y;

  let best: { x: number; y: number; dist: number; matches: PinHoleMatch[] } | null =
    null;

  for (const bb of breadboards) {
    const cols = getBreadboardCols(bb.type);
    const approxCol =
      Math.round((approxPin0X - (bb.x + BB_LEFT_OFFSET)) / GRID_PITCH) + 1;
    const approxRowIdx = Math.round((approxPin0Y - bb.y) / GRID_PITCH);

    for (let rDelta = -2; rDelta <= 2; rDelta++) {
      const rIdx = approxRowIdx + rDelta;
      const rowKey = ROW_INDEX_TO_KEY[rIdx];
      if (!rowKey || isPowerRailRow(rowKey)) continue;

      for (let cDelta = -2; cDelta <= 2; cDelta++) {
        const col = approxCol + cDelta;
        if (col < 1 || col > cols) continue;

        const holeLocal = getHoleLocalCoords(rowKey, col);
        const candX = bb.x + holeLocal.x - pin0Offset.x;
        const candY = bb.y + holeLocal.y - pin0Offset.y;
        const dist = Math.hypot(candX - rawX, candY - rawY);

        if (dist > maxCaptureDist || (best && dist >= best.dist)) continue;

        const candComp: PlacedComponent = { ...component, x: candX, y: candY };
        const matches: PinHoleMatch[] = [];
        const usedHoles = new Set<string>();
        let allValid = true;

        for (const pin of def.pins) {
          const pos = getPinWorldCoords(candComp, def, pin);
          const snap = snapWorldToBreadboardHole(pos.x, pos.y, [bb], 2);
          if (!snap || isPowerRailRow(snap.hole.row)) {
            allValid = false;
            break;
          }
          if (usedHoles.has(snap.hole.holeId)) {
            allValid = false;
            break;
          }
          usedHoles.add(snap.hole.holeId);
          matches.push({
            pinId: pin.id,
            breadboardId: bb.id,
            holeId: snap.hole.holeId,
            worldX: snap.worldX,
            worldY: snap.worldY,
          });
        }

        if (allValid && matches.length === def.pins.length) {
          best = { x: candX, y: candY, dist, matches };
        }
      }
    }
  }

  return best ? { x: best.x, y: best.y, matches: best.matches } : null;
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

  // 2. Try seating microcontrollers onto free breadboard strips straddling the trench first
  if (def.category === "microcontroller" && breadboards.length > 0) {
    const bbMap = new Map(breadboards.map((bb) => [bb.id, bb]));
    const occupiedHoles = new Set<string>();
    const occupiedStrips = new Set<string>();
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

    const pin0 = def.pins[0];
    const mcuRows: BreadboardRowKey[] =
      type === "esp32-devkit" ? ["d", "c", "e"] : ["b", "c", "a", "d"];

    for (const requireCleanStrips of [true, false]) {
      for (const bb of breadboards) {
        const cols = getBreadboardCols(bb.type);
        for (const row of mcuRows) {
          for (let col = 1; col <= cols; col++) {
            const anchorCoord = getHoleWorldCoords(bb, `${row}${col}`);
            if (!anchorCoord || !pin0) continue;
            const candX = anchorCoord.x - pin0.x;
            const candY = anchorCoord.y - pin0.y;
            if (
              hasComponentOverlap(candX, candY, def.width, def.height, components, true, 0)
            ) {
              continue;
            }
            const candComp: PlacedComponent = {
              id: "cand-mcu",
              type,
              x: candX,
              y: candY,
              rotation: 0,
              props: {},
            };
            let valid = true;
            const localHoles = new Set<string>();
            for (const pin of def.pins) {
              const wc = getPinWorldCoords(candComp, def, pin);
              const snap = snapWorldToBreadboardHole(wc.x, wc.y, [bb], 2);
              if (!snap || isPowerRailRow(snap.hole.row)) {
                valid = false;
                break;
              }
              const hk = `${bb.id}:${snap.hole.holeId}`;
              const sk = `${bb.id}:${snap.hole.netKey}`;
              if (localHoles.has(hk) || occupiedHoles.has(hk)) {
                valid = false;
                break;
              }
              if (requireCleanStrips && occupiedStrips.has(sk)) {
                valid = false;
                break;
              }
              localHoles.add(hk);
            }
            if (valid) {
              return { x: candX, y: candY };
            }
          }
        }
      }
    }
  }

  // 3. Non-mountable components (or fallback when breadboard has no space for MCU): dock neatly beside or below breadboard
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
