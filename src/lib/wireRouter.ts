import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  getHoleWorldCoords,
  getPinWorldCoords,
  isBreadboardType,
} from "@/lib/breadboardMath";
import type {
  PlacedComponent,
  Wire,
  WireAnchor,
  WireRouteMode,
  WireWaypoint,
} from "@/types/circuit";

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

  if (absDx < 2 || absDy < 2) {
    // Only use a direct straight segment when adjacent (<= 18px, no intermediate hole covered).
    // When spanning across intermediate breadboard holes, jog +-8px into the inter-hole channel!
    if (Math.max(absDx, absDy) <= 18 && laneSlot === 0) {
      candidates.push([p1, p2]);
    } else if (absDx < 2) {
      const baseOffset = laneSlot !== 0 ? lanePx : (bowSlot === 1 ? -8 : 8);
      const altOffset = -baseOffset;
      candidates.push([
        p1,
        { x: p1.x + baseOffset, y: p1.y },
        { x: p1.x + baseOffset, y: p2.y },
        p2,
      ]);
      candidates.push([
        p1,
        { x: p1.x + altOffset, y: p1.y },
        { x: p1.x + altOffset, y: p2.y },
        p2,
      ]);
    } else {
      const baseOffset = laneSlot !== 0 ? lanePx : (bowDown ? 8 : -8);
      const altOffset = -baseOffset;
      candidates.push([
        p1,
        { x: p1.x, y: p1.y + baseOffset },
        { x: p2.x, y: p1.y + baseOffset },
        p2,
      ]);
      candidates.push([
        p1,
        { x: p1.x, y: p1.y + altOffset },
        { x: p2.x, y: p1.y + altOffset },
        p2,
      ]);
    }
  } else {
    // Standard Z/U orthogonal routes shifted cleanly by lanePx for non-collinear wires
    const yMid = (p1.y + p2.y) / 2 + lanePx;
    candidates.push([p1, { x: p1.x, y: yMid }, { x: p2.x, y: yMid }, p2]);

    const xMid = (p1.x + p2.x) / 2 + lanePx;
    candidates.push([p1, { x: xMid, y: p1.y }, { x: xMid, y: p2.y }, p2]);
  }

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

export function buildRoundedOrthoPath(
  pts: { x: number; y: number }[],
  maxRadius = 7
): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;

  const segments: string[] = [`M ${pts[0].x} ${pts[0].y}`];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const vx1 = curr.x - prev.x;
    const vy1 = curr.y - prev.y;
    const len1 = Math.hypot(vx1, vy1);
    const vx2 = next.x - curr.x;
    const vy2 = next.y - curr.y;
    const len2 = Math.hypot(vx2, vy2);
    const r = Math.min(maxRadius, len1 / 2, len2 / 2);

    if (r < 1 || len1 === 0 || len2 === 0) {
      segments.push(`L ${curr.x} ${curr.y}`);
    } else {
      const inX = curr.x - (vx1 / len1) * r;
      const inY = curr.y - (vy1 / len1) * r;
      const outX = curr.x + (vx2 / len2) * r;
      const outY = curr.y + (vy2 / len2) * r;
      segments.push(
        `L ${inX.toFixed(2)} ${inY.toFixed(2)} Q ${curr.x} ${curr.y} ${outX.toFixed(2)} ${outY.toFixed(2)}`
      );
    }
  }
  const last = pts[pts.length - 1];
  segments.push(`L ${last.x} ${last.y}`);
  return segments.join(" ");
}

function getLongestSegmentMidpoint(
  pts: { x: number; y: number }[]
): { x: number; y: number } {
  if (pts.length === 0) return { x: 0, y: 0 };
  if (pts.length === 1) return pts[0];
  let bestMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  let bestLen = -1;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
    if (len > bestLen) {
      bestLen = len;
      bestMid = {
        x: (pts[i].x + pts[i + 1].x) / 2,
        y: (pts[i].y + pts[i + 1].y) / 2,
      };
    }
  }
  return bestMid;
}

