import type { Netlist } from "@/engine/netlistBuilder";
import type { LedColor, PlacedComponent } from "@/types/circuit";

export interface LogicOutputDrive {
  /** ComponentId -> pinId -> logic level (0 | 1) or null (Hi-Z / unpowered) */
  drives: Record<string, Record<string, 0 | 1 | null>>;
}

export interface MnaSolveOptions {
  /** If true, independent power supplies are treated as open circuit and 1mA test current is injected */
  ohmTestMode?: boolean;
  /** Node IDs for AVO PROBE terminals */
  avoRedNode?: number;
  avoBlackNode?: number;
  /** If true, insert 0.05 Ohm shunt between AVO Red & Black */
  ammeterMode?: boolean;
  /** Driven digital logic outputs from logicEvaluator */
  logicDrives?: LogicOutputDrive;
  /** Powered TTL IC IDs (for input pull-up stage modeling) */
  poweredIcIds?: Set<string>;
}

export interface MnaSolveOutput {
  voltages: Float64Array;
  diodeCurrents: Record<string, number>; // Amps
  transistorCurrents: Record<string, { ib: number; ic: number }>; // Amps
  supplyCurrents: Record<string, number>; // Amps
  wireCurrents: Record<string, number>; // Amps (+ means from -> to)
  avoAmmeterCurrentAmps: number;
  ohmMeasuredOhms: number | null;
}

const G_MIN = 1e-11;
const WIRE_RESISTANCE = 0.005; // 5 mOhm per jumper wire for flow magnitude & direction
const SUPPLY_R_INT = 0.05; // 50 mOhm internal resistance prevents singular matrices on shorts
const AMMETER_R_SHUNT = 0.05; // 50 mOhm shunt
const SWITCH_R_ON = 0.01;
const BUZZER_R_FWD = 250;

export function getLedForwardVoltage(color: LedColor | undefined): number {
  switch (color) {
    case "hijau":
      return 3.0;
    case "kuning":
    case "merah":
    default:
      return 2.0;
  }
}

/**
 * Solves Ax = b in-place using Gaussian elimination with partial pivoting on Float64Array.
 */
function solveLinearSystem(
  A: Float64Array,
  b: Float64Array,
  size: number
): Float64Array {
  const x = new Float64Array(size);
  if (size === 0) return x;

  for (let col = 0; col < size; col++) {
    let maxRow = col;
    let maxVal = Math.abs(A[col * size + col]);
    for (let row = col + 1; row < size; row++) {
      const val = Math.abs(A[row * size + col]);
      if (val > maxVal) {
        maxVal = val;
        maxRow = row;
      }
    }

    if (maxRow !== col) {
      for (let k = col; k < size; k++) {
        const tmp = A[col * size + k];
        A[col * size + k] = A[maxRow * size + k];
        A[maxRow * size + k] = tmp;
      }
      const tmpB = b[col];
      b[col] = b[maxRow];
      b[maxRow] = tmpB;
    }

    const pivot = A[col * size + col];
    if (Math.abs(pivot) < 1e-18) continue;

    for (let row = col + 1; row < size; row++) {
      const factor = A[row * size + col] / pivot;
      if (factor === 0) continue;
      for (let k = col; k < size; k++) {
        A[row * size + k] -= factor * A[col * size + k];
      }
      b[row] -= factor * b[col];
    }
  }

  for (let i = size - 1; i >= 0; i--) {
    let sum = b[i];
    for (let k = i + 1; k < size; k++) {
      sum -= A[i * size + k] * x[k];
    }
    const diag = A[i * size + i];
    x[i] = Math.abs(diag) > 1e-18 ? sum / diag : 0;
  }

  return x;
}

function getIcInputPins(type: string): string[] {
  if (type === "ic-74ls04") {
    return ["p1", "p3", "p5", "p9", "p11", "p13"];
  }
  return ["p1", "p2", "p4", "p5", "p9", "p10", "p12", "p13"];
}

