import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import type {
  CanvasNote,
  CircuitProject,
  McuCodeMap,
  NoteColor,
  PlacedComponent,
  Wire,
} from "@/types/circuit";

export const SHARE_HASH_PREFIX = "#circuit=v1.";

const VALID_NOTE_COLORS = new Set<NoteColor>(["yellow", "blue", "green", "red"]);
const MAX_SHARED_CODE_LENGTH = 24000;

export function sanitizeMcuCodes(raw: unknown): McuCodeMap | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const cleaned: McuCodeMap = {};
  for (const board of ["arduino-uno", "esp32-devkit"] as const) {
    const code = obj[board];
    if (typeof code === "string" && code.trim().length > 0) {
      cleaned[board] = code.slice(0, MAX_SHARED_CODE_LENGTH);
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

interface SharePayloadV1 {
  v: 1;
  n: string;
  c: PlacedComponent[];
  w: Wire[];
  nt?: CanvasNote[];
  mc?: McuCodeMap;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(b64url.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isValidComponent(item: unknown): item is PlacedComponent {
  if (!item || typeof item !== "object") return false;
  const c = item as Partial<PlacedComponent>;
  return (
    typeof c.id === "string" &&
    c.id.length > 0 &&
    typeof c.type === "string" &&
    c.type in COMPONENT_CATALOG &&
    typeof c.x === "number" &&
    Number.isFinite(c.x) &&
    typeof c.y === "number" &&
    Number.isFinite(c.y) &&
    (c.rotation === 0 || c.rotation === 90 || c.rotation === 180 || c.rotation === 270) &&
    typeof c.props === "object" &&
    c.props !== null &&
    !Array.isArray(c.props)
  );
}

function isValidAnchor(a: unknown): boolean {
  if (!a || typeof a !== "object") return false;
  const anchor = a as { kind?: string; componentId?: string; pinId?: string; breadboardId?: string; holeId?: string };
  if (anchor.kind === "pin") {
    return (
      typeof anchor.componentId === "string" &&
      anchor.componentId.length > 0 &&
      typeof anchor.pinId === "string" &&
      anchor.pinId.length > 0
    );
  }
  if (anchor.kind === "hole") {
    return (
      typeof anchor.breadboardId === "string" &&
      anchor.breadboardId.length > 0 &&
      typeof anchor.holeId === "string" &&
      anchor.holeId.length > 0
    );
  }
  return false;
}

function isValidWaypoints(wp: unknown): boolean {
  if (wp === undefined) return true;
  if (!Array.isArray(wp) || wp.length > 32) return false;
  return wp.every(
    (pt) =>
      Boolean(pt) &&
      typeof pt === "object" &&
      typeof (pt as { x?: unknown }).x === "number" &&
      Number.isFinite((pt as { x: number }).x) &&
      typeof (pt as { y?: unknown }).y === "number" &&
      Number.isFinite((pt as { y: number }).y)
  );
}

export function isValidWire(item: unknown): item is Wire {
  if (!item || typeof item !== "object") return false;
  const w = item as Partial<Wire>;
  return (
    typeof w.id === "string" &&
    w.id.length > 0 &&
    typeof w.color === "string" &&
    isValidAnchor(w.from) &&
    isValidAnchor(w.to) &&
    isValidWaypoints(w.waypoints)
  );
}

function anchorReferencesValidComponent(
  anchor: Wire["from"],
  validComponentIds: Set<string>
): boolean {
  if (anchor.kind === "pin") {
    return validComponentIds.has(anchor.componentId);
  }
  return validComponentIds.has(anchor.breadboardId);
}

/**
 * Filters raw imported components and wires safely:
 * keeps valid unique components first, then discards malformed or orphaned wires.
 */
export function sanitizeCircuitElements(
  rawComponents: unknown[],
  rawWires: unknown[]
): {
  components: PlacedComponent[];
  wires: Wire[];
  skippedComponents: number;
  skippedWires: number;
} {
  const components: PlacedComponent[] = [];
  const validIds = new Set<string>();
  let skippedComponents = 0;

  for (const item of rawComponents) {
    if (!isValidComponent(item) || validIds.has(item.id)) {
      skippedComponents += 1;
      continue;
    }
    validIds.add(item.id);
    components.push(item);
  }

  const wires: Wire[] = [];
  let skippedWires = 0;

  for (const item of rawWires) {
    if (
      !isValidWire(item) ||
      !anchorReferencesValidComponent(item.from, validIds) ||
      !anchorReferencesValidComponent(item.to, validIds)
    ) {
      skippedWires += 1;
      continue;
    }
    wires.push(item);
  }

  return { components, wires, skippedComponents, skippedWires };
}

export function isValidNote(item: unknown): item is CanvasNote {
  if (!item || typeof item !== "object") return false;
  const n = item as Partial<CanvasNote>;
  return (
    typeof n.id === "string" &&
    n.id.length > 0 &&
    typeof n.x === "number" &&
    Number.isFinite(n.x) &&
    typeof n.y === "number" &&
    Number.isFinite(n.y) &&
    (n.title === undefined || typeof n.title === "string") &&
    typeof n.text === "string" &&
    typeof n.color === "string" &&
    VALID_NOTE_COLORS.has(n.color as NoteColor)
  );
}

/**
 * Serializes a CircuitProject into a compact URL hash (#circuit=v1.<base64url>).
 */
export function encodeCircuitToHash(project: CircuitProject): string {
  const payload: SharePayloadV1 = {
    v: 1,
    n: project.name.trim() || "Rangkaian Berbagi",
    c: project.components.map((comp) => ({
      ...comp,
      props: { ...comp.props },
    })),
    w: project.wires.map((wire) => ({
      ...wire,
      from: { ...wire.from },
      to: { ...wire.to },
      ...(wire.waypoints && wire.waypoints.length > 0
        ? { waypoints: wire.waypoints.slice(0, 24).map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) })) }
        : {}),
    })),
  };
  if (project.notes && project.notes.length > 0) {
    payload.nt = project.notes.map((note) => ({
      ...note,
      ...(note.title !== undefined ? { title: note.title.slice(0, 48) } : {}),
      text: note.text.slice(0, 240),
    }));
  }
  const mcuCodes = sanitizeMcuCodes(project.mcuCodes);
  if (mcuCodes) {
    payload.mc = mcuCodes;
  }
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return `${SHARE_HASH_PREFIX}${bytesToBase64Url(bytes)}`;
}

