import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import { formatOhms } from "@/lib/resistorColors";
import type { CircuitProject, SimulationResult } from "@/types/circuit";

export function buildCircuitSummaryText(
  project: CircuitProject,
  simulation: SimulationResult
): string {
  const lines: string[] = [
    `=== Rakit.in · Ringkasan Rangkaian ===`,
    `Proyek: ${project.name}`,
    `Total: ${project.components.length} komponen · ${project.wires.length} kabel`,
    `Status Daya: ${simulation.activeSupplyOn ? "ON" : "OFF"}`,
    "",
    "Komponen:",
  ];

  for (const comp of project.components) {
    const def = COMPONENT_CATALOG[comp.type];
    const baseName = comp.label?.trim() || def?.name || comp.type;
    let extra = "";
    if (comp.type === "resistor") {
      extra = ` (${formatOhms(comp.props.resistance ?? 220)})`;
    } else if (comp.type === "dc-supply") {
      extra = ` (${(comp.props.voltage ?? 5).toFixed(1)}V)`;
    } else if (comp.type === "potentiometer") {
      const safeWiper = Number.isFinite(comp.props.wiper)
        ? Math.max(0.01, Math.min(0.99, comp.props.wiper as number))
        : 0.5;
      extra = ` (${formatOhms(comp.props.resistance ?? 10000)}, wiper ${Math.round(safeWiper * 100)}%)`;
    } else if (comp.type === "led") {
      const st = simulation.ledStates[comp.id];
      if (st) {
        extra = ` (${st.currentMa.toFixed(1)} mA${st.isBurned ? " - GOSONG" : st.isReversed ? " - TERBALIK" : ""})`;
      }
    }
    lines.push(`- ${baseName}${extra}`);
  }

  const avoComps = project.components.filter((c) => c.type === "avo-probe");
  if (avoComps.length > 0) {
    lines.push("", "Pembacaan Avometer:");
    avoComps.forEach((avo, idx) => {
      const r = simulation.avometerStates?.[avo.id] ?? simulation.avometer;
      lines.push(
        `- AVO ${idx + 1} [${r.mode}]: ${r.displayValue}${r.unit ? ` ${r.unit}` : ""} (+: ${r.redTargetLabel}, COM: ${r.blackTargetLabel})`
      );
    });
  }

  lines.push("", "Safety Log:");
  if (simulation.diagnostics.length === 0) {
    lines.push("- Rangkaian aman (0 peringatan).");
  } else {
    for (const d of simulation.diagnostics) {
      lines.push(`- [${d.severity.toUpperCase()}] ${d.title}: ${d.message}`);
    }
  }

  return lines.join("\n");
}
