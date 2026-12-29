import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  formatHoleId,
  getBreadboardCols,
  getHoleNetKey,
  getPinWorldCoords,
  getPowerCols,
  isBreadboardType,
  isPowerRailRow,
  parseHoleId,
  snapWorldToBreadboardHole,
  TERMINAL_ROWS_BOT,
  TERMINAL_ROWS_TOP,
  type BreadboardRowKey,
} from "@/lib/breadboardMath";
import type {
  ComponentType,
  PlacedComponent,
  Wire,
  WireAnchor,
} from "@/types/circuit";

export interface HoleOccupantInfo {
  breadboardId: string;
  holeId: string;
  occupantKind: "component" | "wire";
  label: string;
}

export function isInstrumentProbeType(type: ComponentType): boolean {
  return type === "avo-probe" || type === "oscilloscope";
}

export function isInstrumentProbeAnchor(
  anchor: WireAnchor,
  components: PlacedComponent[]
): boolean {
  if (anchor.kind !== "pin") return false;
  const comp = components.find((c) => c.id === anchor.componentId);
  return Boolean(comp && isInstrumentProbeType(comp.type));
}

export function isInstrumentProbeWire(
  wire: Pick<Wire, "from" | "to">,
  components: PlacedComponent[]
): boolean {
  return (
    isInstrumentProbeAnchor(wire.from, components) ||
    isInstrumentProbeAnchor(wire.to, components)
  );
}

export function holeOccupancyKey(breadboardId: string, holeId: string): string {
  return `${breadboardId}:${holeId.toLowerCase()}`;
}

const OFF_BOARD_HEADER_TYPES = new Set<ComponentType>([
  "dc-supply",
  "battery-9v",
  "battery-aa",
  "avo-probe",
  "oscilloscope",
  "arduino-uno",
  "esp32-devkit",
  "servo-sg90",
  "dc-motor",
]);

/**
 * Resolves a WireAnchor to its physical breadboard hole if it is either a direct hole anchor
 * or a through-hole component pin currently seated inside a breadboard hole.
 * Off-board female headers / supplies / probes return null.
 */
export function resolveSeatedBreadboardHole(
  anchor: WireAnchor,
  components: PlacedComponent[]
): { breadboardId: string; holeId: string } | null {
  if (anchor.kind === "hole") {
    return { breadboardId: anchor.breadboardId, holeId: anchor.holeId };
  }
  const comp = components.find((c) => c.id === anchor.componentId);
  if (!comp || isBreadboardType(comp.type) || OFF_BOARD_HEADER_TYPES.has(comp.type)) {
    return null;
  }
  const def = COMPONENT_CATALOG[comp.type];
  const pin = def?.pins.find((p) => p.id === anchor.pinId);
  if (!def || !pin) return null;
  const breadboards = components.filter((c) => isBreadboardType(c.type));
  if (breadboards.length === 0) return null;
  const world = getPinWorldCoords(comp, def, pin);
  const snap = snapWorldToBreadboardHole(world.x, world.y, breadboards, 4);
  if (!snap) return null;
  return { breadboardId: snap.breadboard.id, holeId: snap.hole.holeId };
}

/**
 * Computes which breadboard holes are physically occupied by seated component legs
 * or jumper wire pins (excluding non-seated off-board power supplies & instrument probes).
 */
export function getOccupiedBreadboardHoles(
  components: PlacedComponent[],
  wires: Wire[],
  options?: {
    ignoreWireId?: string;
    ignoreComponentId?: string;
  }
): Map<string, HoleOccupantInfo> {
  const occupied = new Map<string, HoleOccupantInfo>();
  const breadboards = components.filter((c) => isBreadboardType(c.type));
  if (breadboards.length === 0) return occupied;

  const NON_SEATED_TYPES = new Set<ComponentType>([
    "dc-supply",
    "battery-9v",
    "battery-aa",
    "avo-probe",
    "oscilloscope",
    "servo-sg90",
    "dc-motor",
  ]);

  // 1. Seated component pins
  for (const comp of components) {
    if (
      isBreadboardType(comp.type) ||
      NON_SEATED_TYPES.has(comp.type) ||
      comp.id === options?.ignoreComponentId
    ) {
      continue;
    }
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;

    // For large MCU modules, only count pins as seated if ALL pins align cleanly with breadboard holes
    const pinSnaps = def.pins.map((pin) => {
      const world = getPinWorldCoords(comp, def, pin);
      return snapWorldToBreadboardHole(world.x, world.y, breadboards, 4);
    });
    if (
      (comp.type === "arduino-uno" || comp.type === "esp32-devkit") &&
      pinSnaps.some((s) => s === null)
    ) {
      continue;
    }

    pinSnaps.forEach((snap, idx) => {
      if (!snap) return;
      const key = holeOccupancyKey(snap.breadboard.id, snap.hole.holeId);
      const pinLabel = def.pins[idx]?.label ?? def.pins[idx]?.id ?? "";
      occupied.set(key, {
        breadboardId: snap.breadboard.id,
        holeId: snap.hole.holeId,
        occupantKind: "component",
        label: `${comp.label || def.shortName}${pinLabel ? ` (${pinLabel})` : ""}`,
      });
    });
  }

  // 2. Jumper wire endpoints (excluding Avometer / Oscilloscope probe leads)
  for (const wire of wires) {
    if (wire.id === options?.ignoreWireId) continue;
    if (isInstrumentProbeWire(wire, components)) continue;

    for (const end of [wire.from, wire.to]) {
      if (end.kind !== "hole") continue;
      const key = holeOccupancyKey(end.breadboardId, end.holeId);
      if (!occupied.has(key)) {
        occupied.set(key, {
          breadboardId: end.breadboardId,
          holeId: end.holeId,
          occupantKind: "wire",
          label: "ujung kabel jumper",
        });
      }
    }
  }

  return occupied;
}

