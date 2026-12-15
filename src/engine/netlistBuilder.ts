import {
  getPinWorldCoords,
  isBreadboardType,
  snapWorldToBreadboardHole,
} from "@/lib/breadboardMath";
import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import type { PlacedComponent, Wire, WireAnchor } from "@/types/circuit";

export interface NetlistWireEdge {
  wire: Wire;
  fromNode: number;
  toNode: number;
}

export interface Netlist {
  nodeCount: number;
  groundNode: number;
  anchorToNode: Record<string, number>;
  stripToNode: Record<string, number>;
  anchorToLabel: Record<string, string>;
  nodeToAnchors: Record<number, string[]>;
  wireEdges: NetlistWireEdge[];
  breadboardHalves: {
    breadboardId: string;
    hasLeftPower: boolean;
    hasRightPower: boolean;
    hasRightComponents: boolean;
  }[];
}

export function anchorKey(anchor: WireAnchor): string {
  if (anchor.kind === "pin") {
    return `pin:${anchor.componentId}:${anchor.pinId}`;
  }
  return `hole:${anchor.breadboardId}:${anchor.holeId}`;
}

class UnionFind {
  private parent = new Map<string, string>();

  ensure(key: string): string {
    if (!this.parent.has(key)) {
      this.parent.set(key, key);
    }
    return key;
  }

