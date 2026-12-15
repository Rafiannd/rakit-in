import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  getHoleWorldCoords,
  getPinWorldCoords,
  isBreadboardType,
} from "@/lib/breadboardMath";
import type { PlacedComponent, Wire, WireAnchor } from "@/types/circuit";

export interface ObstacleRect {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Resolves any pin or breadboard hole anchor into canvas world coordinates.
 */
export function resolveWireAnchorPoint(
  anchor: WireAnchor,
  components: PlacedComponent[]
): Point2D | null {
  if (anchor.kind === "pin") {
    const comp = components.find((c) => c.id === anchor.componentId);
    if (!comp) return null;
    const def = COMPONENT_CATALOG[comp.type];
    const pin = def?.pins.find((p) => p.id === anchor.pinId);
    if (!def || !pin) return null;
    return getPinWorldCoords(comp, def, pin);
  }
  const bb = components.find((c) => c.id === anchor.breadboardId);
  if (!bb) return null;
  return getHoleWorldCoords(bb, anchor.holeId);
}

/**
 * Builds world-space bounding rectangles for non-breadboard components
 * so orthogonal wires can route around IC chips and component bodies.
 */
export function getComponentObstacleRects(
  components: PlacedComponent[],
  excludeIds: Set<string> = new Set()
): ObstacleRect[] {
  const rects: ObstacleRect[] = [];
  for (const comp of components) {
    if (isBreadboardType(comp.type) || excludeIds.has(comp.id)) continue;
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;
    const isPortrait = comp.rotation === 90 || comp.rotation === 270;
    const w = isPortrait ? def.height : def.width;
    const h = isPortrait ? def.width : def.height;

    if (comp.type.startsWith("ic-74ls")) {
      // Protect IC body & pin numbers while allowing clean entry to top/bottom pin rows
      if (isPortrait) {
        rects.push({
          id: comp.id,
          x1: comp.x + 8,
          y1: comp.y - 2,
          x2: comp.x + w - 8,
          y2: comp.y + h + 2,
        });
      } else {
        rects.push({
          id: comp.id,
          x1: comp.x - 2,
          y1: comp.y + 8,
          x2: comp.x + w + 2,
          y2: comp.y + h - 8,
        });
      }
    } else {
      rects.push({
        id: comp.id,
        x1: comp.x + 4,
        y1: comp.y + 4,
        x2: comp.x + Math.max(8, w - 4),
        y2: comp.y + Math.max(8, h - 4),
      });
    }
  }
  return rects;
}

function segmentHitsRect(a: Point2D, b: Point2D, r: ObstacleRect): boolean {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);

  // Axis-aligned orthogonal segments
  if (Math.abs(a.x - b.x) < 0.5) {
    const x = a.x;
    return x > r.x1 && x < r.x2 && maxY > r.y1 && minY < r.y2;
  }
  if (Math.abs(a.y - b.y) < 0.5) {
    const y = a.y;
    return y > r.y1 && y < r.y2 && maxX > r.x1 && minX < r.x2;
  }
  return maxX > r.x1 && minX < r.x2 && maxY > r.y1 && minY < r.y2;
}

function countPolylineObstacleHits(
  pts: Point2D[],
  obstacles: ObstacleRect[]
): number {
  let hits = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    for (const r of obstacles) {
      if (segmentHitsRect(pts[i], pts[i + 1], r)) {
        hits += 1;
      }
    }
  }
  return hits;
}

function polylineLength(pts: Point2D[]): number {
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total +=
      Math.abs(pts[i + 1].x - pts[i].x) + Math.abs(pts[i + 1].y - pts[i].y);
  }
  return total;
}

/**
 * Picks an obstacle-avoiding orthogonal polyline between p1 and p2
 * with an optional parallel lane offset for non-overlapping multi-wire tidy routing.
 */