/**
 * Decodes a #circuit=v1.<base64url> hash back into a validated CircuitProject,
 * returning null if malformed or invalid.
 */
export function decodeCircuitFromHash(hash: string): CircuitProject | null {
  try {
    const trimmed = hash.trim();
    if (!trimmed.startsWith(SHARE_HASH_PREFIX)) return null;
    const encoded = trimmed.slice(SHARE_HASH_PREFIX.length);
    if (!encoded) return null;

    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<SharePayloadV1> | null;
    if (!parsed || typeof parsed !== "object" || parsed.v !== 1) return null;
    if (!Array.isArray(parsed.c) || !Array.isArray(parsed.w)) return null;
    if (!parsed.c.every(isValidComponent) || !parsed.w.every(isValidWire)) {
      return null;
    }

    const notes: CanvasNote[] | undefined = Array.isArray(parsed.nt)
      ? parsed.nt.filter(isValidNote).map((note) => ({
          ...note,
          ...(note.title !== undefined ? { title: note.title.slice(0, 48) } : {}),
          text: note.text.slice(0, 240),
        }))
      : undefined;

    const name =
      typeof parsed.n === "string" && parsed.n.trim()
        ? parsed.n.trim().slice(0, 80)
        : "Rangkaian Berbagi";
    const mcuCodes = sanitizeMcuCodes(parsed.mc);

    return {
      id: `shared-${Date.now().toString(36)}`,
      name,
      description: "Dimuat dari tautan berbagi Rakit.in",
      components: parsed.c,
      wires: parsed.w,
      ...(notes && notes.length > 0 ? { notes } : {}),
      ...(mcuCodes ? { mcuCodes } : {}),
      updatedAt: Date.now(),
      version: 1,
    };
  } catch {
    return null;
  }
}

/**
 * Builds a full shareable URL string with #circuit=v1.<...> hash.
 */
export function buildShareableCircuitUrl(
  project: CircuitProject,
  baseHref?: string
): string {
  const rawBase =
    baseHref ?? (typeof window !== "undefined" ? window.location.href : "http://localhost:3000/");
  const cleanBase = rawBase.split("#")[0];
  return `${cleanBase}${encodeCircuitToHash(project)}`;
}
