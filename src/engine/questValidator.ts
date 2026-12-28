import { MCU_BOARD_SPECS, type McuBoardType } from "@/engine/mcuBoardSpec";
import { verifySketch } from "@/engine/mcuCodeEngine";
import { simulateCircuit } from "@/engine/simulateCircuit";
import { isBreadboardType } from "@/lib/breadboardMath";
import { getComponentBreadboardPinMatches } from "@/lib/breadboardSeating";
import type {
  AvometerMode,
  CircuitProject,
  PlacedComponent,
  SimulationResult,
  Wire,
} from "@/types/circuit";
import type {
  QuestDefinition,
  QuestValidationResult,
  TestbenchCheckResult,
  TruthTableRowResult,
} from "@/types/quest";

function hasComponentConnections(
  comp: PlacedComponent,
  components: PlacedComponent[],
  wires: Wire[]
): boolean {
  const directWire = wires.some(
    (w) =>
      (w.from.kind === "pin" && w.from.componentId === comp.id) ||
      (w.to.kind === "pin" && w.to.componentId === comp.id)
  );
  if (directWire) return true;
  const breadboards = components.filter((c) => isBreadboardType(c.type));
  return getComponentBreadboardPinMatches(comp, breadboards, 10).length > 0;
}

const BLOCKING_SAFETY_CODES = new Set([
  "SHORT_CIRCUIT",
  "LED_OVERCURRENT",
  "LED_REVERSE_POLARITY",
  "RESISTOR_OVERHEAT",
  "AVO_PARALLEL_AMMETER",
]);

const IC_BLOCKING_CODES = new Set([
  "IC_POWER_MISSING",
  "IC_VOLTAGE_INVALID",
  "TTL_PULLDOWN_TOO_HIGH",
]);

function cloneComponentsWithInputStates(
  components: PlacedComponent[],
  inputIds: string[],
  states: boolean[]
): PlacedComponent[] {
  const stateMap = new Map<string, boolean>();
  inputIds.forEach((id, idx) => {
    if (idx < states.length) {
      stateMap.set(id, states[idx]);
    }
  });

  return components.map((comp) => {
    const nextProps = { ...comp.props };
    if (
      comp.type === "dc-supply" ||
      comp.type === "battery-9v" ||
      comp.type === "battery-aa"
    ) {
      nextProps.enabled = true;
    }
    if (stateMap.has(comp.id)) {
      const active = Boolean(stateMap.get(comp.id));
      if (comp.type === "slide-switch") {
        nextProps.isClosed = active;
      } else if (comp.type === "push-button") {
        nextProps.isClosed = active;
        nextProps.isPressed = active;
      }
    }
    return {
      ...comp,
      props: nextProps,
    };
  });
}

function getInputControls(project: CircuitProject): PlacedComponent[] {
  const controls = project.components.filter(
    (c) => c.type === "slide-switch" || c.type === "push-button"
  );
  const connected = controls.filter((c) =>
    hasComponentConnections(c, project.components, project.wires)
  );
  return connected.length > 0 ? connected : controls;
}

function getSafeLitLeds(
  sim: SimulationResult,
  minCurrentMa = 3.0
): { id: string; currentMa: number }[] {
  return Object.entries(sim.ledStates)
    .filter(
      ([, st]) =>
        !st.isBurned && !st.isReversed && st.currentMa >= minCurrentMa && st.currentMa <= 25
    )
    .map(([id, st]) => ({ id, currentMa: st.currentMa }));
}

function areAllLedsOff(sim: SimulationResult, maxOffMa = 0.25): boolean {
  const states = Object.values(sim.ledStates);
  if (states.length === 0) return false;
  return states.every((st) => st.currentMa <= maxOffMa);
}

function hasBlockingSafetyErrors(sim: SimulationResult): boolean {
  return sim.diagnostics.some((d) => BLOCKING_SAFETY_CODES.has(d.code));
}

function hasIcSafetyErrors(sim: SimulationResult): boolean {
  return sim.diagnostics.some((d) => IC_BLOCKING_CODES.has(d.code));
}

function computeScore(checks: TestbenchCheckResult[]): number {
  if (checks.length === 0) return 0;
  const passedCount = checks.filter((c) => c.passed).length;
  return Math.round((passedCount / checks.length) * 100);
}

function validateLedAman(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const enabledComps = cloneComponentsWithInputStates(project.components, [], []);
  const simOn = simulateCircuit(enabledComps, project.wires, avometerMode, true);
  const simOff = simulateCircuit(enabledComps, project.wires, avometerMode, false);

  const hasResistor = project.components.some(
    (c) =>
      c.type === "resistor" &&
      (c.props.resistance ?? 0) >= 100 &&
      hasComponentConnections(c, project.components, project.wires)
  );
  const litLeds = getSafeLitLeds(simOn, 3.0);
  const offWhenPowerOff = areAllLedsOff(simOff, 0.3);
  const safetyOk = !hasBlockingSafetyErrors(simOn);

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Tidak ada bahaya hubung singkat, polaritas terbalik, atau LED gosong",
      passed: safetyOk,
      detail: safetyOk
        ? "Safety Log bersih dari error kelistrikan."
        : simOn.diagnostics
            .filter((d) => BLOCKING_SAFETY_CODES.has(d.code))
            .map((d) => d.title)
            .join("; "),
    },
    {
      id: "resistor",
      label: "Memakai resistor pembatas arus (≥ 100 Ω) yang terhubung ke rangkaian",
      passed: hasResistor,
      detail: hasResistor
        ? "Resistor pembatas arus terdeteksi aktif."
        : "Pasang resistor pembatas (mis. 220 Ω) secara seri dengan LED.",
    },
    {
      id: "led-on",
      label: "Saat Daya ON, LED menyala aman (3–25 mA)",
      passed: litLeds.length > 0,
      detail:
        litLeds.length > 0
          ? `LED menyala normal pada arus ${litLeds[0].currentMa.toFixed(1)} mA.`
          : "LED belum menyala dengan arus aman saat daya ON.",
    },
    {
      id: "power-off",
      label: "Saat Daya OFF, LED ikut padam sepenuhnya",
      passed: litLeds.length > 0 && offWhenPowerOff,
      detail:
        litLeds.length === 0
          ? "Menunggu LED menyala terlebih dahulu saat daya ON."
          : offWhenPowerOff
            ? "LED padam sempurna ketika suplai utama dimatikan."
            : "LED masih teraliri arus saat suplai utama dimatikan.",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q1-1-led-aman",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      litLeds.length > 0
        ? `Arus LED terukur: ${litLeds[0].currentMa.toFixed(1)} mA`
        : "LED belum dialiri arus aman.",
  };
}