export function computeSmartOrthogonalPoints(
  p1: Point2D,
  p2: Point2D,
  obstacles: ObstacleRect[],
  laneSlot = 0,
  bowDown = false,
  bowSlot: 0 | 1 = 0
): Point2D[] {
  const absDx = Math.abs(p2.x - p1.x);
  const absDy = Math.abs(p2.y - p1.y);
  const lanePx = laneSlot * 8;

  if (bowDown && absDx >= 2) {
    const channelOffset = (bowSlot === 0 ? 28 : 14) + Math.abs(laneSlot) * 7;
    const yDrop = Math.max(p1.y, p2.y) + channelOffset;
    return [p1, { x: p1.x, y: yDrop }, { x: p2.x, y: yDrop }, p2];
  }

  const candidates: Point2D[][] = [];

  if ((absDx < 2 || absDy < 2) && laneSlot === 0) {
    candidates.push([p1, p2]);
  }

  // Standard Z/U orthogonal routes shifted cleanly by lanePx
  const yMid = (p1.y + p2.y) / 2 + lanePx;
  candidates.push([p1, { x: p1.x, y: yMid }, { x: p2.x, y: yMid }, p2]);

  const xMid = (p1.x + p2.x) / 2 + lanePx;
  candidates.push([p1, { x: xMid, y: p1.y }, { x: xMid, y: p2.y }, p2]);

  // L-shaped corners when laneSlot === 0
  if (laneSlot === 0 && absDx >= 2 && absDy >= 2) {
    candidates.push([p1, { x: p1.x, y: p2.y }, p2]);
    candidates.push([p1, { x: p2.x, y: p1.y }, p2]);
  }

  // Detour above/below blocking obstacles in horizontal span
  const spanMinX = Math.min(p1.x, p2.x) - 16;
  const spanMaxX = Math.max(p1.x, p2.x) + 16;
  const spanMinY = Math.min(p1.y, p2.y) - 16;
  const spanMaxY = Math.max(p1.y, p2.y) + 16;

  const hBandObs = obstacles.filter(
    (r) => r.x2 >= spanMinX && r.x1 <= spanMaxX
  );
  if (hBandObs.length > 0) {
    const minY = Math.min(...hBandObs.map((r) => r.y1));
    const maxY = Math.max(...hBandObs.map((r) => r.y2));
    const yAbove = minY - 14 - Math.abs(laneSlot) * 7;
    const yBelow = maxY + 14 + Math.abs(laneSlot) * 7;
    candidates.push([p1, { x: p1.x, y: yAbove }, { x: p2.x, y: yAbove }, p2]);
    candidates.push([p1, { x: p1.x, y: yBelow }, { x: p2.x, y: yBelow }, p2]);
    for (const obs of hBandObs) {
      const oyAbove = obs.y1 - 10 - Math.abs(laneSlot) * 6;
      const oyBelow = obs.y2 + 10 + Math.abs(laneSlot) * 6;
      candidates.push([p1, { x: p1.x, y: oyAbove }, { x: p2.x, y: oyAbove }, p2]);
      candidates.push([p1, { x: p1.x, y: oyBelow }, { x: p2.x, y: oyBelow }, p2]);
    }
  }

  const vBandObs = obstacles.filter(
    (r) => r.y2 >= spanMinY && r.y1 <= spanMaxY
  );
  if (vBandObs.length > 0) {
    const minX = Math.min(...vBandObs.map((r) => r.x1));
    const maxX = Math.max(...vBandObs.map((r) => r.x2));
    const xLeft = minX - 14 - Math.abs(laneSlot) * 7;
    const xRight = maxX + 14 + Math.abs(laneSlot) * 7;
    candidates.push([p1, { x: xLeft, y: p1.y }, { x: xLeft, y: p2.y }, p2]);
    candidates.push([p1, { x: xRight, y: p1.y }, { x: xRight, y: p2.y }, p2]);
    for (const obs of vBandObs) {
      const oxLeft = obs.x1 - 10 - Math.abs(laneSlot) * 6;
      const oxRight = obs.x2 + 10 + Math.abs(laneSlot) * 6;
      candidates.push([p1, { x: oxLeft, y: p1.y }, { x: oxLeft, y: p2.y }, p2]);
      candidates.push([p1, { x: oxRight, y: p1.y }, { x: oxRight, y: p2.y }, p2]);
    }
  }

  let best = candidates[0];
  let bestScore = Infinity;
  for (const pts of candidates) {
    const hits = countPolylineObstacleHits(pts, obstacles);
    const len = polylineLength(pts);
    const score = hits * 10000 + len;
    if (score < bestScore) {
      bestScore = score;
      best = pts;
    }
  }
  return best;
}

const LANE_OFFSETS = [0, 1, -1, 2, -2, 3, -3, 4, -4];

/**
 * Groups wires occupying nearby horizontal/vertical bands and assigns distinct lane slots
 * so tidied wires sit neatly side-by-side without overlapping.
 */
export function assignTidyWireLanes(
  wires: Wire[],
  components: PlacedComponent[]
): Record<string, number> {
  const avoIds = new Set(
    components.filter((c) => c.type === "avo-probe").map((c) => c.id)
  );
  const isAvoWire = (w: Wire) => {
    const match = (a: WireAnchor) =>
      a.kind === "pin" &&
      avoIds.has(a.componentId) &&
      (a.pinId === "red" || a.pinId === "black");
    return match(w.from) || match(w.to);
  };

  const buckets = new Map<string, { id: string; spanStart: number }[]>();
  for (const w of wires) {
    if (isAvoWire(w)) continue;
    const p1 = resolveWireAnchorPoint(w.from, components);
    const p2 = resolveWireAnchorPoint(w.to, components);
    if (!p1 || !p2) continue;

    const absDx = Math.abs(p2.x - p1.x);
    const absDy = Math.abs(p2.y - p1.y);
    const key =
      absDx >= absDy
        ? `H:${Math.round((p1.y + p2.y) / 2 / 20)}`
        : `V:${Math.round((p1.x + p2.x) / 2 / 20)}`;
    const list = buckets.get(key) ?? [];
    list.push({
      id: w.id,
      spanStart: absDx >= absDy ? Math.min(p1.x, p2.x) : Math.min(p1.y, p2.y),
    });
    buckets.set(key, list);
  }

  const lanes: Record<string, number> = {};
  for (const group of buckets.values()) {
    group.sort((a, b) => a.spanStart - b.spanStart);
    group.forEach((entry, idx) => {
      lanes[entry.id] = LANE_OFFSETS[idx % LANE_OFFSETS.length];
    });
  }
  return lanes;
}
