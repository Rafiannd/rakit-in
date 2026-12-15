import type {
  AvometerMode,
  CircuitProject,
  SimulationResult,
} from "@/types/circuit";
import type {
  LiveStepStatus,
  QuestDefinition,
  QuestValidationResult,
} from "@/types/quest";

const BLOCKING_SAFETY = new Set([
  "SHORT_CIRCUIT",
  "LED_OVERCURRENT",
  "LED_REVERSE_POLARITY",
  "RESISTOR_OVERHEAT",
  "AVO_PARALLEL_AMMETER",
]);

export function evaluateLiveQuestSteps(
  quest: QuestDefinition,
  project: CircuitProject,
  simulation: SimulationResult,
  avometerMode: AvometerMode,
  validationResult: QuestValidationResult | null,
  selectedComponentId: string | null
): LiveStepStatus[] {
  const hasResistor = project.components.some((c) => c.type === "resistor");
  const hasLed = project.components.some((c) => c.type === "led");
  const inputCount = project.components.filter(
    (c) => c.type === "slide-switch" || c.type === "push-button"
  ).length;
  const safetyClean = !simulation.diagnostics.some((d) =>
    BLOCKING_SAFETY.has(d.code)
  );
  const hasSafeLitLed = Object.values(simulation.ledStates).some(
    (st) => !st.isBurned && !st.isReversed && st.currentMa >= 3.0 && st.currentMa <= 25
  );
  const testPassed = Boolean(
    validationResult &&
      validationResult.questId === quest.id &&
      validationResult.passed
  );

  const checkDone = (stepId: string): boolean => {
    if (testPassed) return true;

    switch (quest.validatorType) {
      case "q1-1-led-aman":
        if (stepId === "place-parts") return hasResistor && hasLed;
        if (stepId === "wire-loop") return hasResistor && hasLed && safetyClean && hasSafeLitLed;
        return false;

      case "q1-2-saklar-kendali": {
        if (stepId === "place-parts") return inputCount >= 1 && hasResistor && hasLed;
        if (stepId === "wire-switch") return inputCount >= 1 && safetyClean && hasSafeLitLed;
        if (stepId === "measure-vdc") {
          return (
            avometerMode === "VDC" &&
            simulation.avometer.status === "ok" &&
            simulation.avometer.numericValue !== null &&
            Math.abs(simulation.avometer.numericValue) >= 1.5 &&
            Math.abs(simulation.avometer.numericValue) <= 5.5
          );
        }
        return false;
      }

      case "q1-3-debug-led": {
        const safeRes = project.components.some(
          (c) => c.type === "resistor" && (c.props.resistance ?? 0) >= 150
        );
        const selectedRes = project.components.some(
          (c) => c.id === selectedComponentId && c.type === "resistor"
        );
        if (stepId === "inspect-error") return selectedRes || safeRes;
        if (stepId === "fix-resistance") return safeRes && safetyClean && hasSafeLitLed;
        return false;
      }

      case "q1-4-potensiometer-buzzer": {
        const hasPot = project.components.some((c) => c.type === "potentiometer");
        const hasBuzzer = project.components.some((c) => c.type === "buzzer");
        const buzzerActive = Object.values(simulation.buzzerStates).some((b) => b.active);
        if (stepId === "place-parts") return hasPot && hasBuzzer;
        if (stepId === "wire-divider") return hasPot && hasBuzzer && safetyClean && buzzerActive;
        return false;
      }

      case "q2-1-gerbang-not":
      case "q2-2-gerbang-and":
      case "q2-3-gerbang-xor":
      case "q2-4-gerbang-or": {
        const requiredInputs = quest.validatorType === "q2-1-gerbang-not" ? 1 : 2;
        const icPowered = Object.values(simulation.icStates).some(
          (st) => st.powered
        );
        const noPulldownWarn = !simulation.diagnostics.some(
          (d) => d.code === "TTL_PULLDOWN_TOO_HIGH"
        );
        if (stepId === "ic-power") return icPowered;
        if (stepId === "ic-input" || stepId === "ic-inputs") {
          return icPowered && inputCount >= requiredInputs && noPulldownWarn;
        }
        return false;
      }

      case "q3-1-dioda-penyearah": {
        const hasDiode = project.components.some((c) => c.type === "diode-1n4007");
        if (stepId === "place-parts") return hasDiode && hasResistor && hasLed;
        if (stepId === "wire-diode") return hasDiode && hasResistor && hasLed && safetyClean && hasSafeLitLed;
        return false;
      }

      case "q3-2-transistor-saklar": {
        const hasNpn = project.components.some((c) => c.type === "transistor-2n2222");
        const npnActive = Object.values(simulation.transistorStates).some((t) => t.conducting);
        if (stepId === "place-parts") return hasNpn && inputCount >= 1 && hasResistor && hasLed;
        if (stepId === "wire-npn") return hasNpn && safetyClean && npnActive && hasSafeLitLed;
        return false;
      }

      case "q4-1-arduino-led": {
        if (stepId === "place-parts") return hasResistor && hasLed;
        if (stepId === "wire-arduino-led") return hasResistor && hasLed && safetyClean && hasSafeLitLed;
        return false;
      }

      case "q4-2-arduino-servo-pwm": {
        const servoSt = Object.values(simulation.servoStates ?? {})[0];
        if (stepId === "power-servo") return Boolean(servoSt?.powered);
        if (stepId === "wire-pwm") return Boolean(servoSt?.powered && servoSt.signalVoltage >= 0.5);
        return false;
      }

      case "q4-3-esp32-ldr-rgb": {
        const hasLdr = project.components.some((c) => c.type === "ldr");
        const hasRgb = project.components.some((c) => c.type === "rgb-led");
        const rgbSt = Object.values(simulation.rgbLedStates ?? {})[0];
        const rgbLit = Boolean(rgbSt && !rgbSt.isBurned && Math.max(rgbSt.rMa, rgbSt.gMa, rgbSt.bMa) >= 1.0);
        const espMcu = Object.values(simulation.mcuStates ?? {})[0];
        const adcActive = Boolean(
          espMcu && Object.values(espMcu.analogVoltages).some((v) => v >= 0.1)
        );
        if (stepId === "place-parts") return hasResistor && hasLdr && hasRgb;
        if (stepId === "wire-ldr-adc") return hasLdr && adcActive;
        if (stepId === "wire-rgb-gpio") return hasRgb && safetyClean && rgbLit;
        return false;
      }
    }
  };

  return quest.steps.map((step) => ({
    step,
    done: checkDone(step.id),
  }));
}
