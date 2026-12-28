import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { computeAvometerReading } from "@/engine/avometerEngine";
import { evaluate74LsLogic } from "@/engine/logicEvaluator";
import {
  getLedForwardVoltage,
  solveMnaDc,
  type LogicOutputDrive,
  type MnaSolveOutput,
} from "@/engine/mnaSolver";
import { buildNetlist, anchorKey } from "@/engine/netlistBuilder";
import { runSafetyChecker } from "@/engine/safetyChecker";
import type {
  AvometerMode,
  LedSimState,
  OscilloscopeReading,
  PlacedComponent,
  SimulationResult,
  Wire,
  WireFlowState,
} from "@/types/circuit";

function getPerformanceNow(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

function serializeDrives(drives: LogicOutputDrive): string {
  return JSON.stringify(drives.drives);
}

export function simulateCircuit(
  components: PlacedComponent[],
  wires: Wire[],
  avometerMode: AvometerMode,
  masterPowerOn: boolean
): SimulationResult {
  const t0 = getPerformanceNow();
  const netlist = buildNetlist(components, wires);

  const activeSupplyOn =
    masterPowerOn &&
    components.some(
      (c) =>
        (c.type === "dc-supply" ||
          c.type === "battery-9v" ||
          c.type === "battery-aa" ||
          c.type === "arduino-uno" ||
          c.type === "esp32-devkit") &&
        c.props.enabled !== false
    );

  // If masterPowerOn is false, treat supplies as disabled during MNA solve
  const effectiveComponents = masterPowerOn
    ? components
    : components.map((c) =>
        c.type === "dc-supply" ||
        c.type === "battery-9v" ||
        c.type === "battery-aa" ||
        c.type === "arduino-uno" ||
        c.type === "esp32-devkit"
          ? { ...c, props: { ...c.props, enabled: false } }
          : c
      );

  const avoComps = effectiveComponents.filter((c) => c.type === "avo-probe");
  const getEffectiveAvoMode = (avo: PlacedComponent): AvometerMode =>
    avo.props.avometerMode ?? avometerMode;

  const ammeterShunts = avoComps.flatMap((avo) => {
    if (getEffectiveAvoMode(avo) !== "mADC") return [];
    const rNode = netlist.anchorToNode[`pin:${avo.id}:red`];
    const bNode = netlist.anchorToNode[`pin:${avo.id}:black`];
    if (rNode === undefined || bNode === undefined) return [];
    return [{ id: avo.id, redNode: rNode, blackNode: bNode }];
  });

  const primaryAvo = avoComps[0];
  const avoRedNode = primaryAvo
    ? netlist.anchorToNode[`pin:${primaryAvo.id}:red`]
    : undefined;
  const avoBlackNode = primaryAvo
    ? netlist.anchorToNode[`pin:${primaryAvo.id}:black`]
    : undefined;
  const ammeterMode = primaryAvo
    ? getEffectiveAvoMode(primaryAvo) === "mADC"
    : avometerMode === "mADC";

  // Initial MNA pass before logic output drives settle
  let solve = solveMnaDc(effectiveComponents, netlist, {
    avoRedNode,
    avoBlackNode,
    ammeterMode,
    ammeterShunts,
  });

  // Event-driven co-simulation loop for 74LS TTL logic ICs
  let logic = evaluate74LsLogic(
    effectiveComponents,
    netlist,
    solve.voltages,
    activeSupplyOn
  );
  let prevSignature = serializeDrives(logic.logicDrives);
  let oscillating = false;

  const hasIc = effectiveComponents.some((c) => c.type.startsWith("ic-74ls"));
  if (hasIc && activeSupplyOn) {
    for (let pass = 0; pass < 6; pass++) {
      solve = solveMnaDc(effectiveComponents, netlist, {
        avoRedNode,
        avoBlackNode,
        ammeterMode,
        ammeterShunts,
        logicDrives: logic.logicDrives,
        poweredIcIds: logic.poweredIcIds,
      });

      const nextLogic = evaluate74LsLogic(
        effectiveComponents,
        netlist,
        solve.voltages,
        activeSupplyOn
      );
      const nextSignature = serializeDrives(nextLogic.logicDrives);
      logic = nextLogic;

      if (nextSignature === prevSignature) {
        break;
      }
      if (pass === 5) {
        oscillating = true;
      }
      prevSignature = nextSignature;
    }
  }

  // Compute independent Avometer readings per AVO PROBE component
  const avometerStates: SimulationResult["avometerStates"] = {};
  for (const avo of avoComps) {
    const mode = getEffectiveAvoMode(avo);
    const rNode = netlist.anchorToNode[`pin:${avo.id}:red`];
    const bNode = netlist.anchorToNode[`pin:${avo.id}:black`];
    let perAvoOhmSolve: MnaSolveOutput | null = null;
    if (
      mode === "OHM" &&
      !activeSupplyOn &&
      rNode !== undefined &&
      bNode !== undefined
    ) {
      perAvoOhmSolve = solveMnaDc(effectiveComponents, netlist, {
        ohmTestMode: true,
        avoRedNode: rNode,
        avoBlackNode: bNode,
      });
    }
    avometerStates[avo.id] = computeAvometerReading(
      mode,
      effectiveComponents,
      wires,
      netlist,
      solve,
      perAvoOhmSolve,
      activeSupplyOn,
      avo,
      solve.avoAmmeterCurrents[avo.id]
    );
  }

  // Build LED states
  const ledStates: Record<string, LedSimState> = {};
  for (const comp of effectiveComponents) {
    if (comp.type !== "led") continue;
    const na = netlist.anchorToNode[`pin:${comp.id}:a`];
    const nk = netlist.anchorToNode[`pin:${comp.id}:k`];
    const va = na !== undefined ? solve.voltages[na] : 0;
    const vk = nk !== undefined ? solve.voltages[nk] : 0;
    const dv = va - vk;
    const iAmps = solve.diodeCurrents[comp.id] ?? 0;
    const currentMa = iAmps * 1000;
    const isBurned = currentMa > 25;
    const isReversed = dv < -0.5;
    const brightness = isBurned
      ? 0
      : Math.max(0, Math.min(1, currentMa / 15));

    ledStates[comp.id] = {
      currentMa,
      forwardVoltage: Math.max(0, dv),
      reverseVoltage: dv < 0 ? Math.abs(dv) : 0,
      brightness,
      isBurned,
      isReversed,
    };
    void getLedForwardVoltage;
  }

  // Build Buzzer states
  const buzzerStates: Record<
    string,
    { active: boolean; voltage: number; currentMa: number }
  > = {};
  for (const comp of effectiveComponents) {
    if (comp.type !== "buzzer") continue;
    const np = netlist.anchorToNode[`pin:${comp.id}:pos`];
    const nn = netlist.anchorToNode[`pin:${comp.id}:neg`];
    const dv =
      (np !== undefined ? solve.voltages[np] : 0) -
      (nn !== undefined ? solve.voltages[nn] : 0);
    const active = dv >= 2.5;
    buzzerStates[comp.id] = {
      active,
      voltage: dv,
      currentMa: dv >= 0.5 ? (dv / 250) * 1000 : 0,
    };
  }

  // Transistor states
  const transistorStates: Record<
    string,
    { conducting: boolean; ibMa: number; icMa: number }
  > = {};
  for (const [id, t] of Object.entries(solve.transistorCurrents)) {
    transistorStates[id] = {
      conducting: t.ic > 0.0001,
      ibMa: t.ib * 1000,
      icMa: t.ic * 1000,
    };
  }

  // Power supply states (live voltage & mA readout)
  const supplyStates: SimulationResult["supplyStates"] = {};
  for (const comp of effectiveComponents) {
    if (
      comp.type !== "dc-supply" &&
      comp.type !== "battery-9v" &&
      comp.type !== "battery-aa"
    ) {
      continue;
    }
    const enabled = activeSupplyOn && comp.props.enabled !== false;
    const np = netlist.anchorToNode[`pin:${comp.id}:pos`];
    const nn = netlist.anchorToNode[`pin:${comp.id}:neg`];
    const vp = enabled && np !== undefined ? solve.voltages[np] : 0;
    const vn = enabled && nn !== undefined ? solve.voltages[nn] : 0;
    const rawMa = enabled ? (solve.supplyCurrents[comp.id] ?? 0) * 1000 : 0;
    const currentMa = Math.abs(rawMa) < 0.01 ? 0 : rawMa;
    const vOut = enabled ? Math.max(0, vp - vn) : 0;

    supplyStates[comp.id] = {
      voltage: vOut,
      currentMa,
      powerMw: Math.abs(vOut * currentMa),
      isOverloaded: Math.abs(currentMa) > 1000,
    };
  }

  // Resistor states (branch current & quarter-watt thermal load check)
  const resistorStates: SimulationResult["resistorStates"] = {};
  for (const comp of effectiveComponents) {
    if (comp.type !== "resistor") continue;
    const ohms = Math.max(1, comp.props.resistance ?? 220);
    const n1 = netlist.anchorToNode[`pin:${comp.id}:p1`];
    const n2 = netlist.anchorToNode[`pin:${comp.id}:p2`];
    const dv =
      activeSupplyOn && n1 !== undefined && n2 !== undefined
        ? Math.abs(solve.voltages[n1] - solve.voltages[n2])
        : 0;
    const currentMa = (dv / ohms) * 1000;
    const powerWatts = (dv * dv) / ohms;
    resistorStates[comp.id] = {
      voltageDrop: dv,
      currentMa: currentMa < 0.01 ? 0 : currentMa,
      powerWatts,
      isOverheated: activeSupplyOn && powerWatts > 0.25,
    };
  }

  // Wire flows
  const wireFlows: Record<string, WireFlowState> = {};
  for (const [wireId, amps] of Object.entries(solve.wireCurrents)) {
    const absA = Math.abs(amps);
    wireFlows[wireId] = {
      currentAmps: absA,
      direction: absA < 5e-5 ? 0 : amps > 0 ? 1 : -1,
    };
  }

  const nodeVoltages: Record<string, number> = {};
  for (let i = 0; i < solve.voltages.length; i++) {
    nodeVoltages[String(i)] = solve.voltages[i];
  }

  const anchorToNodeStr: Record<string, string> = {};
  for (const [k, v] of Object.entries(netlist.anchorToNode)) {
    anchorToNodeStr[k] = String(v);
  }

  const stripToNodeStr: Record<string, string> = {};
  for (const [k, v] of Object.entries(netlist.stripToNode)) {
    stripToNodeStr[k] = String(v);
  }

  // Compute high-impedance oscilloscope probe readings (zero circuit loading)
  const oscilloscopeStates: Record<string, OscilloscopeReading> = {};
  for (const comp of effectiveComponents) {
    if (comp.type !== "oscilloscope") continue;

    const readScopeChannel = (
      pinId: "ch1" | "ch2"
    ): { voltage: number | null; label: string } => {
      const probeAnchor = `pin:${comp.id}:${pinId}`;
      const nodeIdx = netlist.anchorToNode[probeAnchor];

      let label = "Belum terhubung";
      let hasAttachment = false;
      for (const w of wires) {
        const kFrom = anchorKey(w.from);
        const kTo = anchorKey(w.to);
        if (kFrom === probeAnchor) {
          label = netlist.anchorToLabel[kTo] ?? kTo;
          hasAttachment = true;
          break;
        }
        if (kTo === probeAnchor) {
          label = netlist.anchorToLabel[kFrom] ?? kFrom;
          hasAttachment = true;
          break;
        }
      }

      if (!hasAttachment && nodeIdx !== undefined) {
        const peers = (netlist.nodeToAnchors[nodeIdx] ?? []).filter(
          (k) => k !== probeAnchor && !k.startsWith("bbnet:")
        );
        if (peers.length > 0) {
          label = netlist.anchorToLabel[peers[0]] ?? peers[0];
          hasAttachment = true;
        }
      }

      if (!hasAttachment || nodeIdx === undefined) {
        return { voltage: null, label };
      }

      const rawV = solve.voltages[nodeIdx];
      const voltage =
        typeof rawV === "number" && Number.isFinite(rawV)
          ? Math.abs(rawV) < 0.0005
            ? 0
            : rawV
          : null;
      return { voltage, label };
    };

    const ch1 = readScopeChannel("ch1");
    const ch2 = readScopeChannel("ch2");
    oscilloscopeStates[comp.id] = {
      ch1Voltage: ch1.voltage,
      ch2Voltage: ch2.voltage,
      ch1Label: ch1.label,
      ch2Label: ch2.label,
    };
  }

  // Build Servo SG90, RGB LED, DC Motor, 7-Segment, Capacitor, and MCU states
  const servoStates: NonNullable<SimulationResult["servoStates"]> = {};
  const rgbLedStates: NonNullable<SimulationResult["rgbLedStates"]> = {};
  const motorStates: NonNullable<SimulationResult["motorStates"]> = {};
  const sevenSegStates: NonNullable<SimulationResult["sevenSegStates"]> = {};
  const capacitorStates: NonNullable<SimulationResult["capacitorStates"]> = {};
  const mcuStates: NonNullable<SimulationResult["mcuStates"]> = {};

  for (const comp of effectiveComponents) {
    if (comp.type === "servo-sg90") {
      const nv = netlist.anchorToNode[`pin:${comp.id}:vcc`];
      const ng = netlist.anchorToNode[`pin:${comp.id}:gnd`];
      const ns = netlist.anchorToNode[`pin:${comp.id}:sig`];
      const vv = nv !== undefined ? solve.voltages[nv] : 0;
      const vg = ng !== undefined ? solve.voltages[ng] : 0;
      const vs = ns !== undefined ? solve.voltages[ns] : 0;
      const supplyV = Math.max(0, vv - vg);
      const sigConnected = wires.some(
        (w) =>
          (w.from.kind === "pin" && w.from.componentId === comp.id && w.from.pinId === "sig") ||
          (w.to.kind === "pin" && w.to.componentId === comp.id && w.to.pinId === "sig")
      ) || (ns !== undefined && (netlist.nodeToAnchors[ns]?.length ?? 0) > 1);
      const powered = nv !== undefined && ng !== undefined && supplyV >= 3.0;
      const sigDiff = sigConnected ? Math.max(0, vs - vg) : 0;
      const angle = powered
        ? sigConnected
          ? Math.max(0, Math.min(180, Math.round((sigDiff / 5.0) * 180)))
          : Math.max(0, Math.min(180, comp.props.servoAngleOverride ?? 90))
        : 0;
      servoStates[comp.id] = {
        powered,
        angle,
        signalVoltage: sigDiff,
        supplyVoltage: supplyV,
      };
    } else if (comp.type === "rgb-led") {
      const rMa = (solve.diodeCurrents[`${comp.id}:r`] ?? 0) * 1000;
      const gMa = (solve.diodeCurrents[`${comp.id}:g`] ?? 0) * 1000;
      const bMa = (solve.diodeCurrents[`${comp.id}:b`] ?? 0) * 1000;
      rgbLedStates[comp.id] = {
        rMa,
        gMa,
        bMa,
        isBurned: rMa > 25 || gMa > 25 || bMa > 25,
      };
    } else if (comp.type === "dc-motor") {
      const np = netlist.anchorToNode[`pin:${comp.id}:pos`];
      const nn = netlist.anchorToNode[`pin:${comp.id}:neg`];
      const vp = np !== undefined ? solve.voltages[np] : 0;
      const vn = nn !== undefined ? solve.voltages[nn] : 0;
      const dv = np !== undefined && nn !== undefined ? vp - vn : 0;
      const absV = Math.abs(dv);
      motorStates[comp.id] = {
        voltage: dv,
        currentMa: absV >= 0.4 ? (absV / 25) * 1000 : 0,
        speed: absV >= 0.5 ? Math.min(1, absV / 9) : 0,
        direction: absV < 0.5 ? 0 : dv > 0 ? 1 : -1,
      };
    } else if (comp.type === "seven-segment") {
      const segs: ("a" | "b" | "c" | "d" | "e" | "f" | "g")[] = [
        "a",
        "b",
        "c",
        "d",
        "e",
        "f",
        "g",
      ];
      const map = {} as Record<"a" | "b" | "c" | "d" | "e" | "f" | "g", number>;
      let anyBurned = false;
      for (const s of segs) {
        const ma = (solve.diodeCurrents[`${comp.id}:${s}`] ?? 0) * 1000;
        if (ma > 25) anyBurned = true;
        map[s] = ma > 25 ? 0 : Math.max(0, Math.min(1, ma / 12));
      }
      sevenSegStates[comp.id] = { segments: map, anyBurned };
    } else if (comp.type === "capacitor") {
      const np = netlist.anchorToNode[`pin:${comp.id}:pos`];
      const nn = netlist.anchorToNode[`pin:${comp.id}:neg`];
      const vp = np !== undefined ? solve.voltages[np] : 0;
      const vn = nn !== undefined ? solve.voltages[nn] : 0;
      const dv = np !== undefined && nn !== undefined ? vp - vn : 0;
      capacitorStates[comp.id] = {
        voltage: dv,
        isReversed: dv < -0.5,
      };
    } else if (comp.type === "arduino-uno" || comp.type === "esp32-devkit") {
      const enabled = masterPowerOn && comp.props.enabled !== false;
      const ng = netlist.anchorToNode[`pin:${comp.id}:gnd`];
      const vg = ng !== undefined ? solve.voltages[ng] : 0;
      const analogPins =
        comp.type === "arduino-uno"
          ? ["a0", "a1", "a2", "a3"]
          : ["gpio32", "gpio33", "gpio34"];
      const analogVoltages: Record<string, number> = {};
      for (const p of analogPins) {
        const na = netlist.anchorToNode[`pin:${comp.id}:${p}`];
        analogVoltages[p] =
          enabled && na !== undefined ? Math.max(0, solve.voltages[na] - vg) : 0;
      }
      const pinVoltages: Record<string, number> = {};
      const catalogDef = COMPONENT_CATALOG[comp.type];
      if (catalogDef) {
        for (const p of catalogDef.pins) {
          const np = netlist.anchorToNode[`pin:${comp.id}:${p.id}`];
          pinVoltages[p.id] =
            enabled && np !== undefined ? solve.voltages[np] - vg : 0;
        }
      }
      mcuStates[comp.id] = {
        powered: enabled,
        logicVoltage: comp.type === "arduino-uno" ? 5 : 3.3,
        analogVoltages,
        pinVoltages,
      };
    }
  }

  const avometer =
    avoComps.length > 0
      ? avometerStates[avoComps[0].id]
      : computeAvometerReading(
          avometerMode,
          effectiveComponents,
          wires,
          netlist,
          solve,
          null,
          activeSupplyOn
        );

  const diagnostics = runSafetyChecker(
    effectiveComponents,
    netlist,
    solve,
    logic,
    ledStates,
    avometer,
    activeSupplyOn,
    oscillating,
    resistorStates,
    avometerStates
  );

  const solvedInMs = Math.max(0.01, getPerformanceNow() - t0);

  return {
    nodeVoltages,
    anchorToNode: anchorToNodeStr,
    stripToNode: stripToNodeStr,
    ledStates,
    diodeCurrents: solve.diodeCurrents,
    buzzerStates,
    icStates: logic.icStates,
    transistorStates,
    supplyStates,
    resistorStates,
    wireFlows,
    activeSupplyOn,
    avometer,
    avometerStates,
    oscilloscopeStates,
    servoStates,
    rgbLedStates,
    motorStates,
    sevenSegStates,
    capacitorStates,
    mcuStates,
    diagnostics,
    solvedInMs,
  };
}
