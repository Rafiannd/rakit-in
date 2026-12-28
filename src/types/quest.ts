import type {
  CircuitProject,
  ComponentType,
  McuCodeMap,
  SafetyDiagnostic,
} from "@/types/circuit";

export type AppMode = "campaign" | "quest" | "free-lab";

export type QuestDifficulty = "Pemula" | "Menengah" | "Tantangan";

export type QuestValidatorType =
  | "q1-1-led-aman"
  | "q1-2-saklar-kendali"
  | "q1-3-debug-led"
  | "q1-4-potensiometer-buzzer"
  | "q2-1-gerbang-not"
  | "q2-2-gerbang-and"
  | "q2-3-gerbang-xor"
  | "q2-4-gerbang-or"
  | "q3-1-dioda-penyearah"
  | "q3-2-transistor-saklar"
  | "q4-1-arduino-led"
  | "q4-2-arduino-servo-pwm"
  | "q4-3-esp32-ldr-rgb";

export interface ChapterDefinition {
  id: "bab-1" | "bab-2" | "bab-3" | "bab-4";
  number: number;
  title: string;
  subtitle: string;
  description: string;
}

export interface QuestStep {
  id: string;
  title: string;
  actionHint: string;
}

export interface LiveStepStatus {
  step: QuestStep;
  done: boolean;
}

export interface QuestDefinition {
  id: string;
  chapterId: ChapterDefinition["id"];
  order: number;
  title: string;
  subtitle: string;
  difficulty: QuestDifficulty;
  estimatedMinutes: number;
  story: string;
  flowDiagram: string[];
  steps: QuestStep[];
  objectives: string[];
  concepts: string[];
  recommendedComponents: ComponentType[];
  validatorType: QuestValidatorType;
  /** Optional starter skeleton sketch for microcontroller quests (Bab 4) */
  starterMcuCode?: McuCodeMap;
  createStarterProject: () => CircuitProject;
}

export interface TestbenchCheckResult {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface TruthTableRowResult {
  inputs: number[];
  expectedOutput: 0 | 1;
  actualOutput: 0 | 1 | null;
  passed: boolean;
  detail: string;
}

export interface QuestValidationResult {
  questId: string;
  passed: boolean;
  scorePercent: number;
  checkedAt: number;
  checks: TestbenchCheckResult[];
  truthTableRows?: TruthTableRowResult[];
  measuredSummary: string;
}

export interface CbmConstraintHit {
  id: string;
  severity: "error" | "warning" | "info";
  title: string;
  explanation: string;
  socraticQuestion: string;
  hint: string;
  sourceCode?: SafetyDiagnostic["code"] | "TESTBENCH" | "TOPOLOGY";
}

export interface CbmDiagnosis {
  status: "healthy" | "needs-attention" | "incomplete";
  summary: string;
  hits: CbmConstraintHit[];
  nextSocraticPrompt: string;
}

export interface TutorMessage {
  id: string;
  role: "user" | "tutor";
  content: string;
  layer?: "cbm-offline" | "gemini-online" | "rag-guardrail";
  timestamp: number;
}

export type PlacementMistakeCode =
  | "SAME_STRIP_SHORT"
  | "IC_NOT_STRADDLING_TRENCH"
  | "COMPONENT_ON_POWER_RAIL"
  | "COMPONENT_FLOATING"
  | "PIN_HOLE_OVERLAP"
  | "LED_REVERSE_POLARITY"
  | "SHORT_CIRCUIT"
  | "LED_OVERCURRENT"
  | "RESISTOR_OVERHEAT"
  | "IC_VOLTAGE_INVALID"
  | "SUPPLY_VOLTAGE_MISMATCH"
  | "TTL_PULLDOWN_TOO_HIGH";

export interface PlacementAutoFixUpdate {
  componentId: string;
  propsPatch: Partial<import("@/types/circuit").ComponentProperties>;
}

export interface PlacementAutoFix {
  label: string;
  updates: PlacementAutoFixUpdate[];
}

export type PlacementDiagramKind =
  | "same-strip"
  | "ic-trench"
  | "floating"
  | "power-rail"
  | "led-polarity"
  | "overcurrent";

export interface PlacementGhostPin {
  pinId: string;
  label: string;
  worldX: number;
  worldY: number;
  holeId?: string;
}

export interface PlacementGhostTarget {
  componentId: string;
  componentType: ComponentType;
  componentName: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  fromCenterX: number;
  fromCenterY: number;
  pins: PlacementGhostPin[];
  hintLabel: string;
  mode: "move" | "rotate";
}

export interface PlacementMistake {
  /** Stable signature used to detect newly introduced mistakes without double counting */
  eventKey: string;
  code: PlacementMistakeCode;
  componentId?: string;
  componentName: string;
  title: string;
  reason: string;
  howToFix: string;
  suggestedTarget?: string;
  ghostTarget?: PlacementGhostTarget;
  diagramKind: PlacementDiagramKind;
  autoFix?: PlacementAutoFix;
}