export function buildWireGeometry(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  routeMode: WireRouteMode = "curved",
  bowDown = false,
  bowSlot: 0 | 1 = 0,
  obstacles: ObstacleRect[] = [],
  tidyLane = 0,
  waypoints?: WireWaypoint[]
): { d: string; labelPos: { x: number; y: number } } {
  if (waypoints && waypoints.length > 0) {
    const pts = [p1, ...waypoints, p2];
    return {
      d: buildRoundedOrthoPath(pts, 9),
      labelPos: getLongestSegmentMidpoint(pts),
    };
  }

  if (routeMode === "orthogonal") {
    const pts = computeSmartOrthogonalPoints(
      p1,
      p2,
      obstacles,
      tidyLane,
      bowDown,
      bowSlot
    );
    return {
      d: buildRoundedOrthoPath(pts),
      labelPos: getLongestSegmentMidpoint(pts),
    };
  }

  const vx = p2.x - p1.x;
  const vy = p2.y - p1.y;
  const len = Math.hypot(vx, vy);
  if (len < 1) {
    return {
      d: `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`,
      labelPos: { x: p1.x, y: p1.y },
    };
  }

  const tx = vx / len;
  const ty = vy / len;
  const n1 = { x: -ty, y: tx };
  const n2 = { x: ty, y: -tx };

  let nx: number;
  let ny: number;
  if (Math.abs(vx) < Math.abs(vy) * 0.35) {
    const wantRight = tidyLane !== 0 ? tidyLane > 0 : bowSlot === 0;
    const chosen = (wantRight ? n1.x >= n2.x : n1.x <= n2.x) ? n1 : n2;
    nx = chosen.x;
    ny = chosen.y;
  } else {
    const chosen = (bowDown ? n1.y >= n2.y : n1.y <= n2.y) ? n1 : n2;
    nx = chosen.x;
    ny = chosen.y;
  }

  const arch = Math.min(44, Math.max(11, len * 0.24)) + Math.abs(tidyLane) * 5;
  const cx1 = p1.x + vx * 0.28 + nx * arch;
  const cy1 = p1.y + vy * 0.28 + ny * arch;
  const cx2 = p1.x + vx * 0.72 + nx * arch;
  const cy2 = p1.y + vy * 0.72 + ny * arch;

  return {
    d: `M ${p1.x} ${p1.y} C ${cx1.toFixed(2)} ${cy1.toFixed(2)}, ${cx2.toFixed(2)} ${cy2.toFixed(2)}, ${p2.x} ${p2.y}`,
    labelPos: {
      x: 0.125 * p1.x + 0.375 * cx1 + 0.375 * cx2 + 0.125 * p2.x,
      y: 0.125 * p1.y + 0.375 * cy1 + 0.375 * cy2 + 0.125 * p2.y,
    },
  };
}

export function buildWireCurvePath(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  bowDown = false,
  routeMode: WireRouteMode = "curved",
  waypoints?: WireWaypoint[]
): string {
  return buildWireGeometry(
    p1,
    p2,
    routeMode,
    bowDown,
    0,
    [],
    0,
    waypoints
  ).d;
}

export function buildWirePreviewPath(
  points: { x: number; y: number }[],
  routeMode: WireRouteMode = "curved"
): string {
  if (points.length < 2) return "";
  if (points.length === 2) {
    return buildWireCurvePath(points[0], points[1], false, routeMode);
  }
  return buildRoundedOrthoPath(points, 9);
}

export function findNearestWaypointInsertIndex(
  p1: { x: number; y: number },
  p2: { x: number; y: number },
  waypoints: WireWaypoint[] | undefined,
  target: { x: number; y: number }
): number {
  const pts = [p1, ...(waypoints ?? []), p2];
  let bestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const abLenSq = abx * abx + aby * aby;
    const t =
      abLenSq < 1e-6
        ? 0
        : Math.max(0, Math.min(1, ((target.x - a.x) * abx + (target.y - a.y) * aby) / abLenSq));
    const projX = a.x + t * abx;
    const projY = a.y + t * aby;
    const dist = Math.hypot(target.x - projX, target.y - projY);
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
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