function validateSaklarKendali(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const controls = getInputControls(project);
  const hasLed = project.components.some((c) => c.type === "led");

  // If student placed multiple switches, test each connected switch to find one that truly controls the LED
  let activeControl = controls[0];
  let bestClosed = activeControl
    ? simulateCircuit(
        cloneComponentsWithInputStates(project.components, [activeControl.id], [true]),
        project.wires,
        avometerMode,
        true
      )
    : simulateCircuit(
        cloneComponentsWithInputStates(project.components, [], []),
        project.wires,
        avometerMode,
        true
      );
  let bestOpen = activeControl
    ? simulateCircuit(
        cloneComponentsWithInputStates(project.components, [activeControl.id], [false]),
        project.wires,
        avometerMode,
        true
      )
    : bestClosed;

  for (const ctrl of controls) {
    const sc = simulateCircuit(
      cloneComponentsWithInputStates(project.components, [ctrl.id], [true]),
      project.wires,
      avometerMode,
      true
    );
    const so = simulateCircuit(
      cloneComponentsWithInputStates(project.components, [ctrl.id], [false]),
      project.wires,
      avometerMode,
      true
    );
    if (getSafeLitLeds(sc, 3.0).length > 0 && areAllLedsOff(so, 0.3)) {
      activeControl = ctrl;
      bestClosed = sc;
      bestOpen = so;
      break;
    }
  }

  const simClosed = bestClosed;
  const simOpen = bestOpen;

  const safetyOk = !hasBlockingSafetyErrors(simClosed) && !hasBlockingSafetyErrors(simOpen);
  const litClosed = getSafeLitLeds(simClosed, 3.0);
  const offOpen = areAllLedsOff(simOpen, 0.3);
  const switchWorks = Boolean(activeControl) && litClosed.length > 0 && offOpen;

  const avoClosed = simClosed.avometer;
  const avoOk =
    avometerMode === "VDC" &&
    avoClosed.status === "ok" &&
    avoClosed.numericValue !== null &&
    Math.abs(avoClosed.numericValue) >= 1.5 &&
    Math.abs(avoClosed.numericValue) <= 5.5;

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Rangkaian aman tanpa short circuit atau LED gosong",
      passed: safetyOk,
      detail: safetyOk ? "Tidak ada bahaya terdeteksi." : "Perbaiki peringatan di Safety Log.",
    },
    {
      id: "parts",
      label: "Memiliki Saklar/Push Button dan LED yang terpasang",
      passed: Boolean(activeControl) && hasLed,
      detail:
        Boolean(activeControl) && hasLed
          ? `Kontrol "${activeControl?.label || "Saklar"}" & LED terdeteksi.`
          : "Tambahkan Saklar Geser (atau Push Button) dan LED ke papan.",
    },
    {
      id: "sweep",
      label: "Uji dinamis saklar: ON → LED menyala aman, OFF → LED padam",
      passed: switchWorks,
      detail: switchWorks
        ? `Saklar ON: ${litClosed[0].currentMa.toFixed(1)} mA; Saklar OFF: 0 mA.`
        : !activeControl
          ? "Belum ada saklar/tombol yang terhubung."
          : litClosed.length === 0
            ? "Saat saklar ditutup, LED belum menyala aman."
            : "Saat saklar dibuka, LED masih menyala (saklar tidak memutus jalur seri LED).",
    },
    {
      id: "avo",
      label: "Avometer di mode V DC dan mengukur tegangan rangkaian (1.5V – 5.5V)",
      passed: avoOk,
      detail: avoOk
        ? `Terbaca ${avoClosed.displayValue} ${avoClosed.unit} (${avoClosed.redTargetLabel} ↔ ${avoClosed.blackTargetLabel}).`
        : avometerMode !== "VDC"
          ? `Avometer masih di mode ${avometerMode}. Putar dial ke V DC.`
          : "Sambungkan probe Merah (+) dan Hitam (COM) ke titik bertegangan 1.5V–5.5V (mis. kaki LED atau +V terhadap GND).",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q1-2-saklar-kendali",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary: avoOk
      ? `V DC: ${avoClosed.displayValue} V • Arus ON: ${litClosed[0]?.currentMa.toFixed(1) ?? "0"} mA`
      : `Mode Avometer: ${avometerMode}`,
  };
}

