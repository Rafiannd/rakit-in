import type { MnaSolveOutput } from "@/engine/mnaSolver";
import type { Netlist } from "@/engine/netlistBuilder";
import { anchorKey } from "@/engine/netlistBuilder";
import { formatOhms } from "@/lib/resistorColors";
import type {
  AvometerMode,
  AvometerReading,
  PlacedComponent,
  Wire,
} from "@/types/circuit";

function describeProbeConnection(
  probePinId: "red" | "black",
  avoComponent: PlacedComponent | undefined,
  wires: Wire[],
  netlist: Netlist
): { nodeId: number | undefined; label: string } {
  if (!avoComponent) {
    return { nodeId: undefined, label: "Blok AVO PROBE belum ada" };
  }

  const probeAnchor = `pin:${avoComponent.id}:${probePinId}`;
  const probeNode = netlist.anchorToNode[probeAnchor];

  // Check wires directly attached to this probe pin for clear user-facing target name
  const attachedTargets: string[] = [];
  for (const w of wires) {
    const kFrom = anchorKey(w.from);
    const kTo = anchorKey(w.to);
    if (kFrom === probeAnchor) {
      attachedTargets.push(netlist.anchorToLabel[kTo] ?? kTo);
    } else if (kTo === probeAnchor) {
      attachedTargets.push(netlist.anchorToLabel[kFrom] ?? kFrom);
    }
  }

  if (attachedTargets.length > 0) {
    return {
      nodeId: probeNode,
      label: attachedTargets[0],
    };
  }

  // Check if probe itself is plugged into a breadboard strip with other anchors
  if (probeNode !== undefined) {
    const peers = (netlist.nodeToAnchors[probeNode] ?? []).filter(
      (k) => k !== probeAnchor && !k.startsWith("bbnet:")
    );
    if (peers.length > 0) {
      return {
        nodeId: probeNode,
        label: netlist.anchorToLabel[peers[0]] ?? peers[0],
      };
    }
  }

  return { nodeId: undefined, label: "Belum terhubung" };
}

export function computeAvometerReading(
  mode: AvometerMode,
  components: PlacedComponent[],
  wires: Wire[],
  netlist: Netlist,
  normalSolve: MnaSolveOutput,
  ohmSolve: MnaSolveOutput | null,
  activeSupplyOn: boolean,
  targetAvoComp?: PlacedComponent,
  ammeterCurrentOverrideAmps?: number
): AvometerReading {
  const avoComp =
    targetAvoComp ?? components.find((c) => c.type === "avo-probe");
  const redConn = describeProbeConnection("red", avoComp, wires, netlist);
  const blackConn = describeProbeConnection("black", avoComp, wires, netlist);

  const probesConnected =
    redConn.nodeId !== undefined && blackConn.nodeId !== undefined;

  if (!avoComp || !probesConnected) {
    return {
      mode,
      displayValue: mode === "VDC" ? "0.00" : mode === "mADC" ? "0.00" : "OL",
      unit: mode === "VDC" ? "V" : mode === "mADC" ? "mA" : "",
      status: "disconnected",
      subLabel: avoComp
        ? "Tarik kabel dari pin Merah (+) & Hitam (COM) AVO PROBE ke rangkaian"
        : "Tambahkan blok AVO PROBE ke kanvas untuk mulai mengukur",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: null,
    };
  }

  const redNode = redConn.nodeId!;
  const blackNode = blackConn.nodeId!;

  if (mode === "VDC") {
    const dv = normalSolve.voltages[redNode] - normalSolve.voltages[blackNode];
    const clean = Math.abs(dv) < 0.0005 ? 0 : dv;
    return {
      mode,
      displayValue: `${clean < 0 ? "-" : ""}${Math.abs(clean).toFixed(2)}`,
      unit: "V DC",
      status: "ok",
      subLabel:
        clean < -0.01
          ? "Polaritas terbalik (nilai negatif)"
          : "Selisih potensial V(+) - V(COM)",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: clean,
    };
  }

  if (mode === "mADC") {
    const ma =
      (ammeterCurrentOverrideAmps ?? normalSolve.avoAmmeterCurrentAmps) * 1000;
    if (Math.abs(ma) > 500) {
      return {
        mode,
        displayValue: "ARUS BERLEBIH (Pasang Seri!)",
        unit: "",
        status: "overload",
        subLabel:
          "Ammeter terpasang paralel ke sumber/tegangan tinggi. Lepas dan pasang secara seri!",
        redTargetLabel: redConn.label,
        blackTargetLabel: blackConn.label,
        numericValue: ma,
      };
    }
    const clean = Math.abs(ma) < 0.005 ? 0 : ma;
    return {
      mode,
      displayValue: `${clean < 0 ? "-" : ""}${Math.abs(clean).toFixed(2)}`,
      unit: "mA DC",
      status: "ok",
      subLabel: "Pengukuran arus seri melalui shunt 50 mΩ",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: clean,
    };
  }

  // OHM mode
  if (activeSupplyOn) {
    return {
      mode,
      displayValue: "MATIKAN DAYA UNTUK UKUR Ω",
      unit: "",
      status: "power-on-warning",
      subLabel:
        "Matikan saklar catu daya / suplai sebelum mengukur hambatan komponen.",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: null,
    };
  }

  if (redNode === blackNode) {
    return {
      mode,
      displayValue: "0.0",
      unit: "Ω",
      status: "ok",
      subLabel: "Hubungan langsung (0 Ω)",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: 0,
    };
  }

  const ohms = ohmSolve?.ohmMeasuredOhms ?? null;
  if (ohms === null || ohms > 5_000_000) {
    return {
      mode,
      displayValue: "OL",
      unit: "",
      status: "ok",
      subLabel: "Rangkaian terbuka (hambatan sangat tinggi / putus)",
      redTargetLabel: redConn.label,
      blackTargetLabel: blackConn.label,
      numericValue: null,
    };
  }

  const formatted = formatOhms(ohms);
  const parts = formatted.split(" ");
  return {
    mode,
    displayValue: parts[0] ?? formatted,
    unit: parts[1] ?? "Ω",
    status: "ok",
    subLabel: "Hambatan ekuivalen diukur dengan arus uji 1 mA",
    redTargetLabel: redConn.label,
    blackTargetLabel: blackConn.label,
    numericValue: ohms,
  };
}
