import type { LogicEvaluationResult } from "@/engine/logicEvaluator";
import type { MnaSolveOutput } from "@/engine/mnaSolver";
import type { Netlist } from "@/engine/netlistBuilder";
import { formatOhms } from "@/lib/resistorColors";
import type {
  AvometerReading,
  LedSimState,
  PlacedComponent,
  ResistorSimState,
  SafetyDiagnostic,
} from "@/types/circuit";

export function runSafetyChecker(
  components: PlacedComponent[],
  netlist: Netlist,
  solve: MnaSolveOutput,
  logic: LogicEvaluationResult,
  ledStates: Record<string, LedSimState>,
  avometer: AvometerReading,
  activeSupplyOn: boolean,
  oscillating: boolean,
  resistorStates: Record<string, ResistorSimState> = {},
  avometerStates: Record<string, AvometerReading> = {}
): SafetyDiagnostic[] {
  const diagnostics: SafetyDiagnostic[] = [];

  // 1. Short circuit detection on power supplies & MCU power rails (5V / 3.3V -> GND)
  for (const comp of components) {
    if (
      comp.type === "dc-supply" ||
      comp.type === "battery-9v" ||
      comp.type === "battery-aa"
    ) {
      if (comp.props.enabled === false || !activeSupplyOn) continue;
      const nPos = netlist.anchorToNode[`pin:${comp.id}:pos`];
      const nNeg = netlist.anchorToNode[`pin:${comp.id}:neg`];
      const iSrc = solve.supplyCurrents[comp.id] ?? 0;
      if ((nPos !== undefined && nPos === nNeg) || Math.abs(iSrc) > 2.0) {
        diagnostics.push({
          id: `short-${comp.id}`,
          code: "SHORT_CIRCUIT",
          severity: "error",
          componentId: comp.id,
          title: "Hubungan Singkat (Short Circuit)!",
          message:
            "Terminal positif (+V) terhubung langsung ke negatif (GND) tanpa beban pembatas arus. Segera periksa kabel jalur daya!",
        });
      }
    } else if (comp.type === "arduino-uno" || comp.type === "esp32-devkit") {
      if (comp.props.enabled === false || !activeSupplyOn) continue;
      const nGnd = netlist.anchorToNode[`pin:${comp.id}:gnd`];
      if (nGnd === undefined) continue;
      const vGnd = solve.voltages[nGnd] ?? 0;
      const powerRails =
        comp.type === "arduino-uno"
          ? [
              { pinId: "v5", label: "5V", vNom: 5.0 },
              { pinId: "v33", label: "3.3V", vNom: 3.3 },
            ]
          : [
              { pinId: "vin", label: "5V", vNom: 5.0 },
              { pinId: "v33", label: "3V3", vNom: 3.3 },
            ];
      const boardLabel =
        comp.label ||
        (comp.type === "arduino-uno" ? "Arduino Uno R3" : "ESP32");
      for (const rail of powerRails) {
        const nRail = netlist.anchorToNode[`pin:${comp.id}:${rail.pinId}`];
        if (nRail === undefined) continue;
        const vRail = solve.voltages[nRail] ?? 0;
        const iRail = (rail.vNom - (vRail - vGnd)) / 0.05;
        if (nRail === nGnd || Math.abs(iRail) > 2.0) {
          diagnostics.push({
            id: `short-${comp.id}-${rail.pinId}`,
            code: "SHORT_CIRCUIT",
            severity: "error",
            componentId: comp.id,
            title: "Hubungan Singkat (Short Circuit)!",
            message: `Pin daya ${rail.label} pada ${boardLabel} terhubung langsung ke GND tanpa beban pembatas arus. Segera periksa kabel jalur daya!`,
          });
          break;
        }
      }
    }
  }

  // 2. Ammeter placed in parallel with voltage source (per-Avometer)
  const avoEntries = Object.entries(avometerStates);
  if (avoEntries.length > 0) {
    for (const [avoId, reading] of avoEntries) {
      if (reading.status === "overload") {
        diagnostics.push({
          id: `avo-overload-${avoId}`,
          code: "AVO_PARALLEL_AMMETER",
          severity: "error",
          componentId: avoId,
          title: "Ammeter Kelebihan Arus!",
          message:
            "Mode mA DC dipasang paralel langsung ke sumber tegangan. Pindahkan probe agar terpasang SERI dengan beban.",
        });
      }
    }
  } else if (avometer.status === "overload") {
    diagnostics.push({
      id: "avo-overload",
      code: "AVO_PARALLEL_AMMETER",
      severity: "error",
      title: "Ammeter Kelebihan Arus!",
      message:
        "Mode mA DC dipasang paralel langsung ke sumber tegangan. Pindahkan probe agar terpasang SERI dengan beban.",
    });
  }

  // 3. LED overcurrent (> 25mA) & reverse polarity
  for (const comp of components) {
    if (comp.type !== "led") continue;
    const state = ledStates[comp.id];
    if (!state) continue;
    const label = comp.label || "LED 5mm";

    if (state.isBurned) {
      diagnostics.push({
        id: `led-burn-${comp.id}`,
        code: "LED_OVERCURRENT",
        severity: "error",
        componentId: comp.id,
        title: `${label} Gosong (> 25 mA)!`,
        message: `Arus melewati ${label} mencapai ${state.currentMa.toFixed(1)} mA (batas aman 25 mA). Tambahkan atau perbesar resistor pembatas (mis. 220 Ω – 330 Ω).`,
      });
    } else if (state.isReversed) {
      diagnostics.push({
        id: `led-rev-${comp.id}`,
        code: "LED_REVERSE_POLARITY",
        severity: "warning",
        componentId: comp.id,
        title: `Polaritas ${label} Terbalik`,
        message: `Katoda (-) mendapat tegangan ${state.reverseVoltage.toFixed(2)}V lebih tinggi dari Anoda (+). Balikkan arah LED atau tukar kabelnya.`,
      });
    }
  }

  // 3b. Resistor thermal overload (> 0.25W quarter-watt rating)
  for (const comp of components) {
    if (comp.type !== "resistor") continue;
    const rState = resistorStates[comp.id];
    if (!rState || !rState.isOverheated) continue;
    const rLabel =
      comp.label || `Resistor ${formatOhms(comp.props.resistance ?? 220)}`;
    const isCritical = rState.powerWatts >= 0.5;

    diagnostics.push({
      id: `res-hot-${comp.id}`,
      code: "RESISTOR_OVERHEAT",
      severity: isCritical ? "error" : "warning",
      componentId: comp.id,
      title: `${rLabel} Kelebihan Panas (> 0.25 W)!`,
      message: `Disipasi daya pada ${rLabel} mencapai ${rState.powerWatts.toFixed(2)} W (${(rState.powerWatts * 1000).toFixed(0)} mW, arus ${rState.currentMa.toFixed(1)} mA), melebihi rating resistor standar 1/4 W (0.25 W). Naikkan nilai resistansi atau turunkan tegangan suplai.`,
    });
  }

  // 4. IC 74LS power pin validation
  for (const comp of components) {
    if (!comp.type.startsWith("ic-74ls")) continue;
    const icState = logic.icStates[comp.id];
    if (!icState) continue;
    if (icState.warnings.length > 0) {
      const isVoltageIssue = icState.warnings[0].includes("Tegangan VCC");
      diagnostics.push({
        id: `ic-pwr-${comp.id}`,
        code: isVoltageIssue ? "IC_VOLTAGE_INVALID" : "IC_POWER_MISSING",
        severity: "warning",
        componentId: comp.id,
        title: `Daya ${comp.type.replace("ic-", "").toUpperCase()} Belum Siap`,
        message: icState.warnings[0],
      });
    }
  }

  // 5. TTL 10 kOhm pull-down warning
  if (logic.weakPulldownWarnings.length > 0) {
    const first = logic.weakPulldownWarnings[0];
    // Find if there is a >= 4.7 kOhm resistor attached to that input node
    const node = netlist.anchorToNode[`pin:${first.componentId}:${first.pinId}`];
    const largeRes = components.find((c) => {
      if (c.type !== "resistor" || (c.props.resistance ?? 0) < 4700) return false;
      const n1 = netlist.anchorToNode[`pin:${c.id}:p1`];
      const n2 = netlist.anchorToNode[`pin:${c.id}:p2`];
      return n1 === node || n2 === node;
    });

    diagnostics.push({
      id: `ttl-pd-${first.componentId}-${first.pinId}`,
      code: "TTL_PULLDOWN_TOO_HIGH",
      severity: "warning",
      componentId: first.componentId,
      title: "Pull-down TTL Terlalu Besar",
      message: largeRes
        ? `Resistor pull-down ${((largeRes.props.resistance ?? 10000) / 1000).toFixed(1)} kΩ menahan input ${first.pinId.toUpperCase()} di ${first.voltage.toFixed(2)}V (> 0.8V) sehingga tetap terbaca HIGH. Pada 74LS gunakan ≤ 1 kΩ.`
        : `Tegangan input ${first.pinId.toUpperCase()} berada di zona ambang ${first.voltage.toFixed(2)}V. Gunakan pull-down ≤ 1 kΩ agar terbaca LOW.`,
    });
  }

  // 6. Breadboard 830 split power rail reminder
  for (const half of netlist.breadboardHalves) {
    if (half.hasLeftPower && half.hasRightComponents && !half.hasRightPower) {
      diagnostics.push({
        id: `split-${half.breadboardId}`,
        code: "SPLIT_RAIL_GAP",
        severity: "info",
        componentId: half.breadboardId,
        title: "Celah Rel Daya Kolom 30 Aktif",
        message:
          "Rel daya Breadboard 830 terputus di kolom 30. Pasang kabel jumper melintasi kolom 30 agar sisi kanan ikut mendapat daya.",
      });
    }
  }

  // 7. Logic feedback oscillation notice
  if (oscillating) {
    diagnostics.push({
      id: "logic-oscillation",
      code: "OSCILLATION",
      severity: "info",
      title: "Umpan Balik Logika Tidak Stabil",
      message:
        "Terdeteksi loop umpan balik antar gerbang logika (misalnya output NOT terhubung langsung ke inputnya).",
    });
  }

  return diagnostics;
}