function validateDebugLed(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const sim = simulateCircuit(project.components, project.wires, avometerMode, true);
  const safetyOk = !hasBlockingSafetyErrors(sim);
  const litLeds = getSafeLitLeds(sim, 3.0);
  const safeResistor = project.components.find(
    (c) =>
      c.type === "resistor" &&
      (c.props.resistance ?? 0) >= 150 &&
      hasComponentConnections(c, project.components, project.wires)
  );

  const checks: TestbenchCheckResult[] = [
    {
      id: "no-overcurrent",
      label: "Masalah LED Overcurrent dan Safety Log teratasi (0 error)",
      passed: safetyOk,
      detail: safetyOk
        ? "Safety Log bersih — LED tidak lagi kelebihan arus."
        : sim.diagnostics.map((d) => d.title).join("; "),
    },
    {
      id: "resistor-value",
      label: "Nilai resistor pembatas sudah dinaikkan ke batas aman (≥ 150 Ω)",
      passed: Boolean(safeResistor),
      detail: safeResistor
        ? `Resistor terdeteksi bernilai ${safeResistor.props.resistance ?? 0} Ω.`
        : "Klik resistor di kanvas dan ubah nilainya di panel properti menjadi minimal 150 Ω (mis. 220 Ω – 330 Ω).",
    },
    {
      id: "led-healthy",
      label: "LED menyala normal dalam rentang aman (3–25 mA)",
      passed: litLeds.length > 0,
      detail:
        litLeds.length > 0
          ? `LED menyala sehat pada arus ${litLeds[0].currentMa.toFixed(1)} mA.`
          : "Pastikan saklar dalam posisi tertutup (ON) dan catu daya aktif agar LED menyala.",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q1-3-debug-led",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      litLeds.length > 0
        ? `Arus LED kini aman: ${litLeds[0].currentMa.toFixed(1)} mA`
        : "Periksa arus LED & nilai resistor.",
  };
}

function validateLogicGateQuest(
  questId: string,
  icType: "ic-74ls04" | "ic-74ls08" | "ic-74ls32" | "ic-74ls86",
  inputCount: 1 | 2,
  expectedFn: (inputs: number[]) => 0 | 1,
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const baseSim = simulateCircuit(
    cloneComponentsWithInputStates(project.components, [], []),
    project.wires,
    avometerMode,
    true
  );

  const icComp = project.components.find((c) => c.type === icType);
  const icState = icComp ? baseSim.icStates[icComp.id] : undefined;
  const icPowered = Boolean(icState?.powered);
  const icSafetyOk = !hasBlockingSafetyErrors(baseSim) && !hasIcSafetyErrors(baseSim);

  const controls = getInputControls(project);
  const targetControls = controls.slice(0, inputCount);
  const hasInputs = targetControls.length >= inputCount;
  const hasLed = project.components.some((c) => c.type === "led");

  const combinations: number[][] =
    inputCount === 1
      ? [[0], [1]]
      : [
          [0, 0],
          [0, 1],
          [1, 0],
          [1, 1],
        ];

  const truthTableRows: TruthTableRowResult[] = combinations.map((combo) => {
    const expectedOutput = expectedFn(combo);
    if (!hasInputs || !hasLed || !icPowered) {
      return {
        inputs: combo,
        expectedOutput,
        actualOutput: null,
        passed: false,
        detail: "Rangkaian atau daya IC belum lengkap.",
      };
    }

    const sweptComps = cloneComponentsWithInputStates(
      project.components,
      targetControls.map((c) => c.id),
      combo.map((v) => v === 1)
    );
    const sweptSim = simulateCircuit(sweptComps, project.wires, avometerMode, true);
    const ledList = Object.values(sweptSim.ledStates);
    const maxMa = ledList.reduce((acc, s) => Math.max(acc, s.currentMa), 0);
    const anyBurned = ledList.some((s) => s.isBurned);

    // 74LS HIGH output drives ~3.6V through 100 Ohm -> LED current >= 0.8 mA (even for green Vf=3.0V)
    const actualOutput: 0 | 1 | null = anyBurned
      ? null
      : maxMa >= 0.8
        ? 1
        : maxMa <= 0.25
          ? 0
          : null;

    const rowPassed = actualOutput === expectedOutput && !hasIcSafetyErrors(sweptSim);

    return {
      inputs: combo,
      expectedOutput,
      actualOutput,
      passed: rowPassed,
      detail:
        actualOutput === null
          ? anyBurned
            ? "LED kelebihan arus (> 25 mA) — tambahkan resistor pembatas."
            : `Arus LED berada di zona ambigu (${maxMa.toFixed(2)} mA).`
          : `LED ${actualOutput === 1 ? "ON" : "OFF"} (${maxMa.toFixed(1)} mA)`,
    };
  });

  const allRowsPassed =
    truthTableRows.length > 0 && truthTableRows.every((r) => r.passed);

  const checks: TestbenchCheckResult[] = [
    {
      id: "ic-power",
      label: `IC ${icType.replace("ic-", "").toUpperCase()} mendapat VCC (+5V Pin 14) & GND (Pin 7)`,
      passed: icPowered,
      detail: icPowered
        ? `VCC = ${icState?.vccVoltage?.toFixed(2) ?? "5.00"}V, GND = ${icState?.gndVoltage?.toFixed(2) ?? "0.00"}V.`
        : icState?.warnings[0] ?? "Hubungkan Pin 14 ke +5V dan Pin 7 ke GND.",
    },
    {
      id: "safety-ttl",
      label: "Keamanan & pull-down TTL valid (≤ 1 kΩ, tanpa error Safety Log)",
      passed: icSafetyOk,
      detail: icSafetyOk
        ? "Semua level tegangan input/output TTL aman."
        : baseSim.diagnostics.map((d) => d.title).join("; "),
    },
    {
      id: "io-parts",
      label: `Memiliki ${inputCount} saklar/tombol input dan minimal 1 LED indikator output`,
      passed: hasInputs && hasLed,
      detail:
        hasInputs && hasLed
          ? `${targetControls.length} kontrol input & LED output siap diuji.`
          : `Tambahkan ${inputCount} Saklar/Push Button dan 1 LED + resistor ke breadboard.`,
    },
    {
      id: "truth-table",
      label: `Lolos semua ${truthTableRows.length} kombinasi Tabel Kebenaran`,
      passed: allRowsPassed,
      detail: allRowsPassed
        ? "Seluruh kombinasi input menghasilkan output LED yang sesuai!"
        : `${truthTableRows.filter((r) => r.passed).length}/${truthTableRows.length} baris tabel kebenaran sesuai.`,
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId,
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    truthTableRows,
    measuredSummary: allRowsPassed
      ? `Tabel Kebenaran ${truthTableRows.length}/${truthTableRows.length} Valid`
      : `Tabel Kebenaran: ${truthTableRows.filter((r) => r.passed).length}/${truthTableRows.length} cocok`,
  };
}

function validatePotensiometerBuzzer(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const pot = project.components.find(
    (c) =>
      c.type === "potentiometer" &&
      hasComponentConnections(c, project.components, project.wires)
  );
  const hasBuzzer = project.components.some(
    (c) =>
      c.type === "buzzer" &&
      hasComponentConnections(c, project.components, project.wires)
  );

  const sweepPot = (wiperVal: number) =>
    simulateCircuit(
      project.components.map((c) => ({
        ...c,
        props: {
          ...c.props,
          ...(c.type === "dc-supply" || c.type === "battery-9v"
            ? { enabled: true }
            : {}),
          ...(pot && c.id === pot.id ? { wiper: wiperVal } : {}),
        },
      })),
      project.wires,
      avometerMode,
      true
    );

  const simHigh = sweepPot(0.95);
  const simLow = sweepPot(0.05);

  const safetyOk =
    !hasBlockingSafetyErrors(simHigh) && !hasBlockingSafetyErrors(simLow);
  const buzzerHighActive = Object.values(simHigh.buzzerStates).some(
    (b) => b.active
  );
  const buzzerLowActive = Object.values(simLow.buzzerStates).some(
    (b) => b.active
  );
  // Accept either orientation (wiper 0.95 ON & 0.05 OFF, or reversed 0.05 ON & 0.95 OFF)
  const dividerWorks =
    Boolean(pot) && hasBuzzer && buzzerHighActive !== buzzerLowActive;

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Rangkaian bebas dari hubung singkat & error Safety Log",
      passed: safetyOk,
      detail: safetyOk
        ? "Safety Log bersih pada seluruh rentang putaran Potensiometer."
        : "Periksa jalur +V dan GND pada Potensiometer.",
    },
    {
      id: "parts",
      label: "Potensiometer dan Buzzer Aktif terpasang pada breadboard",
      passed: Boolean(pot) && hasBuzzer,
      detail:
        Boolean(pot) && hasBuzzer
          ? "Potensiometer dan Buzzer terdeteksi terhubung."
          : "Pasang Potensiometer dan Buzzer Aktif lalu hubungkan ke breadboard.",
    },
    {
      id: "pot-sweep",
      label: "Uji sweep Potensiometer: posisi rendah OFF, posisi tinggi Buzzer ON",
      passed: dividerWorks,
      detail: dividerWorks
        ? "Buzzer berhasil menyala dan mati mengikuti putaran Wiper Potensiometer!"
        : "Pastikan terminal 1 ke GND, terminal 3 ke +5V, dan kaki Wiper (tengah) menuju Buzzer (+).",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q1-4-potensiometer-buzzer",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary: dividerWorks
      ? "Pembagi tegangan Potensiometer → Buzzer berfungsi dinamis."
      : "Buzzer belum merespons perubahan Wiper Potensiometer.",
  };
}

function validateDiodaPenyearah(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const enabledComps = cloneComponentsWithInputStates(project.components, [], []);
  const simOn = simulateCircuit(enabledComps, project.wires, avometerMode, true);
  const simOff = simulateCircuit(enabledComps, project.wires, avometerMode, false);

  const diodes = project.components.filter(
    (c) =>
      c.type === "diode-1n4007" &&
      hasComponentConnections(c, project.components, project.wires)
  );
  const hasDiode = diodes.length > 0;
  const maxDiodeMa = diodes.reduce(
    (acc, d) => Math.max(acc, (simOn.diodeCurrents?.[d.id] ?? 0) * 1000),
    0
  );
  const diodeConducting = maxDiodeMa >= 0.5;
  const safetyOk = !hasBlockingSafetyErrors(simOn);
  const litLeds = getSafeLitLeds(simOn, 2.0);
  const offWhenPowerOff = areAllLedsOff(simOff, 0.3);

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Rangkaian aman tanpa short circuit atau LED gosong",
      passed: safetyOk,
      detail: safetyOk ? "Safety Log bersih." : "Periksa peringatan di Safety Log.",
    },
    {
      id: "diode",
      label: "Dioda 1N4007 terpasang dalam rangkaian",
      passed: hasDiode,
      detail: hasDiode
        ? "Dioda 1N4007 terdeteksi aktif."
        : "Tambahkan Dioda 1N4007 secara seri (A → K) dengan resistor dan LED.",
    },
    {
      id: "led-bias",
      label: "Arus mengalir dalam bias maju (LED menyala aman saat Daya ON)",
      passed: hasDiode && diodeConducting && litLeds.length > 0 && offWhenPowerOff,
      detail:
        diodeConducting && litLeds.length > 0
          ? `LED menyala aman pada ${litLeds[0].currentMa.toFixed(1)} mA melewati Dioda (${maxDiodeMa.toFixed(1)} mA).`
          : hasDiode && !diodeConducting
            ? "Dioda terpasang tetapi tidak dilewati arus maju — pastikan Dioda dipasang SERI (A → K) dengan LED."
            : "LED belum menyala — cek arah Anoda (A) ke Katoda (K) pada Dioda 1N4007.",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q3-1-dioda-penyearah",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      litLeds.length > 0
        ? `Bias maju aktif • Arus LED ${litLeds[0].currentMa.toFixed(1)} mA`
        : "Dioda belum menghantar arus ke LED.",
  };
}

