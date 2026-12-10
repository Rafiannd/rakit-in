import { computeAvometerReading } from "@/engine/avometerEngine";
import { evaluate74LsLogic } from "@/engine/logicEvaluator";
import {
  getLedForwardVoltage,
  solveMnaDc,
  type LogicOutputDrive,
  type MnaSolveOutput,
} from "@/engine/mnaSolver";
import { buildNetlist } from "@/engine/netlistBuilder";
import { runSafetyChecker } from "@/engine/safetyChecker";
import type {
  AvometerMode,
  LedSimState,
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
          c.type === "battery-aa") &&
        c.props.enabled !== false
    );

  // If masterPowerOn is false, treat supplies as disabled during MNA solve
  const effectiveComponents = masterPowerOn
    ? components
    : components.map((c) =>
        c.type === "dc-supply" ||
        c.type === "battery-9v" ||
        c.type === "battery-aa"
          ? { ...c, props: { ...c.props, enabled: false } }
          : c
      );

  const avoComp = effectiveComponents.find((c) => c.type === "avo-probe");
  const avoRedNode = avoComp
    ? netlist.anchorToNode[`pin:${avoComp.id}:red`]
    : undefined;
  const avoBlackNode = avoComp
    ? netlist.anchorToNode[`pin:${avoComp.id}:black`]
    : undefined;

  const ammeterMode = avometerMode === "mADC";

  // Initial MNA pass before logic output drives settle
  let solve = solveMnaDc(effectiveComponents, netlist, {
    avoRedNode,
    avoBlackNode,
    ammeterMode,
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

  // Optional 1mA Ohmmeter solve when in OHM mode and supply is OFF
  let ohmSolve: MnaSolveOutput | null = null;
  if (
    avometerMode === "OHM" &&
    !activeSupplyOn &&
    avoRedNode !== undefined &&
    avoBlackNode !== undefined
  ) {
    ohmSolve = solveMnaDc(effectiveComponents, netlist, {
      ohmTestMode: true,
      avoRedNode,
      avoBlackNode,
    });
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

  const avometer = computeAvometerReading(
    avometerMode,
    effectiveComponents,
    wires,
    netlist,
    solve,
    ohmSolve,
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
    resistorStates
  );

  const solvedInMs = Math.max(0.01, getPerformanceNow() - t0);

  return {
    nodeVoltages,
    anchorToNode: anchorToNodeStr,
    stripToNode: stripToNodeStr,
    ledStates,
    buzzerStates,
    icStates: logic.icStates,
    transistorStates,
    supplyStates,
    resistorStates,
    wireFlows,
    activeSupplyOn,
    avometer,
    diagnostics,
    solvedInMs,
  };
}