export function solveMnaDc(
  components: PlacedComponent[],
  netlist: Netlist,
  options: MnaSolveOptions = {}
): MnaSolveOutput {
  const totalNodes = netlist.nodeCount;
  if (totalNodes <= 1 && !options.ohmTestMode) {
    return {
      voltages: new Float64Array(Math.max(1, totalNodes)),
      diodeCurrents: {},
      transistorCurrents: {},
      supplyCurrents: {},
      wireCurrents: {},
      avoAmmeterCurrentAmps: 0,
      ohmMeasuredOhms: null,
    };
  }

  // Reference ground node (0 in normal mode, avoBlackNode in ohmTestMode if connected)
  const refNode =
    options.ohmTestMode &&
    options.avoBlackNode !== undefined &&
    options.avoBlackNode >= 0
      ? options.avoBlackNode
      : netlist.groundNode;

  // Map nodeId -> unknown index (0 .. unknownCount - 1), excluding refNode
  const nodeToIdx = new Int32Array(totalNodes).fill(-1);
  let unknownCount = 0;
  for (let n = 0; n < totalNodes; n++) {
    if (n !== refNode) {
      nodeToIdx[n] = unknownCount++;
    }
  }

  const stampConductance = (
    A: Float64Array,
    n1: number,
    n2: number,
    g: number
  ) => {
    if (n1 === n2 || g === 0) return;
    const i1 = nodeToIdx[n1];
    const i2 = nodeToIdx[n2];
    if (i1 >= 0) A[i1 * unknownCount + i1] += g;
    if (i2 >= 0) A[i2 * unknownCount + i2] += g;
    if (i1 >= 0 && i2 >= 0) {
      A[i1 * unknownCount + i2] -= g;
      A[i2 * unknownCount + i1] -= g;
    }
  };

  // Current flowing FROM nFrom TO nTo in Norton source (enters nTo, leaves nFrom)
  const stampCurrentSource = (
    b: Float64Array,
    nFrom: number,
    nTo: number,
    amps: number
  ) => {
    if (nFrom === nTo || amps === 0) return;
    const iFrom = nodeToIdx[nFrom];
    const iTo = nodeToIdx[nTo];
    if (iFrom >= 0) b[iFrom] -= amps;
    if (iTo >= 0) b[iTo] += amps;
  };

  // Nonlinear piecewise-linear element states
  const diodeOn = new Map<string, boolean>();
  const npnBeOn = new Map<string, boolean>();
  const npnIb = new Map<string, number>();

  const maxIterations = 10;
  let lastVoltages = new Float64Array(totalNodes);

  for (let iter = 0; iter < maxIterations; iter++) {
    const A = new Float64Array(unknownCount * unknownCount);
    const b = new Float64Array(unknownCount);

    // Gmin to ground prevents singular matrix on floating islands
    for (let i = 0; i < unknownCount; i++) {
      A[i * unknownCount + i] += G_MIN;
    }

    // 1. Jumper wires (small 5mOhm resistance so every wire current is observable)
    for (const edge of netlist.wireEdges) {
      stampConductance(A, edge.fromNode, edge.toNode, 1 / WIRE_RESISTANCE);
    }

    // 2. Avometer shunt or Ohmmeter test current
    if (
      options.ammeterMode &&
      options.avoRedNode !== undefined &&
      options.avoBlackNode !== undefined
    ) {
      stampConductance(
        A,
        options.avoRedNode,
        options.avoBlackNode,
        1 / AMMETER_R_SHUNT
      );
    }

    if (
      options.ohmTestMode &&
      options.avoRedNode !== undefined &&
      options.avoBlackNode !== undefined &&
      options.avoRedNode !== options.avoBlackNode
    ) {
      // Inject 1mA test current into Red probe (leaves Black probe / refNode)
      stampCurrentSource(b, options.avoBlackNode, options.avoRedNode, 0.001);
    }

    // 3. Components
    for (const comp of components) {
      const nodeOf = (pinId: string): number =>
        netlist.anchorToNode[`pin:${comp.id}:${pinId}`] ?? refNode;

      switch (comp.type) {
        case "dc-supply":
        case "battery-9v":
        case "battery-aa": {
          if (options.ohmTestMode || comp.props.enabled === false) break;
          const vDefault =
            comp.type === "battery-9v"
              ? 9
              : comp.type === "battery-aa"
                ? 1.5
                : 5;
          const v = comp.props.voltage ?? vDefault;
          const nPos = nodeOf("pos");
          const nNeg = nodeOf("neg");
          const gInt = 1 / SUPPLY_R_INT;
          stampConductance(A, nPos, nNeg, gInt);
          // Norton current enters nPos from nNeg
          stampCurrentSource(b, nNeg, nPos, v * gInt);
          break;
        }

        case "resistor": {
          const r = Math.max(0.1, comp.props.resistance ?? 220);
          stampConductance(A, nodeOf("p1"), nodeOf("p2"), 1 / r);
          break;
        }

        case "potentiometer": {
          const totalR = Math.max(10, comp.props.resistance ?? 10_000);
          const wiper = Math.max(0.01, Math.min(0.99, comp.props.wiper ?? 0.5));
          const r1 = Math.max(1, totalR * wiper);
          const r2 = Math.max(1, totalR * (1 - wiper));
          const n1 = nodeOf("p1");
          const nw = nodeOf("wiper");
          const n3 = nodeOf("p3");
          stampConductance(A, n1, nw, 1 / r1);
          stampConductance(A, nw, n3, 1 / r2);
          break;
        }

        case "slide-switch": {
          if (comp.props.isClosed) {
            stampConductance(A, nodeOf("p1"), nodeOf("p2"), 1 / SWITCH_R_ON);
          }
          break;
        }

        case "push-button": {
          const closed = Boolean(comp.props.isPressed || comp.props.isClosed);
          if (closed) {
            stampConductance(A, nodeOf("1a"), nodeOf("2a"), 1 / SWITCH_R_ON);
          }
          break;
        }

        case "buzzer": {
          const nPos = nodeOf("pos");
          const nNeg = nodeOf("neg");
          const vDiff = lastVoltages[nPos] - lastVoltages[nNeg];
          const rBuzz = vDiff >= 0.5 ? BUZZER_R_FWD : 1_000_000;
          stampConductance(A, nPos, nNeg, 1 / rBuzz);
          break;
        }

        case "diode-1n4007": {
          const na = nodeOf("a");
          const nk = nodeOf("k");
          const isOn = diodeOn.get(comp.id) ?? false;
          if (isOn) {
            const vf = 0.7;
            const rOn = 1.0;
            const gOn = 1 / rOn;
            stampConductance(A, na, nk, gOn);
            // V_a - V_k = Vf + I*rOn => KCL leaves na: gOn*(V_a - V_k) = +Vf*gOn
            stampCurrentSource(b, nk, na, vf * gOn);
          } else {
            stampConductance(A, na, nk, 1e-9);
          }
          break;
        }

        case "led": {
          const na = nodeOf("a");
          const nk = nodeOf("k");
          const isOn = diodeOn.get(comp.id) ?? false;
          if (isOn) {
            const vf = getLedForwardVoltage(comp.props.ledColor);
            const rOn = 10.0;
            const gOn = 1 / rOn;
            stampConductance(A, na, nk, gOn);
            stampCurrentSource(b, nk, na, vf * gOn);
          } else {
            stampConductance(A, na, nk, 1e-9);
          }
          break;
        }

        case "transistor-2n2222": {
          const nb = nodeOf("b");
          const nc = nodeOf("c");
          const ne = nodeOf("e");
          const beOn = npnBeOn.get(comp.id) ?? false;

          // Base-Emitter diode
          if (beOn) {
            const vfBe = 0.7;
            const rBe = 50;
            const gBe = 1 / rBe;
            stampConductance(A, nb, ne, gBe);
            stampCurrentSource(b, ne, nb, vfBe * gBe);
          } else {
            stampConductance(A, nb, ne, 1e-9);
          }

          // Collector-Emitter switch with beta limiting
          const ib = Math.max(0, npnIb.get(comp.id) ?? 0);
          if (beOn && ib > 2e-5) {
            const vce = lastVoltages[nc] - lastVoltages[ne];
            const beta = 100;
            const icMax = beta * ib;
            if (vce > 0.2 && vce / 1.0 > icMax) {
              // Active current-limited region: stamp icMax + small slope
              stampConductance(A, nc, ne, 1e-4);
              stampCurrentSource(b, nc, ne, icMax);
            } else {
              // Saturated switch ON (~1 Ohm)
              stampConductance(A, nc, ne, 1.0);
            }
          } else {
            stampConductance(A, nc, ne, 1e-8);
          }
          break;
        }

        case "ic-74ls08":
        case "ic-74ls32":
        case "ic-74ls04":
        case "ic-74ls86": {
          if (options.ohmTestMode) break;
          const isPowered = options.poweredIcIds?.has(comp.id) ?? false;
          if (!isPowered) break;

          const nGnd = nodeOf("p7");
          const vGnd = lastVoltages[nGnd];

          // 74LS TTL input stage (sources ~0.4mA when pulled low: Vthev=3.6V, Rthev=8kOhm)
          for (const pinId of getIcInputPins(comp.type)) {
            const nIn = nodeOf(pinId);
            const gIn = 1 / 8000;
            stampConductance(A, nIn, nGnd, gIn);
            stampCurrentSource(b, nGnd, nIn, 3.6 * gIn);
          }

          // Driven logic outputs
          const compDrives = options.logicDrives?.drives[comp.id];
          if (compDrives) {
            for (const [pinId, level] of Object.entries(compDrives)) {
              if (level === null) continue;
              const nOut = nodeOf(pinId);
              if (level === 1) {
                const rOut = 100;
                const gOut = 1 / rOut;
                stampConductance(A, nOut, nGnd, gOut);
                stampCurrentSource(b, nGnd, nOut, 3.6 * gOut);
              } else {
                const rOut = 25;
                const gOut = 1 / rOut;
                stampConductance(A, nOut, nGnd, gOut);
                stampCurrentSource(b, nGnd, nOut, 0.2 * gOut);
              }
              void vGnd;
            }
          }
          break;
        }

        default:
          break;
      }
    }

    const x = solveLinearSystem(A, b, unknownCount);
    const voltages = new Float64Array(totalNodes);
    for (let n = 0; n < totalNodes; n++) {
      const idx = nodeToIdx[n];
      voltages[n] = idx >= 0 ? x[idx] : 0;
    }

    // Update nonlinear piecewise-linear states and check convergence
    let stateChanged = false;

    for (const comp of components) {
      const nodeOf = (pinId: string): number =>
        netlist.anchorToNode[`pin:${comp.id}:${pinId}`] ?? refNode;

      if (comp.type === "diode-1n4007" || comp.type === "led") {
        const va = voltages[nodeOf("a")];
        const vk = voltages[nodeOf("k")];
        const vf =
          comp.type === "diode-1n4007"
            ? 0.7
            : getLedForwardVoltage(comp.props.ledColor);
        const wasOn = diodeOn.get(comp.id) ?? false;
        const shouldBeOn = va - vk > vf + 1e-4;
        if (shouldBeOn !== wasOn) {
          diodeOn.set(comp.id, shouldBeOn);
          stateChanged = true;
        }
      } else if (comp.type === "transistor-2n2222") {
        const vb = voltages[nodeOf("b")];
        const ve = voltages[nodeOf("e")];
        const wasOn = npnBeOn.get(comp.id) ?? false;
        const shouldBeOn = vb - ve > 0.7 + 1e-4;
        if (shouldBeOn !== wasOn) {
          npnBeOn.set(comp.id, shouldBeOn);
          stateChanged = true;
        }
        const newIb = shouldBeOn ? Math.max(0, (vb - ve - 0.7) / 50) : 0;
        const prevIb = npnIb.get(comp.id) ?? 0;
        if (Math.abs(newIb - prevIb) > 1e-5) {
          stateChanged = true;
        }
        npnIb.set(comp.id, newIb);
      }
    }

    let maxDelta = 0;
    for (let n = 0; n < totalNodes; n++) {
      maxDelta = Math.max(maxDelta, Math.abs(voltages[n] - lastVoltages[n]));
    }
    lastVoltages = voltages;

    if (!stateChanged && maxDelta < 1e-4) {
      break;
    }
  }

  // Compute post-solve branch currents
  const diodeCurrents: Record<string, number> = {};
  const transistorCurrents: Record<string, { ib: number; ic: number }> = {};
  const supplyCurrents: Record<string, number> = {};
  const wireCurrents: Record<string, number> = {};

  for (const edge of netlist.wireEdges) {
    const dv = lastVoltages[edge.fromNode] - lastVoltages[edge.toNode];
    wireCurrents[edge.wire.id] = dv / WIRE_RESISTANCE;
  }

  for (const comp of components) {
    const nodeOf = (pinId: string): number =>
      netlist.anchorToNode[`pin:${comp.id}:${pinId}`] ?? refNode;

    if (comp.type === "led" || comp.type === "diode-1n4007") {
      const va = lastVoltages[nodeOf("a")];
      const vk = lastVoltages[nodeOf("k")];
      const vf =
        comp.type === "diode-1n4007"
          ? 0.7
          : getLedForwardVoltage(comp.props.ledColor);
      const rOn = comp.type === "diode-1n4007" ? 1.0 : 10.0;
      const isOn = diodeOn.get(comp.id) ?? false;
      diodeCurrents[comp.id] = isOn ? Math.max(0, (va - vk - vf) / rOn) : 0;
    } else if (comp.type === "transistor-2n2222") {
      const vb = lastVoltages[nodeOf("b")];
      const vc = lastVoltages[nodeOf("c")];
      const ve = lastVoltages[nodeOf("e")];
      const beOn = npnBeOn.get(comp.id) ?? false;
      const ib = beOn ? Math.max(0, (vb - ve - 0.7) / 50) : 0;
      let ic = 0;
      if (beOn && ib > 2e-5 && vc > neSafe(ve)) {
        const vce = vc - ve;
        ic = Math.min(100 * ib, vce / 1.0);
      }
      transistorCurrents[comp.id] = { ib, ic };
    } else if (
      comp.type === "dc-supply" ||
      comp.type === "battery-9v" ||
      comp.type === "battery-aa"
    ) {
      if (options.ohmTestMode || comp.props.enabled === false) {
        supplyCurrents[comp.id] = 0;
      } else {
        const vNom =
          comp.props.voltage ??
          (comp.type === "battery-9v"
            ? 9
            : comp.type === "battery-aa"
              ? 1.5
              : 5);
        const vp = lastVoltages[nodeOf("pos")];
        const vn = lastVoltages[nodeOf("neg")];
        supplyCurrents[comp.id] = (vNom - (vp - vn)) / SUPPLY_R_INT;
      }
    }
  }

  let avoAmmeterCurrentAmps = 0;
  if (
    options.ammeterMode &&
    options.avoRedNode !== undefined &&
    options.avoBlackNode !== undefined
  ) {
    avoAmmeterCurrentAmps =
      (lastVoltages[options.avoRedNode] - lastVoltages[options.avoBlackNode]) /
      AMMETER_R_SHUNT;
  }

  let ohmMeasuredOhms: number | null = null;
  if (
    options.ohmTestMode &&
    options.avoRedNode !== undefined &&
    options.avoBlackNode !== undefined
  ) {
    const dv = lastVoltages[options.avoRedNode] - lastVoltages[options.avoBlackNode];
    ohmMeasuredOhms = Math.max(0, dv / 0.001);
  }

  return {
    voltages: lastVoltages,
    diodeCurrents,
    transistorCurrents,
    supplyCurrents,
    wireCurrents,
    avoAmmeterCurrentAmps,
    ohmMeasuredOhms,
  };
}

function neSafe(val: number): number {
  return Number.isFinite(val) ? val : 0;
}