/**
 * Finds empty holes on the exact same internal breadboard strip or power rail,
 * sorted by closeness to the clicked occupied hole so they can be highlighted green.
 */
export function findEmptyPeerHolesInSameStrip(
  breadboard: PlacedComponent,
  holeId: string,
  occupiedKeys: ReadonlySet<string> | ReadonlyMap<string, unknown>
): string[] {
  const parsed = parseHoleId(holeId.toLowerCase());
  if (!parsed) return [];

  const splitRail = Boolean(breadboard.props.splitPowerRail);
  const targetNet = getHoleNetKey(
    breadboard.type,
    parsed.row,
    parsed.col,
    splitRail
  );

  const candidates: Array<{ holeId: string; dist: number }> = [];

  if (isPowerRailRow(parsed.row)) {
    const powerCols = getPowerCols(breadboard.type);
    for (const col of powerCols) {
      if (col === parsed.col) continue;
      const net = getHoleNetKey(breadboard.type, parsed.row, col, splitRail);
      if (net !== targetNet) continue;
      const cid = formatHoleId(parsed.row, col);
      if (!occupiedKeys.has(holeOccupancyKey(breadboard.id, cid))) {
        candidates.push({ holeId: cid, dist: Math.abs(col - parsed.col) });
      }
    }
  } else {
    const maxCols = getBreadboardCols(breadboard.type);
    if (parsed.col < 1 || parsed.col > maxCols) return [];
    const rows: BreadboardRowKey[] = TERMINAL_ROWS_TOP.includes(parsed.row)
      ? TERMINAL_ROWS_TOP
      : TERMINAL_ROWS_BOT;
    const rowIdx = rows.indexOf(parsed.row);
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r === parsed.row) continue;
      const cid = formatHoleId(r, parsed.col);
      if (!occupiedKeys.has(holeOccupancyKey(breadboard.id, cid))) {
        candidates.push({ holeId: cid, dist: Math.abs(i - rowIdx) });
      }
    }
  }

  candidates.sort((a, b) => a.dist - b.dist);
  return candidates.slice(0, 5).map((c) => c.holeId);
}

/**
 * Checks whether two jumper wire endpoints connect two holes that already share
 * the exact same internal breadboard strip or power rail.
 */
export function checkSameBreadboardStripWire(
  from: WireAnchor,
  to: WireAnchor,
  components: PlacedComponent[]
): { redundant: boolean; message?: string } {
  if (
    from.kind !== "hole" ||
    to.kind !== "hole" ||
    from.breadboardId !== to.breadboardId
  ) {
    return { redundant: false };
  }
  const fId = from.holeId.toLowerCase();
  const tId = to.holeId.toLowerCase();
  if (fId === tId) return { redundant: false };

  const bb = components.find((c) => c.id === from.breadboardId);
  if (!bb || !isBreadboardType(bb.type)) return { redundant: false };

  const pFrom = parseHoleId(fId);
  const pTo = parseHoleId(tId);
  if (!pFrom || !pTo) return { redundant: false };

  const splitRail = Boolean(bb.props.splitPowerRail);
  const netFrom = getHoleNetKey(bb.type, pFrom.row, pFrom.col, splitRail);
  const netTo = getHoleNetKey(bb.type, pTo.row, pTo.col, splitRail);
  if (netFrom !== netTo) return { redundant: false };

  const stripDesc = isPowerRailRow(pFrom.row)
    ? "rel daya yang sama"
    : `kolom ${pFrom.col} (${TERMINAL_ROWS_TOP.includes(pFrom.row) ? "A–E" : "F–J"}) yang sama`;

  return {
    redundant: true,
    message: `Info Breadboard: Lubang ${fId.toUpperCase()} dan ${tId.toUpperCase()} sudah tersambung otomatis di ${stripDesc}, sehingga sebenarnya tidak perlu kabel jumper.`,
  };
}
