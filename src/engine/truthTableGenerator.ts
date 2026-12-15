import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { simulateCircuit } from "@/engine/simulateCircuit";
import type { CircuitProject, PlacedComponent } from "@/types/circuit";

export interface TruthTableInputCol {
  componentId: string;
  key: string; // "A", "B", "C", "D"
  label: string;
  type: "slide-switch" | "push-button";
}

export interface TruthTableOutputCol {
  key: string;
  kind: "led" | "buzzer" | "ic-pin";
  componentId: string;
  pinId?: string;
  label: string;
}

export interface TruthTableCellOutput {
  value: 0 | 1 | null;
  detail?: string;
}

export interface TruthTableRow {
  inputBits: (0 | 1)[];
  outputs: Record<string, TruthTableCellOutput>;
  hasError: boolean;
  errorSummary?: string;
}

export interface TruthTableResult {
  inputs: TruthTableInputCol[];
  outputs: TruthTableOutputCol[];
  rows: TruthTableRow[];
  errorMessage?: string;
  truncatedNote?: string;
}

const INPUT_LETTERS = ["A", "B", "C", "D"];

const IC_OUTPUT_PINS: Record<string, string[]> = {
  "ic-74ls04": ["p2", "p4", "p6", "p8", "p10", "p12"],
  "ic-74ls08": ["p3", "p6", "p8", "p11"],
  "ic-74ls32": ["p3", "p6", "p8", "p11"],
  "ic-74ls86": ["p3", "p6", "p8", "p11"],
};

function sortByPosition(a: PlacedComponent, b: PlacedComponent): number {
  return a.x - b.x || a.y - b.y;
}

function cloneForInputCombo(
  components: PlacedComponent[],
  inputIds: string[],
  bits: (0 | 1)[]
): PlacedComponent[] {
  const bitMap = new Map<string, 0 | 1>();
  inputIds.forEach((id, i) => bitMap.set(id, bits[i]));

  return components.map((comp) => {
    if (
      comp.type === "dc-supply" ||
      comp.type === "battery-9v" ||
      comp.type === "battery-aa"
    ) {
      return {
        ...comp,
        props: { ...comp.props, enabled: true },
      };
    }

    const bit = bitMap.get(comp.id);
    if (bit !== undefined) {
      if (comp.type === "slide-switch") {
        return {
          ...comp,
          props: { ...comp.props, isClosed: bit === 1 },
        };
      }
      if (comp.type === "push-button") {
        return {
          ...comp,
          props: { ...comp.props, isPressed: bit === 1, isClosed: bit === 1 },
        };
      }
    }

    return comp;
  });
}

/**
 * Automatically simulates all binary input combinations (2^N, up to 4 inputs)
 * on the active circuit and collects LED, Buzzer, and IC 74LS output pin states.
 */