function validateTransistorSaklar(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const npn = project.components.find(
    (c) =>
      c.type === "transistor-2n2222" &&
      hasComponentConnections(c, project.components, project.wires)
  );
  const controls = getInputControls(project);
  const ctrl = controls[0];

  const simOn = ctrl
    ? simulateCircuit(
        cloneComponentsWithInputStates(project.components, [ctrl.id], [true]),
        project.wires,
        avometerMode,
        true
      )
    : simulateCircuit(
        cloneComponentsWithInputStates(project.components, [], []),
        project.wires,
        avometerMode,
        true
      );
  const simOff = ctrl
    ? simulateCircuit(
        cloneComponentsWithInputStates(project.components, [ctrl.id], [false]),
        project.wires,
        avometerMode,
        true
      )
    : simOn;

  const safetyOk =
    !hasBlockingSafetyErrors(simOn) && !hasBlockingSafetyErrors(simOff);
  const npnOnConducting = npn ? Boolean(simOn.transistorStates[npn.id]?.conducting) : false;
  const npnOffConducting = npn ? Boolean(simOff.transistorStates[npn.id]?.conducting) : false;
  const litOn = getSafeLitLeds(simOn, 2.5);
  const offOff = areAllLedsOff(simOff, 0.3);
  const switchingOk =
    Boolean(npn) &&
    Boolean(ctrl) &&
    npnOnConducting &&
    !npnOffConducting &&
    litOn.length > 0 &&
    offOff;

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Tidak ada short circuit atau LED gosong",
      passed: safetyOk,
      detail: safetyOk ? "Safety Log bersih." : "Perbaiki error di Safety Log.",
    },
    {
      id: "npn-present",
      label: "Transistor NPN 2N2222 dan Saklar/Tombol terpasang",
      passed: Boolean(npn) && Boolean(ctrl),
      detail:
        Boolean(npn) && Boolean(ctrl)
          ? "Transistor 2N2222 & saklar input terdeteksi."
          : "Pasang Transistor 2N2222, Saklar/Tombol, Resistor, dan LED.",
    },
    {
      id: "npn-switch",
      label: "Switching Basis aktif: ON → NPN menghantar & LED ON, OFF → LED OFF",
      passed: switchingOk,
      detail: switchingOk
        ? `NPN aktif (Ic ≈ ${simOn.transistorStates[npn!.id]?.icMa.toFixed(1) ?? "0"} mA) dan LED padam saat OFF.`
        : "Pastikan Emitor (E) ke GND, LED+220Ω ke Kolektor (C), dan Saklar+1kΩ ke Basis (B).",
    },
  ];

  const passed = checks.every((c) => c.passed);
  return {
    questId: "q3-2-transistor-saklar",
    passed,
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary: switchingOk
      ? `Switching NPN 2N2222 berhasil (Ic ${simOn.transistorStates[npn!.id]?.icMa.toFixed(1) ?? "0"} mA)`
      : "Switching transistor belum aktif sepenuhnya.",
  };
}

