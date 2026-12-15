import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  getHoleNetKey,
  getPinWorldCoords,
  getRotatedDimensions,
  isBreadboardType,
  isPowerRailRow,
  parseHoleId,
  snapWorldToBreadboardHole,
} from "@/lib/breadboardMath";
import {
  findSmartComponentPlacement,
  getComponentBreadboardPinMatches,
  isBreadboardMountableType,
} from "@/lib/breadboardSeating";
import type {
  CircuitProject,
  PlacedComponent,
  RotationDeg,
  SimulationResult,
  Wire,
} from "@/types/circuit";
import type {
  PlacementGhostPin,
  PlacementGhostTarget,
  PlacementMistake,
} from "@/types/quest";

function hasDirectWireToPin(
  compId: string,
  pinId: string,
  wires: Wire[]
): boolean {
  return wires.some(
    (w) =>
      (w.from.kind === "pin" &&
        w.from.componentId === compId &&
        w.from.pinId === pinId) ||
      (w.to.kind === "pin" &&
        w.to.componentId === compId &&
        w.to.pinId === pinId)
  );
}

/**
 * Pure read-only helper that computes both human-readable hole guidance and
 * an exact SVG ghost silhouette target for a misplaced component.
 */
function computePlacementSuggestion(
  comp: PlacedComponent,
  allComponents: PlacedComponent[],
  wires: Wire[]
): { text: string; ghostTarget: PlacementGhostTarget } | undefined {
  const breadboards = allComponents.filter((c) => isBreadboardType(c.type));
  if (breadboards.length === 0 || !isBreadboardMountableType(comp.type)) {
    return undefined;
  }

  const def = COMPONENT_CATALOG[comp.type];
  if (!def || def.pins.length === 0) return undefined;

  const others = allComponents.filter((c) => c.id !== comp.id);
  const pos = findSmartComponentPlacement(comp.type, others, wires);
  const ghost: PlacedComponent = {
    ...comp,
    x: pos.x,
    y: pos.y,
    rotation: 0,
  };

  const currDim = getRotatedDimensions(def, comp.rotation);
  const fromCenterX = comp.x + currDim.width / 2;
  const fromCenterY = comp.y + currDim.height / 2;

  const pins: PlacementGhostPin[] = [];
  const holes: string[] = [];
  for (const pin of def.pins) {
    const wc = getPinWorldCoords(ghost, def, pin);
    const snap = snapWorldToBreadboardHole(wc.x, wc.y, breadboards, 6);
    pins.push({
      pinId: pin.id,
      label: pin.label,
      worldX: snap ? snap.worldX : wc.x,
      worldY: snap ? snap.worldY : wc.y,
      holeId: snap?.hole.holeId,
    });
    if (snap) {
      holes.push(snap.hole.holeId);
    }
  }

  if (holes.length === 0) return undefined;

  let text = `Coba tancapkan pada lubang ${holes[0]} hingga ${holes[holes.length - 1]}.`;
  if (comp.type.startsWith("ic-74ls") && holes.length >= 14) {
    text = `Kaki bawah di ${holes[0]}–${holes[6]} (baris f) dan kaki atas di ${holes[13]}–${holes[7]} (baris e), melintasi celah tengah.`;
  } else if (holes.length === 2) {
    text = `Coba tancapkan pada lubang ${holes[0]} dan ${holes[1]} (dua kolom berbeda, posisi mendatar).`;
  } else if (holes.length === 3) {
    text = `Coba tancapkan pada lubang ${holes.join(", ")} (3 kolom bersebelahan).`;
  }

  const compName = comp.label || def.shortName;
  const ghostTarget: PlacementGhostTarget = {
    componentId: comp.id,
    componentType: comp.type,
    componentName: compName,
    x: pos.x,
    y: pos.y,
    width: def.width,
    height: def.height,
    rotation: 0,
    fromCenterX,
    fromCenterY,
    pins,
    hintLabel: `Taruh ${compName} di sini`,
    mode: "move",
  };

  return { text, ghostTarget };
}

