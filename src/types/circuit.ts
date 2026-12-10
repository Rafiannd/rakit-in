export type ComponentCategory =
  | "breadboard"
  | "power"
  | "passive"
  | "io"
  | "active-ic"
  | "instrument";

export type ComponentType =
  | "breadboard-400"
  | "breadboard-830"
  | "battery-9v"
  | "battery-aa"
  | "dc-supply"
  | "resistor"
  | "potentiometer"
  | "push-button"
  | "slide-switch"
  | "led"
  | "buzzer"
  | "diode-1n4007"
  | "transistor-2n2222"
  | "ic-74ls08"
  | "ic-74ls32"
  | "ic-74ls04"
  | "ic-74ls86"
  | "avo-probe";

export type RotationDeg = 0 | 90 | 180 | 270;

export type LedColor = "merah" | "kuning" | "hijau";

export interface PinDefinition {
  id: string;
  label: string;
  description?: string;
  /** Local x coordinate relative to component top-left at rotation 0 */
  x: number;
  /** Local y coordinate relative to component top-left at rotation 0 */
  y: number;
  role?: "power" | "ground" | "input" | "output" | "passive" | "probe";
}

export interface ComponentDefinition {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  chapter: "Bab 1" | "Bab 2" | "Dasar" | "Alat";
  description: string;
  width: number;
  height: number;
  pins: PinDefinition[];
  defaultProps: ComponentProperties;
}

export interface ComponentProperties {
  /** Resistor or Potentiometer total value in Ohms */
  resistance?: number;
  /** Potentiometer wiper position 0..1 */
  wiper?: number;
  /** DC Supply output voltage (3.3..12V) or Battery nominal voltage */
  voltage?: number;
  /** Power supply ON/OFF switch */
  enabled?: boolean;
  /** Slide switch or latched push button state */
  isClosed?: boolean;
  /** Momentary push button active press */
  isPressed?: boolean;
  /** LED color */
  ledColor?: LedColor;
  /** Breadboard 830-pin column 30 split power rail simulation */
  splitPowerRail?: boolean;
}

export interface PlacedComponent {
  id: string;
  type: ComponentType;
  x: number;
  y: number;
  rotation: RotationDeg;
  label?: string;
  props: ComponentProperties;
}

export type WireAnchor =
  | {
      kind: "pin";
      componentId: string;
      pinId: string;
    }
  | {
      kind: "hole";
      breadboardId: string;
      holeId: string;
    };

export type WireRouteMode = "curved" | "orthogonal";

export interface Wire {
  id: string;
  from: WireAnchor;
  to: WireAnchor;
  color: string;
  label?: string;
  routeMode?: WireRouteMode;
}

export interface CircuitProject {
  id: string;
  name: string;
  description?: string;
  components: PlacedComponent[];
  wires: Wire[];
  updatedAt: number;
  version: 1;
}

export interface LearningProgress {
  id: string;
  completedExperiments: string[];
  totalSimulationsRun: number;
  safetyWarningsResolved: number;
  lastActivityAt: number;
}

export type AvometerMode = "VDC" | "mADC" | "OHM";

export type CurrentFlowMode = "conventional" | "electron";

export type SafetySeverity = "error" | "warning" | "info";

export interface SafetyDiagnostic {
  id: string;
  code:
    | "SHORT_CIRCUIT"
    | "LED_OVERCURRENT"
    | "LED_REVERSE_POLARITY"
    | "IC_POWER_MISSING"
    | "IC_VOLTAGE_INVALID"
    | "TTL_PULLDOWN_TOO_HIGH"
    | "AVO_PARALLEL_AMMETER"
    | "SPLIT_RAIL_GAP"
    | "RESISTOR_OVERHEAT"
    | "OSCILLATION";
  severity: SafetySeverity;
  title: string;
  message: string;
  componentId?: string;
}

export interface LedSimState {
  currentMa: number;
  forwardVoltage: number;
  reverseVoltage: number;
  brightness: number; // 0..1
  isBurned: boolean;
  isReversed: boolean;
}

export interface IcSimState {
  powered: boolean;
  vccVoltage: number | null;
  gndVoltage: number | null;
  pinStates: Record<string, 0 | 1 | null>;
  pinVoltages: Record<string, number>;
  warnings: string[];
}

export interface AvometerReading {
  mode: AvometerMode;
  displayValue: string;
  unit: string;
  status: "ok" | "overload" | "power-on-warning" | "disconnected";
  subLabel: string;
  redTargetLabel: string;
  blackTargetLabel: string;
  numericValue: number | null;
}

export interface WireFlowState {
  currentAmps: number;
  /** Positive means current flows from `from` -> `to`; negative means `to` -> `from` */
  direction: 1 | -1 | 0;
}

export interface SupplySimState {
  voltage: number;
  currentMa: number;
  powerMw: number;
  isOverloaded: boolean;
}

export interface ResistorSimState {
  voltageDrop: number;
  currentMa: number;
  powerWatts: number;
  isOverheated: boolean;
}

export interface SimulationResult {
  nodeVoltages: Record<string, number>;
  anchorToNode: Record<string, string>;
  stripToNode: Record<string, string>;
  ledStates: Record<string, LedSimState>;
  buzzerStates: Record<string, { active: boolean; voltage: number; currentMa: number }>;
  icStates: Record<string, IcSimState>;
  transistorStates: Record<string, { conducting: boolean; ibMa: number; icMa: number }>;
  supplyStates: Record<string, SupplySimState>;
  resistorStates: Record<string, ResistorSimState>;
  wireFlows: Record<string, WireFlowState>;
  activeSupplyOn: boolean;
  avometer: AvometerReading;
  diagnostics: SafetyDiagnostic[];
  solvedInMs: number;
}