  find(key: string): string {
    this.ensure(key);
    let root = key;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = key;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

export function buildNetlist(
  components: PlacedComponent[],
  wires: Wire[]
): Netlist {
  const uf = new UnionFind();
  const breadboards = components.filter((c) => isBreadboardType(c.type));
  const anchorToLabel: Record<string, string> = {};
  const seatedPins = new Map<string, { bbId: string; col: number }>();

  // 1. Register every component pin and snap to breadboard holes if seated
  for (const comp of components) {
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;

    for (const pin of def.pins) {
      const key = `pin:${comp.id}:${pin.id}`;
      uf.ensure(key);
      anchorToLabel[key] = `${comp.label || def.shortName} (${pin.label})`;

      if (breadboards.length > 0) {
        const worldPos = getPinWorldCoords(comp, def, pin);
        const snap = snapWorldToBreadboardHole(
          worldPos.x,
          worldPos.y,
          breadboards,
          10
        );
        if (snap) {
          const holeKey = `hole:${snap.breadboard.id}:${snap.hole.holeId}`;
          const stripKey = `bbnet:${snap.breadboard.id}:${snap.hole.netKey}`;
          uf.union(holeKey, stripKey);
          uf.union(key, stripKey);
          anchorToLabel[holeKey] = `Lubang ${snap.hole.holeId.toUpperCase()}`;
          seatedPins.set(key, {
            bbId: snap.breadboard.id,
            col: snap.hole.col,
          });
        }
      }
    }

    // Internal tactile push-button permanent bridge: 1A-1B and 2A-2B
    if (comp.type === "push-button") {
      uf.union(`pin:${comp.id}:1a`, `pin:${comp.id}:1b`);
      uf.union(`pin:${comp.id}:2a`, `pin:${comp.id}:2b`);
    }

    // Internal microcontroller GND rail bridge between top & bottom GND headers
    if (comp.type === "arduino-uno" || comp.type === "esp32-devkit") {
      uf.union(`pin:${comp.id}:gnd`, `pin:${comp.id}:gnd_top`);
    }
  }

  // 2. Register wire endpoints (and union breadboard hole endpoints with their internal strips)
  const registerWireAnchor = (anchor: WireAnchor): string => {
    const key = anchorKey(anchor);
    uf.ensure(key);

    if (anchor.kind === "hole") {
      const bb = breadboards.find((b) => b.id === anchor.breadboardId);
      anchorToLabel[key] = `Lubang ${anchor.holeId.toUpperCase()}`;
      if (bb) {
        const match = /^(tp|tm|bp|bm|[a-j])(\d+)$/.exec(anchor.holeId);
        if (match) {
          const row = match[1];
          const col = Number(match[2]);
          let netKey = "";
          if (row === "tp" || row === "tm" || row === "bp" || row === "bm") {
            if (bb.type === "breadboard-830" && bb.props.splitPowerRail) {
              netKey = `rail:${row}:${col <= 30 ? "L" : "R"}`;
            } else {
              netKey = `rail:${row}`;
            }
          } else {
            const half =
              row === "a" || row === "b" || row === "c" || row === "d" || row === "e"
                ? "top"
                : "bot";
            netKey = `strip:${half}:${col}`;
          }
          uf.union(key, `bbnet:${bb.id}:${netKey}`);
        }
      }
    }
    return key;
  };

  const rawWirePairs: { wire: Wire; fromKey: string; toKey: string }[] = [];
  for (const w of wires) {
    const fromKey = registerWireAnchor(w.from);
    const toKey = registerWireAnchor(w.to);
    rawWirePairs.push({ wire: w, fromKey, toKey });
  }

  // 3. Assign compact integer node IDs to all Union-Find roots
  const rootToNode = new Map<string, number>();
  const allAnchorKeys = Object.keys(anchorToLabel);
  for (const w of rawWirePairs) {
    allAnchorKeys.push(w.fromKey, w.toKey);
  }

  // Choose preferred ground root: negative pin of enabled dc-supply / battery, else MCU GND, else IC pin 7
  let preferredGroundKey: string | null = null;
  for (const comp of components) {
    if (
      (comp.type === "dc-supply" ||
        comp.type === "battery-9v" ||
        comp.type === "battery-aa") &&
      comp.props.enabled !== false
    ) {
      preferredGroundKey = `pin:${comp.id}:neg`;
      break;
    }
  }
  if (!preferredGroundKey) {
    for (const comp of components) {
      if (
        (comp.type === "arduino-uno" || comp.type === "esp32-devkit") &&
        comp.props.enabled !== false
      ) {
        preferredGroundKey = `pin:${comp.id}:gnd`;
        break;
      }
    }
  }
  if (!preferredGroundKey) {
    for (const comp of components) {
      if (comp.type.startsWith("ic-74ls")) {
        preferredGroundKey = `pin:${comp.id}:p7`;
        break;
      }
    }
  }

  const getNodeId = (key: string): number => {
    const root = uf.find(key);
    let id = rootToNode.get(root);
    if (id === undefined) {
      id = rootToNode.size;
      rootToNode.set(root, id);
    }
    return id;
  };

  if (preferredGroundKey) {
    getNodeId(preferredGroundKey);
  }

  const anchorToNode: Record<string, number> = {};
  const nodeToAnchors: Record<number, string[]> = {};

  for (const key of allAnchorKeys) {
    const nodeId = getNodeId(key);
    anchorToNode[key] = nodeId;
    if (!nodeToAnchors[nodeId]) {
      nodeToAnchors[nodeId] = [];
    }
    if (!nodeToAnchors[nodeId].includes(key)) {
      nodeToAnchors[nodeId].push(key);
    }
  }

  const wireEdges: NetlistWireEdge[] = rawWirePairs.map((pair) => ({
    wire: pair.wire,
    fromNode: getNodeId(pair.fromKey),
    toNode: getNodeId(pair.toKey),
  }));

  // Track split-rail metadata for 830-pin breadboards
  const breadboardHalves = breadboards
    .filter((bb) => bb.type === "breadboard-830" && bb.props.splitPowerRail)
    .map((bb) => {
      let hasLeftPower = false;
      let hasRightPower = false;
      let hasRightComponents = false;

      for (const [, seat] of seatedPins.entries()) {
        if (seat.bbId === bb.id && seat.col > 30) {
          hasRightComponents = true;
        }
      }

      for (const w of wires) {
        const checkAnchor = (a: WireAnchor) => {
          if (a.kind === "hole" && a.breadboardId === bb.id) {
            const match = /^(tp|tm|bp|bm|[a-j])(\d+)$/.exec(a.holeId);
            if (match) {
              const row = match[1];
              const col = Number(match[2]);
              if (row === "tp" || row === "tm" || row === "bp" || row === "bm") {
                if (col <= 30) hasLeftPower = true;
                else hasRightPower = true;
              } else if (col > 30) {
                hasRightComponents = true;
              }
            }
          }
        };
        checkAnchor(w.from);
        checkAnchor(w.to);
      }

      return {
        breadboardId: bb.id,
        hasLeftPower,
        hasRightPower,
        hasRightComponents,
      };
    });

  const stripToNode: Record<string, number> = {};
  const bbById = new Map(breadboards.map((bb) => [bb.id, bb]));
  for (const [key, nodeId] of Object.entries(anchorToNode)) {
    if (!key.startsWith("hole:")) continue;
    const secondColon = key.indexOf(":", 5);
    if (secondColon === -1) continue;
    const bbId = key.slice(5, secondColon);
    const holeId = key.slice(secondColon + 1);
    const bb = bbById.get(bbId);
    const match = /^(tp|tm|bp|bm|[a-j])(\d+)$/.exec(holeId);
    if (!bb || !match) continue;
    const row = match[1];
    const col = Number(match[2]);
    let netKey: string;
    if (row === "tp" || row === "tm" || row === "bp" || row === "bm") {
      if (bb.type === "breadboard-830" && bb.props.splitPowerRail) {
        netKey = `rail:${row}:${col <= 30 ? "L" : "R"}`;
      } else {
        netKey = `rail:${row}`;
      }
    } else {
      const half =
        row === "a" || row === "b" || row === "c" || row === "d" || row === "e"
          ? "top"
          : "bot";
      netKey = `strip:${half}:${col}`;
    }
    stripToNode[`${bbId}:${netKey}`] = nodeId;
  }

  return {
    nodeCount: rootToNode.size,
    groundNode: 0,
    anchorToNode,
    stripToNode,
    anchorToLabel,
    nodeToAnchors,
    wireEdges,
    breadboardHalves,
  };
}