export function validateQuestCircuit(
  quest: QuestDefinition,
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  switch (quest.validatorType) {
    case "q1-1-led-aman":
      return validateLedAman(project, avometerMode);
    case "q1-2-saklar-kendali":
      return validateSaklarKendali(project, avometerMode);
    case "q1-3-debug-led":
      return validateDebugLed(project, avometerMode);
    case "q1-4-potensiometer-buzzer":
      return validatePotensiometerBuzzer(project, avometerMode);
    case "q2-1-gerbang-not":
      return validateLogicGateQuest(
        quest.id,
        "ic-74ls04",
        1,
        (inputs) => (inputs[0] === 0 ? 1 : 0),
        project,
        avometerMode
      );
    case "q2-2-gerbang-and":
      return validateLogicGateQuest(
        quest.id,
        "ic-74ls08",
        2,
        (inputs) => (inputs[0] === 1 && inputs[1] === 1 ? 1 : 0),
        project,
        avometerMode
      );
    case "q2-3-gerbang-xor":
      return validateLogicGateQuest(
        quest.id,
        "ic-74ls86",
        2,
        (inputs) => (inputs[0] !== inputs[1] ? 1 : 0),
        project,
        avometerMode
      );
    case "q2-4-gerbang-or":
      return validateLogicGateQuest(
        quest.id,
        "ic-74ls32",
        2,
        (inputs) => (inputs[0] === 1 || inputs[1] === 1 ? 1 : 0),
        project,
        avometerMode
      );
    case "q3-1-dioda-penyearah":
      return validateDiodaPenyearah(project, avometerMode);
    case "q3-2-transistor-saklar":
      return validateTransistorSaklar(project, avometerMode);
    case "q4-1-arduino-led":
      return validateArduinoLed(project, avometerMode);
    case "q4-2-arduino-servo-pwm":
      return validateArduinoServoPwm(project, avometerMode);
    case "q4-3-esp32-ldr-rgb":
      return validateEsp32LdrRgb(project, avometerMode);
  }
}

function stripCppComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