export function generateTruthTable(project: CircuitProject): TruthTableResult {
  const allInputs = project.components
    .filter((c) => c.type === "slide-switch" || c.type === "push-button")
    .sort(sortByPosition);

  if (allInputs.length === 0) {
    return {
      inputs: [],
      outputs: [],
      rows: [],
      errorMessage:
        "Tambahkan minimal 1 Saklar Geser atau Push Button sebagai input logika untuk membuat tabel kebenaran.",
    };
  }

  const truncatedNote =
    allInputs.length > 4
      ? `Ditemukan ${allInputs.length} kontrol input; tabel otomatis mengevaluasi 4 input paling kiri (A–D, maksimal 16 baris).`
      : undefined;

  const selectedInputs = allInputs.slice(0, 4);
  const inputs: TruthTableInputCol[] = selectedInputs.map((comp, idx) => {
    const def = COMPONENT_CATALOG[comp.type];
    const letter = INPUT_LETTERS[idx] ?? `I${idx + 1}`;
    const rawLabel = comp.label?.trim();
    const label =
      rawLabel && rawLabel !== def.shortName
        ? rawLabel
        : `${def.shortName} ${idx + 1}`;
    return {
      componentId: comp.id,
      key: letter,
      label,
      type: comp.type as "slide-switch" | "push-button",
    };
  });

  // Detect candidate output columns
  const leds = project.components
    .filter((c) => c.type === "led")
    .sort(sortByPosition);
  const buzzers = project.components
    .filter((c) => c.type === "buzzer")
    .sort(sortByPosition);
  const ics = project.components
    .filter((c) => c.type.startsWith("ic-74ls"))
    .sort(sortByPosition);

  const outputs: TruthTableOutputCol[] = [];
  leds.forEach((led, idx) => {
    const raw = led.label?.trim();
    outputs.push({
      key: `led:${led.id}`,
      kind: "led",
      componentId: led.id,
      label:
        raw && raw !== COMPONENT_CATALOG.led.shortName
          ? raw
          : leds.length === 1
            ? "LED"
            : `LED ${idx + 1}`,
    });
  });

  buzzers.forEach((bz, idx) => {
    const raw = bz.label?.trim();
    outputs.push({
      key: `buzzer:${bz.id}`,
      kind: "buzzer",
      componentId: bz.id,
      label:
        raw && raw !== COMPONENT_CATALOG.buzzer.shortName
          ? raw
          : buzzers.length === 1
            ? "Buzzer"
            : `Buzzer ${idx + 1}`,
    });
  });

  // Run baseline simulation with supplies ON to discover active IC output pins
  const baselineComps = cloneForInputCombo(
    project.components,
    selectedInputs.map((c) => c.id),
    selectedInputs.map(() => 0)
  );
  const baselineSim = simulateCircuit(baselineComps, project.wires, "VDC", true);

  if (ics.length > 0) {
    const maxIcCols = outputs.length > 0 ? 4 : 8;
    let addedIcCols = 0;
    for (let i = 0; i < ics.length && addedIcCols < maxIcCols; i++) {
      const ic = ics[i];
      const icDef = COMPONENT_CATALOG[ic.type];
      const icState = baselineSim.icStates[ic.id];
      const outPins = IC_OUTPUT_PINS[ic.type] ?? [];
      const prefix = ics.length > 1 ? `${icDef.shortName}#${i + 1}` : icDef.shortName;

      for (const pinId of outPins) {
        if (addedIcCols >= maxIcCols) break;
        const val = icState?.pinStates?.[pinId];
        if (val !== 0 && val !== 1) continue;
        const pinDef = icDef.pins.find((p) => p.id === pinId);
        const pinTag = pinDef ? pinDef.label : pinId.toUpperCase();
        outputs.push({
          key: `ic:${ic.id}:${pinId}`,
          kind: "ic-pin",
          componentId: ic.id,
          pinId,
          label: `${prefix} ${pinTag}`,
        });
        addedIcCols += 1;
      }
    }
  }

  if (outputs.length === 0) {
    return {
      inputs,
      outputs: [],
      rows: [],
      truncatedNote,
      errorMessage:
        "Tambahkan minimal 1 LED, Buzzer, atau IC Gerbang Logika (74LS) yang terhubung ke catu daya 5V untuk membaca output.",
    };
  }

  const comboCount = 1 << selectedInputs.length;
  const inputIds = selectedInputs.map((c) => c.id);
  const rows: TruthTableRow[] = [];

  for (let mask = 0; mask < comboCount; mask++) {
    const bits: (0 | 1)[] = selectedInputs.map((_, idx) => {
      const shift = selectedInputs.length - 1 - idx;
      return ((mask >> shift) & 1) === 1 ? 1 : 0;
    });

    const cloned = cloneForInputCombo(project.components, inputIds, bits);
    const sim = simulateCircuit(cloned, project.wires, "VDC", true);

    const cellOutputs: Record<string, TruthTableCellOutput> = {};
    for (const col of outputs) {
      if (col.kind === "led") {
        const st = sim.ledStates[col.componentId];
        if (!st) {
          cellOutputs[col.key] = { value: 0 };
        } else if (st.isBurned) {
          cellOutputs[col.key] = {
            value: 0,
            detail: "OVERCURRENT",
          };
        } else {
          cellOutputs[col.key] = {
            value: st.currentMa >= 0.8 ? 1 : 0,
            detail: `${st.currentMa.toFixed(1)} mA`,
          };
        }
      } else if (col.kind === "buzzer") {
        const st = sim.buzzerStates[col.componentId];
        cellOutputs[col.key] = {
          value: st?.active ? 1 : 0,
          detail: st ? `${st.voltage.toFixed(1)} V` : undefined,
        };
      } else if (col.kind === "ic-pin" && col.pinId) {
        const icSt = sim.icStates[col.componentId];
        const v = icSt?.pinStates?.[col.pinId];
        const volts = icSt?.pinVoltages?.[col.pinId];
        cellOutputs[col.key] = {
          value: v === 1 ? 1 : v === 0 ? 0 : null,
          detail: typeof volts === "number" ? `${volts.toFixed(2)} V` : undefined,
        };
      }
    }

    const errors = sim.diagnostics.filter((d) => d.severity === "error");
    rows.push({
      inputBits: bits,
      outputs: cellOutputs,
      hasError: errors.length > 0,
      errorSummary: errors.length > 0 ? errors[0].title : undefined,
    });
  }

  return {
    inputs,
    outputs,
    rows,
    truncatedNote,
  };
}