export function analyzePlacementMistakes(
  project: CircuitProject,
  simulation: SimulationResult
): PlacementMistake[] {
  const mistakes: PlacementMistake[] = [];
  const breadboards = project.components.filter((c) => isBreadboardType(c.type));
  const bbMap = new Map(breadboards.map((b) => [b.id, b]));
  const occupiedHoleOwners = new Map<string, PlacedComponent>();

  for (const comp of project.components) {
    if (isBreadboardType(comp.type)) continue;
    const def = COMPONENT_CATALOG[comp.type];
    if (!def) continue;

    const compName = comp.label || def.name;
    const posSig = `${Math.round(comp.x)},${Math.round(comp.y)},${comp.rotation}`;

    if (breadboards.length > 0 && isBreadboardMountableType(comp.type)) {
      const matches = getComponentBreadboardPinMatches(comp, breadboards, 10);
      const matchByPin = new Map(matches.map((m) => [m.pinId, m]));

      // 1. Check if component pins sit on power rails (+ / -)
      const railMatch = matches.find((m) => {
        const parsed = parseHoleId(m.holeId);
        return parsed ? isPowerRailRow(parsed.row) : false;
      });
      if (railMatch) {
        const suggestion = computePlacementSuggestion(
          comp,
          project.components,
          project.wires
        );
        mistakes.push({
          eventKey: `COMPONENT_ON_POWER_RAIL:${comp.id}:${posSig}`,
          code: "COMPONENT_ON_POWER_RAIL",
          componentId: comp.id,
          componentName: compName,
          title: `${compName} Terpasang di Rel Daya (+/-)`,
          reason: `Kaki ${compName} menancap pada rel daya (${railMatch.holeId}). Rel daya atas/bawah hanya untuk jalur sumber +V dan GND, bukan tempat menancapkan badan komponen.`,
          howToFix: `Geser ${compName} ke area lubang utama breadboard (baris a–e atau f–j), lalu sambungkan ke rel daya memakai kabel jumper.`,
          suggestedTarget: suggestion?.text,
          ghostTarget: suggestion?.ghostTarget,
          diagramKind: "power-rail",
        });
        continue;
      }

      // 2. Check IC 74LS straddling center trench
      if (comp.type.startsWith("ic-74ls")) {
        const bottomRows = new Set<string>();
        const topRows = new Set<string>();
        for (const m of matches) {
          const parsed = parseHoleId(m.holeId);
          if (!parsed) continue;
          const pinNum = Number(m.pinId.replace("p", ""));
          if (pinNum >= 1 && pinNum <= 7) bottomRows.add(parsed.row);
          if (pinNum >= 8 && pinNum <= 14) topRows.add(parsed.row);
        }

        const isTopHalf = (r: string) => ["a", "b", "c", "d", "e"].includes(r);
        const isBottomHalf = (r: string) => ["f", "g", "h", "i", "j"].includes(r);
        const allTopOk =
          topRows.size > 0 &&
          ([...topRows].every(isTopHalf) || [...topRows].every(isBottomHalf));
        const allBottomOk =
          bottomRows.size > 0 &&
          ([...bottomRows].every(isTopHalf) ||
            [...bottomRows].every(isBottomHalf));
        const straddlesProperly =
          matches.length === def.pins.length &&
          allTopOk &&
          allBottomOk &&
          (([...topRows].every(isTopHalf) && [...bottomRows].every(isBottomHalf)) ||
            ([...topRows].every(isBottomHalf) && [...bottomRows].every(isTopHalf)));

        if (!straddlesProperly) {
          const suggestion = computePlacementSuggestion(
            comp,
            project.components,
            project.wires
          );
          mistakes.push({
            eventKey: `IC_NOT_STRADDLING_TRENCH:${comp.id}:${posSig}`,
            code: "IC_NOT_STRADDLING_TRENCH",
            componentId: comp.id,
            componentName: compName,
            title: `${compName} Belum Melintasi Celah Tengah Breadboard`,
            reason:
              "IC DIP-14 harus menancap tepat melintasi celah pemisah tengah (trench). Jika tidak, kaki atas dan kaki bawah akan saling terhubung singkat atau mengambang.",
            howToFix: `Seret ${compName} ke tengah breadboard (orientasi mendatar 0°) agar deretan kaki atas masuk ke baris e dan kaki bawah masuk ke baris f.`,
            suggestedTarget: suggestion?.text,
            ghostTarget: suggestion?.ghostTarget,
            diagramKind: "ic-trench",
          });
          continue;
        }
      }

      // 3. Check floating / unseated pins (not seated in breadboard AND not wired directly)
      const unseatedUnwiredPins = def.pins.filter(
        (pin) =>
          !matchByPin.has(pin.id) &&
          !hasDirectWireToPin(comp.id, pin.id, project.wires)
      );
      if (unseatedUnwiredPins.length > 0) {
        const suggestion = computePlacementSuggestion(
          comp,
          project.components,
          project.wires
        );
        mistakes.push({
          eventKey: `COMPONENT_FLOATING:${comp.id}:${posSig}`,
          code: "COMPONENT_FLOATING",
          componentId: comp.id,
          componentName: compName,
          title: `${compName} Belum Menancap Penuh di Breadboard`,
          reason:
            matches.length === 0
              ? `${compName} berada di luar area lubang breadboard sehingga arus listrik tidak dapat mengalir melaluinya.`
              : `Sebagian kaki ${compName} (${unseatedUnwiredPins.map((p) => p.label).join(", ")}) tidak menancap di lubang breadboard maupun kabel.`,
          howToFix: `Seret ${compName} ke dalam area lubang utama breadboard (baris a–e atau f–j) hingga semua kakinya pas menancap pada lubang.`,
          suggestedTarget: suggestion?.text,
          ghostTarget: suggestion?.ghostTarget,
          diagramKind: "floating",
        });
        continue;
      }

      // 4. Check SAME_STRIP_SHORT (two distinct terminals seated on the same internal vertical strip!)
      const stripByPin = new Map<string, { netKey: string; holeId: string }>();
      for (const m of matches) {
        const bb = bbMap.get(m.breadboardId);
        const parsed = parseHoleId(m.holeId);
        if (!bb || !parsed) continue;
        const netKey = `${bb.id}:${getHoleNetKey(
          bb.type,
          parsed.row,
          parsed.col,
          Boolean(bb.props.splitPowerRail)
        )}`;
        stripByPin.set(m.pinId, { netKey, holeId: m.holeId });
      }

      let shortedPair: [string, string] | null = null;
      if (comp.type === "push-button") {
        // Side 1 (1a/1b) must not share a strip with Side 2 (2a/2b)
        const s1 = stripByPin.get("1a") ?? stripByPin.get("1b");
        const s2 = stripByPin.get("2a") ?? stripByPin.get("2b");
        if (s1 && s2 && s1.netKey === s2.netKey) {
          shortedPair = [s1.holeId, s2.holeId];
        }
      } else if (!comp.type.startsWith("ic-74ls")) {
        const seenNet = new Map<string, string>();
        for (const [, info] of stripByPin.entries()) {
          const prevHole = seenNet.get(info.netKey);
          if (prevHole) {
            shortedPair = [prevHole, info.holeId];
            break;
          }
          seenNet.set(info.netKey, info.holeId);
        }
      }

      if (shortedPair) {
        const suggestion = computePlacementSuggestion(
          comp,
          project.components,
          project.wires
        );
        mistakes.push({
          eventKey: `SAME_STRIP_SHORT:${comp.id}:${posSig}`,
          code: "SAME_STRIP_SHORT",
          componentId: comp.id,
          componentName: compName,
          title: `Kaki ${compName} Terhubung Singkat di Kolom yang Sama`,
          reason: `Kaki ${compName} menancap di lubang ${shortedPair[0]} dan ${shortedPair[1]} yang berada pada 1 jalur tembaga vertikal yang sama di breadboard, sehingga komponen langsung ter-bypass.`,
          howToFix: `Putar ${compName} (tekan tombol R) agar posisinya mendatar, lalu pasang kedua kakinya pada dua kolom breadboard yang berbeda.`,
          suggestedTarget: suggestion?.text,
          ghostTarget: suggestion?.ghostTarget,
          diagramKind: "same-strip",
        });
        continue;
      }

      // 5. Check overlapping pins on exact same hole
      for (const m of matches) {
        const holeKey = `${m.breadboardId}:${m.holeId}`;
        const prevOwner = occupiedHoleOwners.get(holeKey);
        if (prevOwner && prevOwner.id !== comp.id) {
          const suggestion = computePlacementSuggestion(
            comp,
            project.components,
            project.wires
          );
          mistakes.push({
            eventKey: `PIN_HOLE_OVERLAP:${comp.id}:${posSig}`,
            code: "PIN_HOLE_OVERLAP",
            componentId: comp.id,
            componentName: compName,
            title: `Kaki ${compName} Bertumpuk di Lubang ${m.holeId}`,
            reason: `Lubang ${m.holeId} sudah dipakai oleh ${prevOwner.label || prevOwner.type}. Di breadboard nyata, 1 lubang hanya untuk 1 kaki komponen.`,
            howToFix: `Geser ${compName} ke lubang lain pada kolom yang sama (mis. baris berbeda) atau kolom kosong di sebelahnya.`,
            suggestedTarget: suggestion?.text,
            ghostTarget: suggestion?.ghostTarget,
            diagramKind: "floating",
          });
          break;
        }
        occupiedHoleOwners.set(holeKey, comp);
      }
    }
  }

  // 6. Electrical placement diagnostics from MNA SafetyChecker
  for (const diag of simulation.diagnostics) {
    const comp = diag.componentId
      ? project.components.find((c) => c.id === diag.componentId)
      : undefined;
    const compName =
      comp?.label ||
      (comp ? COMPONENT_CATALOG[comp.type]?.name : undefined) ||
      "Rangkaian";
    const posSig = comp
      ? `${Math.round(comp.x)},${Math.round(comp.y)},${comp.rotation}`
      : `w${project.wires.length}`;

    if (diag.code === "LED_REVERSE_POLARITY") {
      let rotateGhost: PlacementGhostTarget | undefined;
      if (comp) {
        const def = COMPONENT_CATALOG[comp.type];
        if (def) {
          const flippedRot = ((comp.rotation + 180) % 360) as RotationDeg;
          const dim = getRotatedDimensions(def, flippedRot);
          const flippedComp: PlacedComponent = { ...comp, rotation: flippedRot };
          const pins: PlacementGhostPin[] = def.pins.map((pin) => {
            const wc = getPinWorldCoords(flippedComp, def, pin);
            const snap = snapWorldToBreadboardHole(wc.x, wc.y, breadboards, 6);
            return {
              pinId: pin.id,
              label: pin.label,
              worldX: snap ? snap.worldX : wc.x,
              worldY: snap ? snap.worldY : wc.y,
              holeId: snap?.hole.holeId,
            };
          });
          rotateGhost = {
            componentId: comp.id,
            componentType: comp.type,
            componentName: compName,
            x: comp.x,
            y: comp.y,
            width: dim.width,
            height: dim.height,
            rotation: flippedRot,
            fromCenterX: comp.x + dim.width / 2,
            fromCenterY: comp.y + dim.height / 2,
            pins,
            hintLabel: "Putar 180° (Tekan R 2×)",
            mode: "rotate",
          };
        }
      }

      mistakes.push({
        eventKey: `LED_REVERSE_POLARITY:${diag.componentId ?? "led"}:${posSig}`,
        code: "LED_REVERSE_POLARITY",
        componentId: diag.componentId,
        componentName: compName,
        title: `Polaritas ${compName} Terbalik`,
        reason:
          "Kaki Katoda (-) mendapatkan tegangan lebih tinggi daripada Anoda (+), sehingga arus terblokir dan LED tidak bisa menyala.",
        howToFix: `Klik ${compName} lalu tekan R dua kali (putar 180°), atau tukar kabelnya agar Anoda (+) mengarah ke sumber positif (+V / Resistor) dan Katoda (-) ke GND.`,
        ghostTarget: rotateGhost,
        diagramKind: "led-polarity",
      });
    } else if (diag.code === "SHORT_CIRCUIT") {
      const def = comp ? COMPONENT_CATALOG[comp.type] : undefined;
      const dim = comp && def ? getRotatedDimensions(def, comp.rotation) : null;
      mistakes.push({
        eventKey: `SHORT_CIRCUIT:${diag.componentId ?? "psu"}:w${project.wires.length}`,
        code: "SHORT_CIRCUIT",
        componentId: diag.componentId,
        componentName: compName,
        title: "Hubung Singkat (+V langsung ke GND)",
        reason:
          "Ada kabel atau komponen yang langsung menyambungkan kutub +V ke GND tanpa resistor/beban pembatas arus.",
        howToFix:
          "Aktifkan mode X-Ray di kanvas, temukan kabel yang menghubungkan rel merah (+V) langsung ke rel biru/hitam (GND), lalu hapus atau pindahkan agar melewati beban terlebih dahulu.",
        ghostTarget:
          comp && dim
            ? {
                componentId: comp.id,
                componentType: comp.type,
                componentName: compName,
                x: comp.x,
                y: comp.y,
                width: dim.width,
                height: dim.height,
                rotation: comp.rotation,
                fromCenterX: comp.x + dim.width / 2,
                fromCenterY: comp.y + dim.height / 2,
                pins: [],
                hintLabel: "Cek kabel +V langsung ke GND",
                mode: "rotate",
              }
            : undefined,
        diagramKind: "power-rail",
      });
    } else if (diag.code === "LED_OVERCURRENT") {
      const smallRes = project.components.find(
        (c) => c.type === "resistor" && (c.props.resistance ?? 0) < 150
      );
      let overcurrentGhost: PlacementGhostTarget | undefined;
      if (smallRes) {
        const rDef = COMPONENT_CATALOG.resistor;
        const rDim = getRotatedDimensions(rDef, smallRes.rotation);
        overcurrentGhost = {
          componentId: smallRes.id,
          componentType: "resistor",
          componentName: smallRes.label || "Resistor",
          x: smallRes.x,
          y: smallRes.y,
          width: rDim.width,
          height: rDim.height,
          rotation: smallRes.rotation,
          fromCenterX: smallRes.x + rDim.width / 2,
          fromCenterY: smallRes.y + rDim.height / 2,
          pins: [],
          hintLabel: "Klik R ini → ubah ke 220 Ω",
          mode: "rotate",
        };
      } else {
        const virtualRes: PlacedComponent = {
          id: "virtual-res-guide",
          type: "resistor",
          x: 0,
          y: 0,
          rotation: 0,
          label: "Resistor 220Ω",
          props: { resistance: 220 },
        };
        overcurrentGhost = computePlacementSuggestion(
          virtualRes,
          project.components,
          project.wires
        )?.ghostTarget;
      }

      mistakes.push({
        eventKey: `LED_OVERCURRENT:${diag.componentId ?? "led"}:${posSig}`,
        code: "LED_OVERCURRENT",
        componentId: diag.componentId,
        componentName: compName,
        title: `${compName} Kelebihan Arus (> 25 mA)`,
        reason:
          "Arus yang melewati LED melebihi batas aman 25 mA karena belum ada resistor pembatas atau nilai resistor terlalu kecil.",
        howToFix:
          "Pasang Resistor 220 Ω – 330 Ω secara seri sebelum/sesudah LED (atau klik Resistor yang ada lalu naikkan nilainya di panel properti).",
        ghostTarget: overcurrentGhost,
        diagramKind: "overcurrent",
      });
    } else if (diag.code === "TTL_PULLDOWN_TOO_HIGH") {
      const largeRes = project.components.find(
        (c) => c.type === "resistor" && (c.props.resistance ?? 0) >= 4700
      );
      const rDim = largeRes
        ? getRotatedDimensions(COMPONENT_CATALOG.resistor, largeRes.rotation)
        : null;
      mistakes.push({
        eventKey: `TTL_PULLDOWN_TOO_HIGH:${diag.componentId ?? "ic"}:w${project.wires.length}`,
        code: "TTL_PULLDOWN_TOO_HIGH",
        componentId: diag.componentId,
        componentName: compName,
        title: "Resistor Pull-down IC 74LS Terlalu Besar",
        reason:
          "Resistor pull-down ≥ 4.7 kΩ membuat tegangan input TTL tertahan di atas 0.8V sehingga tidak pernah terbaca LOW (0).",
        howToFix:
          "Klik resistor pull-down tersebut dan ubah nilainya menjadi 470 Ω atau 1 kΩ (≤ 1 kΩ).",
        ghostTarget:
          largeRes && rDim
            ? {
                componentId: largeRes.id,
                componentType: "resistor",
                componentName: largeRes.label || "Resistor",
                x: largeRes.x,
                y: largeRes.y,
                width: rDim.width,
                height: rDim.height,
                rotation: largeRes.rotation,
                fromCenterX: largeRes.x + rDim.width / 2,
                fromCenterY: largeRes.y + rDim.height / 2,
                pins: [],
                hintLabel: "Klik R ini → ubah ≤ 1 kΩ",
                mode: "rotate",
              }
            : undefined,
        diagramKind: "overcurrent",
      });
    }
  }

  return mistakes;
}