function validateMissionSketch(
  board: McuBoardType,
  rawCode: string | undefined,
  opts: {
    label: string;
    requiredGroups: Array<{ patterns: RegExp[]; missingHint: string }>;
  }
): TestbenchCheckResult {
  const code = (rawCode ?? "").trim();
  const boardLabel =
    board === "esp32-devkit" ? "ESP32 DevKit V1" : "Arduino Uno R3";

  if (!code) {
    return {
      id: "mcu-code",
      label: opts.label,
      passed: false,
      detail: `Kode ${boardLabel} masih kosong. Buka Code Editor (.INO), lengkapi sketch misi, lalu uji lagi.`,
    };
  }

  const verify = verifySketch(code, board);
  if (!verify.ok) {
    const firstErr = verify.errors[0];
    return {
      id: "mcu-code",
      label: opts.label,
      passed: false,
      detail: firstErr
        ? `Kode ${boardLabel} masih memiliki error di Baris ${firstErr.line}: ${firstErr.message}`
        : `Kode ${boardLabel} belum lolos verifikasi sintaks/pin.`,
    };
  }

  const uncommented = stripCppComments(code);
  const missingHints: string[] = [];
  for (const group of opts.requiredGroups) {
    const ok = group.patterns.some((rx) => rx.test(uncommented));
    if (!ok) {
      missingHints.push(group.missingHint);
    }
  }

  if (missingHints.length > 0) {
    return {
      id: "mcu-code",
      label: opts.label,
      passed: false,
      detail: `Lengkapi kode di Code Editor (.INO): ${missingHints.join(" ")}`,
    };
  }

  return {
    id: "mcu-code",
    label: opts.label,
    passed: true,
    detail: `Kode ${boardLabel} lolos verifikasi sintaks & memanggil fungsi inti misi.`,
  };
}

