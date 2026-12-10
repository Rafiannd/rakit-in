import type { LogicOutputDrive } from "@/engine/mnaSolver";
import type { Netlist } from "@/engine/netlistBuilder";
import type { IcSimState, PlacedComponent } from "@/types/circuit";

export interface LogicEvaluationResult {
  icStates: Record<string, IcSimState>;
  poweredIcIds: Set<string>;
  logicDrives: LogicOutputDrive;
  weakPulldownWarnings: { componentId: string; pinId: string; voltage: number }[];
}

function isIcType(type: string): boolean {
  return (
    type === "ic-74ls08" ||
    type === "ic-74ls32" ||
    type === "ic-74ls04" ||
    type === "ic-74ls86"
  );
}

function isPinConnected(
  compId: string,
  pinId: string,
  netlist: Netlist
): boolean {
  const key = `pin:${compId}:${pinId}`;
  const node = netlist.anchorToNode[key];
  if (node === undefined) return false;
  const peers = netlist.nodeToAnchors[node] ?? [];
  // Connected if at least one wire or another anchor shares this node
  if (peers.length > 1) return true;
  return netlist.wireEdges.some(
    (e) => e.fromNode === node || e.toNode === node
  );
}

export function evaluate74LsLogic(
  components: PlacedComponent[],
  netlist: Netlist,
  voltages: Float64Array,
  activeSupplyOn: boolean
): LogicEvaluationResult {
  const icStates: Record<string, IcSimState> = {};
  const poweredIcIds = new Set<string>();
  const drives: Record<string, Record<string, 0 | 1 | null>> = {};
  const weakPulldownWarnings: {
    componentId: string;
    pinId: string;
    voltage: number;
  }[] = [];

  for (const comp of components) {
    if (!isIcType(comp.type)) continue;

    const vccNode = netlist.anchorToNode[`pin:${comp.id}:p14`];
    const gndNode = netlist.anchorToNode[`pin:${comp.id}:p7`];

    const vccConnected = isPinConnected(comp.id, "p14", netlist);
    const gndConnected = isPinConnected(comp.id, "p7", netlist);

    const vccV = vccNode !== undefined ? voltages[vccNode] : 0;
    const gndV = gndNode !== undefined ? voltages[gndNode] : 0;
    const supplyDiff = vccV - gndV;

    const warnings: string[] = [];
    const powered =
      activeSupplyOn &&
      vccConnected &&
      gndConnected &&
      supplyDiff >= 4.0 &&
      supplyDiff <= 5.75;

    if (!vccConnected || !gndConnected) {
      warnings.push(
        "Pin daya IC belum tersambung (Pin 14 VCC ke +5V dan Pin 7 GND ke 0V)."
      );
    } else if (activeSupplyOn && (supplyDiff < 4.0 || supplyDiff > 5.75)) {
      warnings.push(
        `Tegangan VCC IC terbaca ${supplyDiff.toFixed(2)}V (TTL 74LS membutuhkan ~4.5V–5.5V).`
      );
    }

    const pinStates: Record<string, 0 | 1 | null> = {};
    const pinVoltages: Record<string, number> = {};
    const compDrives: Record<string, 0 | 1 | null> = {};

    const readInput = (pinId: string): 0 | 1 => {
      const node = netlist.anchorToNode[`pin:${comp.id}:${pinId}`];
      const vRel = node !== undefined ? voltages[node] - gndV : 3.6;
      pinVoltages[pinId] = vRel;

      // 74LS TTL threshold: <= 0.85V LOW, >= 2.0V HIGH; in between floats HIGH (e.g. 10kOhm pull-down trap!)
      if (vRel <= 0.85) {
        pinStates[pinId] = 0;
        return 0;
      }
      if (vRel > 0.85 && vRel < 2.2) {
        // Check if pulled toward GND through a high-value resistor
        weakPulldownWarnings.push({
          componentId: comp.id,
          pinId,
          voltage: vRel,
        });
      }
      pinStates[pinId] = 1;
      return 1;
    };

    if (powered) {
      poweredIcIds.add(comp.id);
      pinStates.p14 = 1;
      pinStates.p7 = 0;
      pinVoltages.p14 = supplyDiff;
      pinVoltages.p7 = 0;

      if (comp.type === "ic-74ls04") {
        const pairs: [string, string][] = [
          ["p1", "p2"],
          ["p3", "p4"],
          ["p5", "p6"],
          ["p9", "p8"],
          ["p11", "p10"],
          ["p13", "p12"],
        ];
        for (const [inPin, outPin] of pairs) {
          const a = readInput(inPin);
          const y: 0 | 1 = a === 1 ? 0 : 1;
          compDrives[outPin] = y;
          pinStates[outPin] = y;
          const outNode = netlist.anchorToNode[`pin:${comp.id}:${outPin}`];
          pinVoltages[outPin] =
            outNode !== undefined ? voltages[outNode] - gndV : y ? 3.6 : 0.2;
        }
      } else {
        const gates: [string, string, string][] = [
          ["p1", "p2", "p3"],
          ["p4", "p5", "p6"],
          ["p9", "p10", "p8"],
          ["p12", "p13", "p11"],
        ];
        for (const [inA, inB, outY] of gates) {
          const a = readInput(inA);
          const b = readInput(inB);
          let y: 0 | 1 = 0;
          if (comp.type === "ic-74ls08") {
            y = a === 1 && b === 1 ? 1 : 0;
          } else if (comp.type === "ic-74ls32") {
            y = a === 1 || b === 1 ? 1 : 0;
          } else if (comp.type === "ic-74ls86") {
            y = a !== b ? 1 : 0;
          }
          compDrives[outY] = y;
          pinStates[outY] = y;
          const outNode = netlist.anchorToNode[`pin:${comp.id}:${outY}`];
          pinVoltages[outY] =
            outNode !== undefined ? voltages[outNode] - gndV : y ? 3.6 : 0.2;
        }
      }
    }

    drives[comp.id] = compDrives;
    icStates[comp.id] = {
      powered,
      vccVoltage: vccConnected ? vccV : null,
      gndVoltage: gndConnected ? gndV : null,
      pinStates,
      pinVoltages,
      warnings,
    };
  }

  return {
    icStates,
    poweredIcIds,
    logicDrives: { drives },
    weakPulldownWarnings,
  };
}
