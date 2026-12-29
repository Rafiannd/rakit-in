export type ComponentCategory =
  | "breadboard"
  | "power"
  | "passive"
  | "io"
  | "active-ic"
  | "microcontroller"
  | "instrument";

export type ComponentType =
  | "breadboard-400"
  | "breadboard-830"
  | "battery-9v"
  | "battery-aa"
  | "dc-supply"
  | "resistor"
  | "potentiometer"
  | "ldr"
  | "capacitor"
  | "push-button"
  | "slide-switch"
  | "led"
  | "rgb-led"
  | "seven-segment"
  | "buzzer"
  | "servo-sg90"
  | "dc-motor"
  | "ultrasonic-hcsr04"
  | "diode-1n4007"
  | "transistor-2n2222"
  | "ic-74ls08"
  | "ic-74ls32"
  | "ic-74ls04"
  | "ic-74ls86"
  | "arduino-uno"
  | "esp32-devkit"
  | "avo-probe"
  | "oscilloscope";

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
  chapter: "Bab 1" | "Bab 2" | "Bab 3" | "Bab 4" | "Dasar" | "Alat";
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
  /** Independent multimeter dial mode per AVO PROBE instance */
  avometerMode?: AvometerMode;
  /** Capacitor value in microfarads (uF) */
  capacitanceUf?: number;
  /** LDR light intensity 0 (dark ~100kOhm) .. 1 (bright ~500Ohm) */
  lightLevel?: number;
  /** Ultrasonic HC-SR04 target distance in cm (2..400) */
  distanceCm?: number;
  /** Servo manual test angle override (0..180 deg) when SIG is unconnected */
  servoAngleOverride?: number;
  /** Digital GPIO output states per pin (true = HIGH) for Arduino/ESP32 */
  gpioOutputs?: Record<string, boolean>;
  /** Digital GPIO pin modes for Arduino/ESP32 */
  gpioModes?: Record<string, "OUTPUT" | "INPUT" | "INPUT_PULLUP">;
  /** Per-pin PWM duty cycle 0..1 for Arduino/ESP32 */
  pwmOutputs?: Record<string, number>;
  /** PWM duty cycle 0..1 for D9~ (Arduino) / GPIO18~ (ESP32) */
  pwmDuty?: number;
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

export interface WireWaypoint {
  x: number;
  y: number;
}

export interface Wire {
  id: string;
  from: WireAnchor;
  to: WireAnchor;
  color: string;
  label?: string;
  routeMode?: WireRouteMode;
  tidyLane?: number;
  /** Optional user-placed bend points in canvas world coordinates */
  waypoints?: WireWaypoint[];
}

export type NoteColor = "yellow" | "blue" | "green" | "red";

export interface CanvasNote {
  id: string;
  x: number;
  y: number;
  title?: string;
  text: string;
  color: NoteColor;
}

export type McuCodeMap = Partial<Record<"arduino-uno" | "esp32-devkit", string>>;

export interface CircuitProject {
  id: string;
  name: string;
  description?: string;
  components: PlacedComponent[];
  wires: Wire[];
  notes?: CanvasNote[];
  /** Per-project Arduino/ESP32 sketch source code bound to this circuit */
  mcuCodes?: McuCodeMap;
  updatedAt: number;
  version: 1;
}

export interface LearningProgress {
  id: string;
  completedExperiments: string[];
  questScores?: Record<string, number>;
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

export interface OscilloscopeReading {
  ch1Voltage: number | null;
  ch2Voltage: number | null;
  ch1Label: string;
  ch2Label: string;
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
  diodeCurrents?: Record<string, number>;
  buzzerStates: Record<string, { active: boolean; voltage: number; currentMa: number }>;
  icStates: Record<string, IcSimState>;
  transistorStates: Record<string, { conducting: boolean; ibMa: number; icMa: number }>;
  supplyStates: Record<string, SupplySimState>;
  resistorStates: Record<string, ResistorSimState>;
  wireFlows: Record<string, WireFlowState>;
  activeSupplyOn: boolean;
  avometer: AvometerReading;
  avometerStates: Record<string, AvometerReading>;
  oscilloscopeStates?: Record<string, OscilloscopeReading>;
  servoStates?: Record<
    string,
    { powered: boolean; angle: number; signalVoltage: number; supplyVoltage: number }
  >;
  rgbLedStates?: Record<
    string,
    { rMa: number; gMa: number; bMa: number; isBurned: boolean }
  >;
  motorStates?: Record<
    string,
    { voltage: number; currentMa: number; speed: number; direction: 1 | -1 | 0 }
  >;
  sevenSegStates?: Record<
    string,
    {
      segments: Record<"a" | "b" | "c" | "d" | "e" | "f" | "g", number>;
      anyBurned: boolean;
    }
  >;
  capacitorStates?: Record<string, { voltage: number; isReversed: boolean }>;
  mcuStates?: Record<
    string,
    {
      powered: boolean;
      logicVoltage: number;
      analogVoltages: Record<string, number>;
      pinVoltages: Record<string, number>;
    }
  >;
  diagnostics: SafetyDiagnostic[];
  solvedInMs: number;
}