function validateArduinoLed(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const uno = project.components.find((c) => c.type === "arduino-uno");
  const hasResistor = project.components.some(
    (c) =>
      c.type === "resistor" &&
      (c.props.resistance ?? 0) >= 100 &&
      hasComponentConnections(c, project.components, project.wires)
  );
  const digitalPins = MCU_BOARD_SPECS["arduino-uno"].pins
    .filter((p) => p.canOutput)
    .map((p) => p.pinId);

  const runWithPin = (pinId: string, high: boolean) =>
    simulateCircuit(
      project.components.map((c) => {
        if (c.id !== uno?.id) return c;
        const nextPwmOutputs = { ...(c.props.pwmOutputs ?? {}) };
        delete nextPwmOutputs[pinId];
        return {
          ...c,
          props: {
            ...c.props,
            enabled: true,
            gpioModes: {
              ...(c.props.gpioModes ?? {}),
              [pinId]: "OUTPUT" as const,
            },
            gpioOutputs: {
              ...(c.props.gpioOutputs ?? {}),
              [pinId]: high,
            },
            pwmOutputs: nextPwmOutputs,
            ...(pinId === "d9" ? { pwmDuty: high ? 1 : 0 } : {}),
          },
        };
      }),
      project.wires,
      avometerMode,
      true
    );

  let bestHigh = runWithPin("d13", true);
  let bestLow = runWithPin("d13", false);
  let matchedPin = "D13";

  if (uno) {
    for (const pin of digitalPins) {
      const sh = runWithPin(pin, true);
      const sl = runWithPin(pin, false);
      if (getSafeLitLeds(sh, 3.0).length > 0 && areAllLedsOff(sl, 0.3)) {
        bestHigh = sh;
        bestLow = sl;
        matchedPin = pin.toUpperCase();
        break;
      }
    }
  }

  const safetyOk =
    !hasBlockingSafetyErrors(bestHigh) && !hasBlockingSafetyErrors(bestLow);
  const litHigh = getSafeLitLeds(bestHigh, 3.0);
  const offLow = areAllLedsOff(bestLow, 0.3);

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Tidak ada bahaya hubung singkat, LED gosong, atau polaritas terbalik",
      passed: safetyOk,
      detail: safetyOk
        ? "Safety Log bersih pada kondisi GPIO HIGH & LOW."
        : bestHigh.diagnostics.map((d) => d.title).join("; "),
    },
    {
      id: "resistor",
      label: "Memakai resistor pembatas arus (≥ 100 Ω) secara seri dengan LED",
      passed: hasResistor,
      detail: hasResistor
        ? "Resistor pembatas arus terdeteksi aktif."
        : "Pasang resistor (mis. 220 Ω) seri dengan LED.",
    },
    {
      id: "gpio-high",
      label: "Saat pin GPIO Arduino HIGH (5V), LED menyala aman (3–25 mA)",
      passed: Boolean(uno) && litHigh.length > 0,
      detail:
        litHigh.length > 0
          ? `Pin ${matchedPin} HIGH menyalakan LED (${litHigh[0].currentMa.toFixed(1)} mA).`
          : "Hubungkan pin digital Arduino (mis. D13) → Resistor → LED → GND.",
    },
    {
      id: "gpio-low",
      label: "Saat pin GPIO Arduino LOW (0V), LED padam sepenuhnya",
      passed: Boolean(uno) && litHigh.length > 0 && offLow,
      detail:
        litHigh.length === 0
          ? "Menunggu LED terhubung ke pin digital Arduino."
          : offLow
            ? `LED padam sempurna saat pin ${matchedPin} diatur ke LOW.`
            : "LED masih menyala — pastikan Anoda terhubung ke GPIO (bukan 5V tetap).",
    },
    validateMissionSketch("arduino-uno", project.mcuCodes?.["arduino-uno"], {
      label: "Kode Arduino valid & mengendalikan output LED (pinMode + digitalWrite/analogWrite)",
      requiredGroups: [
        {
          patterns: [/\bpinMode\s*\(/],
          missingHint: "Tambahkan pinMode(pin, OUTPUT) di setup().",
        },
        {
          patterns: [/\bdigitalWrite\s*\(/, /\banalogWrite\s*\(/],
          missingHint: "Tambahkan digitalWrite(pin, HIGH/LOW) untuk menyalakan LED.",
        },
      ],
    }),
  ];

  return {
    questId: "q4-1-arduino-led",
    passed: checks.every((c) => c.passed),
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      litHigh.length > 0 && offLow
        ? `Pin ${matchedPin} mengendalikan LED aman (${litHigh[0].currentMa.toFixed(1)} mA)`
        : "Rangkaian LED GPIO Arduino belum lengkap.",
  };
}

function validateArduinoServoPwm(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const uno = project.components.find((c) => c.type === "arduino-uno");
  const servo = project.components.find((c) => c.type === "servo-sg90");

  const runPwm = (duty: number) =>
    simulateCircuit(
      project.components.map((c) => {
        if (c.id !== uno?.id) return c;
        const nextPwmOutputs = { ...(c.props.pwmOutputs ?? {}) };
        delete nextPwmOutputs.d9;
        return {
          ...c,
          props: {
            ...c.props,
            enabled: true,
            gpioModes: {
              ...(c.props.gpioModes ?? {}),
              d9: "OUTPUT" as const,
            },
            pwmOutputs: nextPwmOutputs,
            pwmDuty: duty,
          },
        };
      }),
      project.wires,
      avometerMode,
      true
    );

  const simLow = runPwm(0.2);
  const simHigh = runPwm(0.8);

  const servoLow = servo ? simLow.servoStates?.[servo.id] : undefined;
  const servoHigh = servo ? simHigh.servoStates?.[servo.id] : undefined;

  const safetyOk =
    !hasBlockingSafetyErrors(simLow) && !hasBlockingSafetyErrors(simHigh);
  const servoPowered = Boolean(servoLow?.powered && servoLow.supplyVoltage >= 4.0);
  const lowAngleOk = Boolean(
    servoPowered && servoLow && servoLow.angle >= 20 && servoLow.angle <= 55
  );
  const highAngleOk = Boolean(
    servoPowered && servoHigh && servoHigh.angle >= 125 && servoHigh.angle <= 165
  );

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Tidak ada error Safety Log saat Servo & Arduino bekerja",
      passed: safetyOk,
      detail: safetyOk
        ? "Catu daya 5V & sinyal PWM berjalan aman."
        : simHigh.diagnostics.map((d) => d.title).join("; "),
    },
    {
      id: "servo-power",
      label: "Servo SG90 menerima catu daya +5V & GND dari Arduino Uno R3",
      passed: servoPowered,
      detail: servoPowered
        ? `Tegangan suplai Servo terukur ${servoLow?.supplyVoltage.toFixed(2)} V.`
        : "Hubungkan pin 5V & GND Arduino Uno R3 ke pin +5V & GND Servo SG90.",
    },
    {
      id: "pwm-low",
      label: "Pada PWM D9~ = 20%, lengan Servo mengarah ke sudut rendah (~36°)",
      passed: lowAngleOk,
      detail: servoLow
        ? `Sudut pada PWM 20%: ${servoLow.angle}° (SIG ${servoLow.signalVoltage.toFixed(2)}V).`
        : "Sambungkan pin D9~ Arduino ke pin SIG Servo SG90.",
    },
    {
      id: "pwm-high",
      label: "Pada PWM D9~ = 80%, lengan Servo bergerak ke sudut tinggi (~144°)",
      passed: highAngleOk,
      detail: servoHigh
        ? `Sudut pada PWM 80%: ${servoHigh.angle}° (SIG ${servoHigh.signalVoltage.toFixed(2)}V).`
        : "Sambungkan pin D9~ Arduino ke pin SIG Servo SG90.",
    },
    validateMissionSketch("arduino-uno", project.mcuCodes?.["arduino-uno"], {
      label: "Kode Arduino valid & menggerakkan Servo (Servo.write atau analogWrite)",
      requiredGroups: [
        {
          patterns: [/\.\s*write\s*\(/, /\banalogWrite\s*\(/],
          missingHint:
            "Tambahkan perintah servoSaya.write(sudut) (dengan .attach(9)) atau analogWrite(9, nilai).",
        },
      ],
    }),
  ];

  return {
    questId: "q4-2-arduino-servo-pwm",
    passed: checks.every((c) => c.passed),
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      lowAngleOk && highAngleOk
        ? `Servo SG90 merespons PWM (${servoLow?.angle}° → ${servoHigh?.angle}°)`
        : "Kontrol PWM D9~ Servo SG90 belum merespons penuh.",
  };
}

function validateEsp32LdrRgb(
  project: CircuitProject,
  avometerMode: AvometerMode
): QuestValidationResult {
  const esp = project.components.find((c) => c.type === "esp32-devkit");
  const ldr = project.components.find((c) => c.type === "ldr");
  const rgb = project.components.find((c) => c.type === "rgb-led");

  const runScenario = (lightLevel: number, pinId: string, high: boolean) =>
    simulateCircuit(
      project.components.map((c) => {
        if (esp && c.id === esp.id) {
          const nextPwmOutputs = { ...(c.props.pwmOutputs ?? {}) };
          delete nextPwmOutputs[pinId];
          return {
            ...c,
            props: {
              ...c.props,
              enabled: true,
              gpioModes: {
                ...(c.props.gpioModes ?? {}),
                [pinId]: "OUTPUT" as const,
              },
              gpioOutputs: {
                ...(c.props.gpioOutputs ?? {}),
                [pinId]: high,
              },
              pwmOutputs: nextPwmOutputs,
              ...(pinId === "gpio18" ? { pwmDuty: high ? 1 : 0 } : {}),
            },
          };
        }
        if (ldr && c.id === ldr.id) {
          return { ...c, props: { ...c.props, lightLevel } };
        }
        return c;
      }),
      project.wires,
      avometerMode,
      true
    );

  const simDark = runScenario(0.0, "gpio2", true);
  const simBright = runScenario(1.0, "gpio2", true);
  const adcPins = ["gpio32", "gpio33", "gpio34"];
  let bestAdcPin = "D32";
  let maxAdcSwing = 0;
  for (const ap of adcPins) {
    const vd = esp ? (simDark.mcuStates?.[esp.id]?.analogVoltages[ap] ?? 0) : 0;
    const vb = esp ? (simBright.mcuStates?.[esp.id]?.analogVoltages[ap] ?? 0) : 0;
    const swing = Math.abs(vd - vb);
    if (swing > maxAdcSwing) {
      maxAdcSwing = swing;
      bestAdcPin = ap.replace("gpio", "D");
    }
  }
  const ldrAdcOk = Boolean(esp && ldr) && maxAdcSwing >= 1.2;

  const espDigitalPins = MCU_BOARD_SPECS["esp32-devkit"].pins
    .filter((p) => p.canOutput)
    .map((p) => p.pinId);

  const getRgbMaxMa = (sim: ReturnType<typeof simulateCircuit>) => {
    if (!rgb) return { maxMa: 0, burned: false };
    const st = sim.rgbLedStates?.[rgb.id];
    if (!st) return { maxMa: 0, burned: false };
    return {
      maxMa: Math.max(st.rMa, st.gMa, st.bMa),
      burned: st.isBurned,
    };
  };

  let rgbHighRes = getRgbMaxMa(simDark);
  let rgbLowRes = getRgbMaxMa(runScenario(0.5, "gpio2", false));
  let matchedRgbPin = "D2";
  let simHighChecked = simDark;
  let simLowChecked = runScenario(0.5, "gpio2", false);

  if (esp && rgb) {
    for (const gp of espDigitalPins) {
      const sh = runScenario(0.5, gp, true);
      const sl = runScenario(0.5, gp, false);
      const rh = getRgbMaxMa(sh);
      const rl = getRgbMaxMa(sl);
      if (!rh.burned && rh.maxMa >= 0.5 && rl.maxMa < 0.2) {
        rgbHighRes = rh;
        rgbLowRes = rl;
        matchedRgbPin = gp.replace("gpio", "D");
        simHighChecked = sh;
        simLowChecked = sl;
        break;
      }
    }
  }

  const safetyOk =
    !hasBlockingSafetyErrors(simHighChecked) &&
    !hasBlockingSafetyErrors(simLowChecked) &&
    !rgbHighRes.burned;
  const rgbOnOk = Boolean(esp && rgb) && !rgbHighRes.burned && rgbHighRes.maxMa >= 0.5;
  const rgbOffOk = rgbOnOk && rgbLowRes.maxMa < 0.2;

  const checks: TestbenchCheckResult[] = [
    {
      id: "safety",
      label: "Tidak ada bahaya hubung singkat atau LED RGB kelebihan arus",
      passed: safetyOk,
      detail: safetyOk
        ? "Safety Log bersih pada kondisi sensor gelap/terang & GPIO HIGH/LOW."
        : "Periksa resistor pembatas LED RGB & koneksi GND ESP32.",
    },
    {
      id: "ldr-adc",
      label: "Pembagi tegangan LDR menghasilkan perubahan ADC ≥ 1.2V (Gelap vs Terang)",
      passed: ldrAdcOk,
      detail: ldrAdcOk
        ? `Perubahan ADC ${bestAdcPin} terukur ${maxAdcSwing.toFixed(2)} V antara Gelap & Terang.`
        : "Rangkai 3V3 → Resistor 10kΩ → LDR → GND dan hubungkan titik tengahnya ke D32/D33/D34.",
    },
    {
      id: "rgb-high",
      label: "Saat GPIO ESP32 HIGH (3.3V), kanal LED RGB menyala aman",
      passed: rgbOnOk,
      detail: rgbOnOk
        ? `LED RGB menyala pada ${matchedRgbPin} (${rgbHighRes.maxMa.toFixed(1)} mA).`
        : "Hubungkan pin GPIO ESP32 (mis. D2) → Resistor 220Ω → R/G/B LED RGB dan GND ke rel negatif.",
    },
    {
      id: "rgb-low",
      label: "Saat GPIO ESP32 LOW (0V), LED RGB padam sepenuhnya",
      passed: rgbOffOk,
      detail: !rgbOnOk
        ? "Menunggu LED RGB menyala saat GPIO HIGH terlebih dahulu."
        : rgbOffOk
          ? `LED RGB padam sempurna saat ${matchedRgbPin} LOW.`
          : "LED RGB masih menyala saat GPIO LOW — cek jalur kabel RGB.",
    },
    validateMissionSketch("esp32-devkit", project.mcuCodes?.["esp32-devkit"], {
      label: "Kode ESP32 valid & membaca LDR (analogRead) serta mengendalikan LED RGB",
      requiredGroups: [
        {
          patterns: [/\banalogRead\s*\(/],
          missingHint: "Tambahkan analogRead(32/33/34) untuk membaca sensor LDR.",
        },
        {
          patterns: [/\bdigitalWrite\s*\(/, /\banalogWrite\s*\(/, /\bledcWrite\s*\(/],
          missingHint:
            "Tambahkan digitalWrite/analogWrite/ledcWrite untuk mengendalikan LED RGB.",
        },
      ],
    }),
  ];

  return {
    questId: "q4-3-esp32-ldr-rgb",
    passed: checks.every((c) => c.passed),
    scorePercent: computeScore(checks),
    checkedAt: Date.now(),
    checks,
    measuredSummary:
      ldrAdcOk && rgbOffOk
        ? `LDR ADC ${bestAdcPin} Δ${maxAdcSwing.toFixed(2)}V · RGB ${matchedRgbPin} OK`
        : "Rangkaian Sensor LDR / LED RGB ESP32 belum lengkap.",
  };
}
