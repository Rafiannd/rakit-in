import { COMPONENT_CATALOG } from "@/data/componentCatalog";
import {
  computeSafeLedResistance,
  getActiveSupplyVoltage,
} from "@/engine/valueGuidance";
import {
  getHoleWorldCoords,
  getPinWorldCoords,
  getRotatedDimensions,
  getStripKeyForHole,
  isBreadboardType,
  snapWorldToBreadboardHole,
} from "@/lib/breadboardMath";
import { getComponentBreadboardPinMatches } from "@/lib/breadboardSeating";
import { formatOhms } from "@/lib/resistorColors";
import type {
  ComponentType,
  PlacedComponent,
  RotationDeg,
  Wire,
  WireAnchor,
} from "@/types/circuit";
import type { PlacementGhostPin, PlacementGhostTarget } from "@/types/quest";

export type GhostWireEndpoint =
  | { kind: "hole"; holeId: string }
  | { kind: "component-pin"; componentType: ComponentType; pinId: string };

export interface QuestGhostWireSpec {
  id: string;
  from: GhostWireEndpoint;
  to: GhostWireEndpoint;
  color: string;
  label: string;
  bowDown?: boolean;
  bowSlot?: 0 | 1;
  isProbe?: boolean;
}

export interface ResolvedGhostWire {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: string;
  label: string;
  bowDown: boolean;
  bowSlot: 0 | 1;
  isProbe: boolean;
  connected: boolean;
}

export interface QuestGhostItem {
  type: ComponentType;
  label: string;
  /** Canonical x relative to breadboard-400 at (288, 128) */
  x: number;
  /** Canonical y relative to breadboard-400 at (288, 128) */
  y: number;
  rotation: RotationDeg;
  hintText: string;
}

const CANONICAL_BB_X = 288;
const CANONICAL_BB_Y = 128;

export const QUEST_GHOST_BLUEPRINTS: Record<string, QuestGhostItem[]> = {
  "q1-1-led-aman": [
    {
      type: "resistor",
      label: "Resistor 220Ω",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Taruh Resistor di sini (e7–e11)",
    },
    {
      type: "led",
      label: "LED 5mm",
      x: 528,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED di sini (c15–c16)",
    },
  ],
  "q1-2-saklar-kendali": [
    {
      type: "slide-switch",
      label: "Saklar",
      x: 368,
      y: 192,
      rotation: 0,
      hintText: "Taruh Saklar di sini (c5–c7)",
    },
    {
      type: "resistor",
      label: "Resistor 220Ω",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Taruh Resistor di sini (e7–e11)",
    },
    {
      type: "led",
      label: "LED 5mm",
      x: 528,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED di sini (c15–c16)",
    },
  ],
  "q1-3-debug-led": [
    {
      type: "resistor",
      label: "Resistor ≥ 220Ω",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Klik R1 lalu ubah ke 220Ω",
    },
  ],
  "q1-4-potensiometer-buzzer": [
    {
      type: "potentiometer",
      label: "Potensiometer",
      x: 336,
      y: 192,
      rotation: 0,
      hintText: "Taruh Potensio 1kΩ di sini (d3–d5)",
    },
    {
      type: "buzzer",
      label: "Buzzer",
      x: 464,
      y: 192,
      rotation: 0,
      hintText: "Taruh Buzzer di sini (d11–d13)",
    },
  ],
  "q2-1-gerbang-not": [
    {
      type: "ic-74ls04",
      label: "IC 74LS04",
      x: 448,
      y: 240,
      rotation: 0,
      hintText: "IC 74LS04 (Pin 14=+5V, Pin 7=GND)",
    },
    {
      type: "push-button",
      label: "Tombol A",
      x: 336,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol A di sini",
    },
    {
      type: "resistor",
      label: "Pull-down ≤1kΩ",
      x: 384,
      y: 320,
      rotation: 0,
      hintText: "Pull-down ≤1kΩ (h6–h10)",
    },
    {
      type: "resistor",
      label: "R LED 220Ω",
      x: 576,
      y: 336,
      rotation: 0,
      hintText: "Resistor LED 220Ω",
    },
    {
      type: "led",
      label: "LED Output",
      x: 640,
      y: 288,
      rotation: 0,
      hintText: "Taruh LED Output di sini",
    },
  ],
  "q2-2-gerbang-and": [
    {
      type: "ic-74ls08",
      label: "IC 74LS08",
      x: 448,
      y: 240,
      rotation: 0,
      hintText: "IC 74LS08 (Pin 14=+5V, Pin 7=GND)",
    },
    {
      type: "push-button",
      label: "Tombol A",
      x: 336,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol A di sini",
    },
    {
      type: "push-button",
      label: "Tombol B",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol B di sini",
    },
    {
      type: "resistor",
      label: "Pull-down A ≤1kΩ",
      x: 384,
      y: 320,
      rotation: 0,
      hintText: "Pull-down A ≤1kΩ (h6–h10)",
    },
    {
      type: "resistor",
      label: "Pull-down B ≤1kΩ",
      x: 560,
      y: 320,
      rotation: 0,
      hintText: "Pull-down B ≤1kΩ (h17–h21)",
    },
    {
      type: "resistor",
      label: "R LED 220Ω",
      x: 656,
      y: 336,
      rotation: 0,
      hintText: "R LED 220Ω (i23–i27)",
    },
    {
      type: "led",
      label: "LED Output",
      x: 720,
      y: 288,
      rotation: 0,
      hintText: "LED Output (h27–h28)",
    },
  ],
  "q2-3-gerbang-xor": [
    {
      type: "ic-74ls86",
      label: "IC 74LS86",
      x: 448,
      y: 240,
      rotation: 0,
      hintText: "IC 74LS86 (Pin 14=+5V, Pin 7=GND)",
    },
    {
      type: "push-button",
      label: "Tombol A",
      x: 336,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol A di sini",
    },
    {
      type: "push-button",
      label: "Tombol B",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol B di sini",
    },
    {
      type: "resistor",
      label: "Pull-down A ≤1kΩ",
      x: 384,
      y: 320,
      rotation: 0,
      hintText: "Pull-down A ≤1kΩ (h6–h10)",
    },
    {
      type: "resistor",
      label: "Pull-down B ≤1kΩ",
      x: 560,
      y: 320,
      rotation: 0,
      hintText: "Pull-down B ≤1kΩ (h17–h21)",
    },
    {
      type: "resistor",
      label: "R LED 220Ω",
      x: 656,
      y: 336,
      rotation: 0,
      hintText: "R LED 220Ω (i23–i27)",
    },
    {
      type: "led",
      label: "LED Output",
      x: 720,
      y: 288,
      rotation: 0,
      hintText: "LED Output (h27–h28)",
    },
  ],
  "q2-4-gerbang-or": [
    {
      type: "ic-74ls32",
      label: "IC 74LS32",
      x: 448,
      y: 240,
      rotation: 0,
      hintText: "IC 74LS32 (Pin 14=+5V, Pin 7=GND)",
    },
    {
      type: "push-button",
      label: "Tombol A",
      x: 336,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol A di sini",
    },
    {
      type: "push-button",
      label: "Tombol B",
      x: 400,
      y: 240,
      rotation: 0,
      hintText: "Taruh Tombol B di sini",
    },
    {
      type: "resistor",
      label: "Pull-down A ≤1kΩ",
      x: 384,
      y: 320,
      rotation: 0,
      hintText: "Pull-down A ≤1kΩ (h6–h10)",
    },
    {
      type: "resistor",
      label: "Pull-down B ≤1kΩ",
      x: 560,
      y: 320,
      rotation: 0,
      hintText: "Pull-down B ≤1kΩ (h17–h21)",
    },
    {
      type: "resistor",
      label: "R LED 220Ω",
      x: 656,
      y: 336,
      rotation: 0,
      hintText: "R LED 220Ω (i23–i27)",
    },
    {
      type: "led",
      label: "LED Output",
      x: 720,
      y: 288,
      rotation: 0,
      hintText: "LED Output (h27–h28)",
    },
  ],
  "q3-1-dioda-penyearah": [
    {
      type: "diode-1n4007",
      label: "Dioda 1N4007",
      x: 352,
      y: 224,
      rotation: 0,
      hintText: "Taruh Dioda di sini (d4–d8)",
    },
    {
      type: "resistor",
      label: "Resistor 220Ω",
      x: 448,
      y: 240,
      rotation: 0,
      hintText: "Taruh Resistor di sini (e10–e14)",
    },
    {
      type: "led",
      label: "LED 5mm",
      x: 544,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED di sini (c16–c17)",
    },
  ],
  "q3-2-transistor-saklar": [
    {
      type: "slide-switch",
      label: "Saklar",
      x: 336,
      y: 192,
      rotation: 0,
      hintText: "Taruh Saklar di sini (c3–c5)",
    },
    {
      type: "resistor",
      label: "R Basis 1kΩ",
      x: 416,
      y: 240,
      rotation: 0,
      hintText: "Taruh R Basis di sini (e8–e12)",
    },
    {
      type: "transistor-2n2222",
      label: "NPN 2N2222",
      x: 496,
      y: 208,
      rotation: 0,
      hintText: "Taruh 2N2222 di sini (e13–e15)",
    },
    {
      type: "resistor",
      label: "R LED 220Ω",
      x: 560,
      y: 240,
      rotation: 0,
      hintText: "Taruh R LED di sini (e17–e21)",
    },
    {
      type: "led",
      label: "LED 5mm",
      x: 624,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED di sini (c21–c22)",
    },
  ],
  "q4-1-arduino-led": [
    {
      type: "resistor",
      label: "R 220Ω",
      x: 384,
      y: 224,
      rotation: 0,
      hintText: "Taruh Resistor 220Ω di sini (d6–d10)",
    },
    {
      type: "led",
      label: "LED 5mm",
      x: 448,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED di sini (c10–c11)",
    },
  ],
  "q4-2-arduino-servo-pwm": [],
  "q4-3-esp32-ldr-rgb": [
    {
      type: "resistor",
      label: "R Pembagi 10kΩ",
      x: 400,
      y: 224,
      rotation: 0,
      hintText: "Taruh R Pembagi 10kΩ di sini (d7–d11)",
    },
    {
      type: "ldr",
      label: "LDR",
      x: 464,
      y: 192,
      rotation: 0,
      hintText: "Taruh Sensor LDR di sini (c11–c13)",
    },
    {
      type: "resistor",
      label: "R RGB 220Ω",
      x: 608,
      y: 224,
      rotation: 0,
      hintText: "Taruh R RGB 220Ω di sini (d20–d24)",
    },
    {
      type: "rgb-led",
      label: "LED RGB",
      x: 672,
      y: 176,
      rotation: 0,
      hintText: "Taruh LED RGB di sini (c24–c27)",
    },
  ],
};

function createTwoInputIcGhostWires(): QuestGhostWireSpec[] {
  return [
    {
      id: "ic2-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "ic2-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "ic2-gnd-bridge",
      from: { kind: "hole", holeId: "tm4" },
      to: { kind: "hole", holeId: "bm4" },
      color: "#111827",
      label: "TM4 → BM4",
    },
    {
      id: "ic2-vcc",
      from: { kind: "hole", holeId: "tp10" },
      to: { kind: "hole", holeId: "a10" },
      color: "#EF4444",
      label: "VCC: TP10→A10",
    },
    {
      id: "ic2-gnd",
      from: { kind: "hole", holeId: "j16" },
      to: { kind: "hole", holeId: "bm16" },
      color: "#111827",
      label: "GND: J16→BM16",
    },
    {
      id: "ic2-btn-a-pwr",
      from: { kind: "hole", holeId: "tp3" },
      to: { kind: "hole", holeId: "a3" },
      color: "#EF4444",
      label: "TP3 → A3",
    },
    {
      id: "ic2-btn-b-pwr",
      from: { kind: "hole", holeId: "tp8" },
      to: { kind: "hole", holeId: "a7" },
      color: "#EF4444",
      label: "TP8 → A7",
    },
    {
      id: "ic2-in-a",
      from: { kind: "hole", holeId: "g5" },
      to: { kind: "hole", holeId: "g10" },
      color: "#3B82F6",
      label: "G5 → G10 (1A)",
    },
    {
      id: "ic2-pda-gnd",
      from: { kind: "hole", holeId: "j6" },
      to: { kind: "hole", holeId: "bm6" },
      color: "#111827",
      label: "J6 → BM6",
    },
    {
      id: "ic2-in-b",
      from: { kind: "hole", holeId: "g9" },
      to: { kind: "hole", holeId: "g11" },
      color: "#8B5CF6",
      label: "G9 → G11 (1B)",
    },
    {
      id: "ic2-in-b-pdb",
      from: { kind: "hole", holeId: "i11" },
      to: { kind: "hole", holeId: "i17" },
      color: "#8B5CF6",
      label: "I11 → I17",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "ic2-pdb-gnd",
      from: { kind: "hole", holeId: "j21" },
      to: { kind: "hole", holeId: "bm21" },
      color: "#111827",
      label: "J21 → BM21",
    },
    {
      id: "ic2-out-y",
      from: { kind: "hole", holeId: "g12" },
      to: { kind: "hole", holeId: "g23" },
      color: "#10B981",
      label: "G12 → G23 (1Y)",
    },
    {
      id: "ic2-led-gnd",
      from: { kind: "hole", holeId: "j28" },
      to: { kind: "hole", holeId: "bm28" },
      color: "#111827",
      label: "J28 → BM28",
    },
  ];
}

export const QUEST_GHOST_WIRES: Record<string, QuestGhostWireSpec[]> = {
  "q1-1-led-aman": [
    {
      id: "q11-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q11-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q11-rail-res",
      from: { kind: "hole", holeId: "tp6" },
      to: { kind: "hole", holeId: "a7" },
      color: "#EF4444",
      label: "TP6 → A7",
    },
    {
      id: "q11-res-led",
      from: { kind: "hole", holeId: "d11" },
      to: { kind: "hole", holeId: "d15" },
      color: "#F59E0B",
      label: "D11 → D15",
    },
    {
      id: "q11-led-gnd",
      from: { kind: "hole", holeId: "a16" },
      to: { kind: "hole", holeId: "tm16" },
      color: "#111827",
      label: "A16 → TM16",
    },
  ],
  "q1-2-saklar-kendali": [
    {
      id: "q12-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q12-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q12-rail-sw",
      from: { kind: "hole", holeId: "tp5" },
      to: { kind: "hole", holeId: "a5" },
      color: "#EF4444",
      label: "TP5 → A5",
    },
    {
      id: "q12-res-led",
      from: { kind: "hole", holeId: "d11" },
      to: { kind: "hole", holeId: "d15" },
      color: "#F59E0B",
      label: "D11 → D15",
    },
    {
      id: "q12-led-gnd",
      from: { kind: "hole", holeId: "a16" },
      to: { kind: "hole", holeId: "tm16" },
      color: "#111827",
      label: "A16 → TM16",
    },
    {
      id: "q12-avo-red",
      from: { kind: "component-pin", componentType: "avo-probe", pinId: "red" },
      to: { kind: "hole", holeId: "e15" },
      color: "#DC2626",
      label: "Probe+ → E15",
      bowDown: true,
      bowSlot: 0,
      isProbe: true,
    },
    {
      id: "q12-avo-black",
      from: { kind: "component-pin", componentType: "avo-probe", pinId: "black" },
      to: { kind: "hole", holeId: "e16" },
      color: "#1E293B",
      label: "Probe- → E16",
      bowDown: true,
      bowSlot: 1,
      isProbe: true,
    },
  ],
  "q1-3-debug-led": [
    {
      id: "q13-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q13-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q13-rail-sw",
      from: { kind: "hole", holeId: "tp5" },
      to: { kind: "hole", holeId: "a5" },
      color: "#EF4444",
      label: "TP5 → A5",
    },
    {
      id: "q13-res-led",
      from: { kind: "hole", holeId: "d11" },
      to: { kind: "hole", holeId: "d15" },
      color: "#F59E0B",
      label: "D11 → D15",
    },
    {
      id: "q13-led-gnd",
      from: { kind: "hole", holeId: "a16" },
      to: { kind: "hole", holeId: "tm16" },
      color: "#111827",
      label: "A16 → TM16",
    },
  ],
  "q1-4-potensiometer-buzzer": [
    {
      id: "q14-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q14-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q14-pot-gnd",
      from: { kind: "hole", holeId: "a3" },
      to: { kind: "hole", holeId: "tm3" },
      color: "#111827",
      label: "A3 → TM3",
    },
    {
      id: "q14-pot-vcc",
      from: { kind: "hole", holeId: "tp5" },
      to: { kind: "hole", holeId: "a5" },
      color: "#EF4444",
      label: "TP5 → A5",
    },
    {
      id: "q14-wiper-buz",
      from: { kind: "hole", holeId: "e4" },
      to: { kind: "hole", holeId: "e11" },
      color: "#F59E0B",
      label: "E4 → E11",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q14-buz-gnd",
      from: { kind: "hole", holeId: "a13" },
      to: { kind: "hole", holeId: "tm14" },
      color: "#111827",
      label: "A13 → TM14",
    },
  ],
  "q2-1-gerbang-not": [
    {
      id: "q21-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q21-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q21-gnd-bridge",
      from: { kind: "hole", holeId: "tm4" },
      to: { kind: "hole", holeId: "bm4" },
      color: "#111827",
      label: "TM4 → BM4",
    },
    {
      id: "q21-vcc",
      from: { kind: "hole", holeId: "tp10" },
      to: { kind: "hole", holeId: "a10" },
      color: "#EF4444",
      label: "VCC: TP10→A10",
    },
    {
      id: "q21-gnd",
      from: { kind: "hole", holeId: "j16" },
      to: { kind: "hole", holeId: "bm16" },
      color: "#111827",
      label: "GND: J16→BM16",
    },
    {
      id: "q21-btn-pwr",
      from: { kind: "hole", holeId: "tp3" },
      to: { kind: "hole", holeId: "a3" },
      color: "#EF4444",
      label: "TP3 → A3",
    },
    {
      id: "q21-in-a",
      from: { kind: "hole", holeId: "g5" },
      to: { kind: "hole", holeId: "g10" },
      color: "#3B82F6",
      label: "G5 → G10 (1A)",
    },
    {
      id: "q21-pd-gnd",
      from: { kind: "hole", holeId: "j6" },
      to: { kind: "hole", holeId: "bm6" },
      color: "#111827",
      label: "J6 → BM6",
    },
    {
      id: "q21-out-y",
      from: { kind: "hole", holeId: "g11" },
      to: { kind: "hole", holeId: "g18" },
      color: "#10B981",
      label: "G11 → G18 (1Y)",
    },
    {
      id: "q21-led-gnd",
      from: { kind: "hole", holeId: "j23" },
      to: { kind: "hole", holeId: "bm23" },
      color: "#111827",
      label: "J23 → BM23",
    },
  ],
  "q2-2-gerbang-and": createTwoInputIcGhostWires(),
  "q2-3-gerbang-xor": createTwoInputIcGhostWires(),
  "q2-4-gerbang-or": createTwoInputIcGhostWires(),
  "q3-1-dioda-penyearah": [
    {
      id: "q31-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q31-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q31-rail-diode",
      from: { kind: "hole", holeId: "tp4" },
      to: { kind: "hole", holeId: "a4" },
      color: "#EF4444",
      label: "TP4 → A4",
    },
    {
      id: "q31-diode-res",
      from: { kind: "hole", holeId: "b8" },
      to: { kind: "hole", holeId: "b10" },
      color: "#F59E0B",
      label: "B8 → B10",
    },
    {
      id: "q31-res-led",
      from: { kind: "hole", holeId: "d14" },
      to: { kind: "hole", holeId: "d16" },
      color: "#F59E0B",
      label: "D14 → D16",
    },
    {
      id: "q31-led-gnd",
      from: { kind: "hole", holeId: "a17" },
      to: { kind: "hole", holeId: "tm17" },
      color: "#111827",
      label: "A17 → TM17",
    },
  ],
  "q3-2-transistor-saklar": [
    {
      id: "q32-psu-pos",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "pos" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "+5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q32-psu-neg",
      from: { kind: "component-pin", componentType: "dc-supply", pinId: "neg" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q32-rail-sw",
      from: { kind: "hole", holeId: "tp3" },
      to: { kind: "hole", holeId: "a3" },
      color: "#EF4444",
      label: "TP3 → A3",
    },
    {
      id: "q32-sw-rbase",
      from: { kind: "hole", holeId: "b5" },
      to: { kind: "hole", holeId: "b8" },
      color: "#3B82F6",
      label: "B5 → B8",
    },
    {
      id: "q32-rbase-b",
      from: { kind: "hole", holeId: "d12" },
      to: { kind: "hole", holeId: "d14" },
      color: "#3B82F6",
      label: "D12 → D14 (B)",
    },
    {
      id: "q32-e-gnd",
      from: { kind: "hole", holeId: "a13" },
      to: { kind: "hole", holeId: "tm14" },
      color: "#111827",
      label: "A13 → TM14 (E)",
    },
    {
      id: "q32-rail-rled",
      from: { kind: "hole", holeId: "tp17" },
      to: { kind: "hole", holeId: "a17" },
      color: "#EF4444",
      label: "TP17 → A17",
    },
    {
      id: "q32-led-c",
      from: { kind: "hole", holeId: "b22" },
      to: { kind: "hole", holeId: "b15" },
      color: "#F59E0B",
      label: "B22 → B15 (C)",
    },
  ],
  "q4-1-arduino-led": [
    {
      id: "q41-d13-r",
      from: { kind: "component-pin", componentType: "arduino-uno", pinId: "d13" },
      to: { kind: "hole", holeId: "a6" },
      color: "#3B82F6",
      label: "D13 → A6",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q41-led-tm",
      from: { kind: "hole", holeId: "a11" },
      to: { kind: "hole", holeId: "tm11" },
      color: "#111827",
      label: "A11 → TM11",
    },
    {
      id: "q41-tm-gnd",
      from: { kind: "hole", holeId: "tm2" },
      to: { kind: "component-pin", componentType: "arduino-uno", pinId: "gnd" },
      color: "#111827",
      label: "TM2 → GND",
      bowDown: true,
      bowSlot: 1,
    },
  ],
  "q4-2-arduino-servo-pwm": [
    {
      id: "q42-5v-tp",
      from: { kind: "component-pin", componentType: "arduino-uno", pinId: "v5" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "5V → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q42-gnd-tm",
      from: { kind: "component-pin", componentType: "arduino-uno", pinId: "gnd" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q42-tp-servo",
      from: { kind: "hole", holeId: "tp5" },
      to: { kind: "component-pin", componentType: "servo-sg90", pinId: "vcc" },
      color: "#EF4444",
      label: "TP5 → Servo +5V",
    },
    {
      id: "q42-tm-servo",
      from: { kind: "hole", holeId: "tm5" },
      to: { kind: "component-pin", componentType: "servo-sg90", pinId: "gnd" },
      color: "#111827",
      label: "TM5 → Servo GND",
    },
    {
      id: "q42-d9-sig",
      from: { kind: "component-pin", componentType: "arduino-uno", pinId: "d9" },
      to: { kind: "component-pin", componentType: "servo-sg90", pinId: "sig" },
      color: "#F59E0B",
      label: "D9~ → Servo SIG",
      bowDown: true,
      bowSlot: 0,
    },
  ],
  "q4-3-esp32-ldr-rgb": [
    {
      id: "q43-3v3-tp",
      from: { kind: "component-pin", componentType: "esp32-devkit", pinId: "v33" },
      to: { kind: "hole", holeId: "tp2" },
      color: "#EF4444",
      label: "3V3 → TP2",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q43-gnd-tm",
      from: { kind: "component-pin", componentType: "esp32-devkit", pinId: "gnd" },
      to: { kind: "hole", holeId: "tm2" },
      color: "#111827",
      label: "GND → TM2",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q43-tp-ldr",
      from: { kind: "hole", holeId: "tp7" },
      to: { kind: "hole", holeId: "a7" },
      color: "#EF4444",
      label: "TP7 → A7",
    },
    {
      id: "q43-ldr-adc",
      from: { kind: "hole", holeId: "a11" },
      to: { kind: "component-pin", componentType: "esp32-devkit", pinId: "gpio32" },
      color: "#F59E0B",
      label: "A11 → D32 (ADC)",
      bowDown: true,
      bowSlot: 0,
    },
    {
      id: "q43-ldr-gnd",
      from: { kind: "hole", holeId: "a13" },
      to: { kind: "hole", holeId: "tm13" },
      color: "#111827",
      label: "A13 → TM13",
    },
    {
      id: "q43-d2-rgb",
      from: { kind: "component-pin", componentType: "esp32-devkit", pinId: "gpio2" },
      to: { kind: "hole", holeId: "a20" },
      color: "#10B981",
      label: "D2 → A20",
      bowDown: true,
      bowSlot: 1,
    },
    {
      id: "q43-rgb-gnd",
      from: { kind: "hole", holeId: "a25" },
      to: { kind: "hole", holeId: "tm25" },
      color: "#111827",
      label: "A25 → TM25",
    },
  ],
};

function normalizeWireComponentType(type: ComponentType): string {
  if (type === "dc-supply" || type === "battery-9v" || type === "battery-aa") {
    return "power-supply";
  }
  return type;
}

class LocalWireUf {
  private parent = new Map<string, string>();

  find(key: string): string {
    if (!this.parent.has(key)) {
      this.parent.set(key, key);
      return key;
    }
    let root = key;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = key;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(rb, ra);
    }
  }
}

function findMatchingComponent(
  components: PlacedComponent[],
  targetType: ComponentType
): PlacedComponent | undefined {
  const exact = components.find((c) => c.type === targetType);
  if (exact) return exact;
  if (targetType === "dc-supply") {
    return components.find(
      (c) => c.type === "battery-9v" || c.type === "battery-aa"
    );
  }
  return undefined;
}

/**
 * Resolves quest wire ghost guides aligned to the user's current breadboard and supplies/probes,
 * automatically marking each wire connected once user wires bridge those two nodes.
 */
export function resolveQuestBlueprintGhostWires(
  questId: string | null,
  components: PlacedComponent[],
  wires: Wire[]
): ResolvedGhostWire[] {
  if (!questId) return [];
  const specs = QUEST_GHOST_WIRES[questId];
  if (!specs) return [];

  const breadboards = components.filter((c) => isBreadboardType(c.type));
  const primaryBb = breadboards[0];
  if (!primaryBb) return [];

  const uf = new LocalWireUf();

  const resolvePinNetKey = (
    comp: PlacedComponent,
    pinId: string
  ): string => {
    const def = COMPONENT_CATALOG[comp.type];
    const pin = def?.pins.find((p) => p.id === pinId);
    if (def && pin && breadboards.length > 0) {
      const wc = getPinWorldCoords(comp, def, pin);
      const snap = snapWorldToBreadboardHole(wc.x, wc.y, breadboards, 10);
      if (snap) {
        const strip = getStripKeyForHole(snap.breadboard, snap.hole.holeId);
        if (strip) return strip;
      }
    }
    return `pin:${normalizeWireComponentType(comp.type)}:${pinId}`;
  };

  const wireAnchorToNetKey = (anchor: WireAnchor): string | null => {
    if (anchor.kind === "hole") {
      const bb = breadboards.find((b) => b.id === anchor.breadboardId);
      return bb ? getStripKeyForHole(bb, anchor.holeId) : null;
    }
    const comp = components.find((c) => c.id === anchor.componentId);
    if (!comp) return null;
    return resolvePinNetKey(comp, anchor.pinId);
  };

  // Mirror internal component pin continuity from netlistBuilder
  for (const comp of components) {
    if (comp.type === "arduino-uno" || comp.type === "esp32-devkit") {
      uf.union(resolvePinNetKey(comp, "gnd"), resolvePinNetKey(comp, "gnd_top"));
    } else if (comp.type === "push-button") {
      uf.union(resolvePinNetKey(comp, "1a"), resolvePinNetKey(comp, "1b"));
      uf.union(resolvePinNetKey(comp, "2a"), resolvePinNetKey(comp, "2b"));
    }
  }

  for (const w of wires) {
    const fromKey = wireAnchorToNetKey(w.from);
    const toKey = wireAnchorToNetKey(w.to);
    if (fromKey && toKey) {
      uf.union(fromKey, toKey);
    }
  }

  const resolveGhostEndpoint = (
    ep: GhostWireEndpoint
  ): { x: number; y: number; netKey: string | null } | null => {
    if (ep.kind === "hole") {
      const pos = getHoleWorldCoords(primaryBb, ep.holeId);
      if (!pos) return null;
      return {
        x: pos.x,
        y: pos.y,
        netKey: getStripKeyForHole(primaryBb, ep.holeId),
      };
    }
    const comp = findMatchingComponent(components, ep.componentType);
    if (!comp) return null;
    const def = COMPONENT_CATALOG[comp.type];
    const pin = def?.pins.find((p) => p.id === ep.pinId);
    if (!def || !pin) return null;
    const wc = getPinWorldCoords(comp, def, pin);
    return {
      x: wc.x,
      y: wc.y,
      netKey: resolvePinNetKey(comp, ep.pinId),
    };
  };

  const resolved: ResolvedGhostWire[] = [];
  for (const spec of specs) {
    const fromPos = resolveGhostEndpoint(spec.from);
    const toPos = resolveGhostEndpoint(spec.to);
    if (!fromPos || !toPos) continue;

    const connected = Boolean(
      fromPos.netKey &&
        toPos.netKey &&
        uf.find(fromPos.netKey) === uf.find(toPos.netKey)
    );

    resolved.push({
      id: spec.id,
      fromX: fromPos.x,
      fromY: fromPos.y,
      toX: toPos.x,
      toY: toPos.y,
      color: spec.color,
      label: spec.label,
      bowDown: Boolean(spec.bowDown),
      bowSlot: spec.bowSlot ?? 0,
      isProbe: Boolean(spec.isProbe),
      connected,
    });
  }

  return resolved;
}

/**
 * Resolves quest blueprint ghost targets aligned to the user's current breadboard
 * position, skipping items where the user has already seated that component at that spot.
 */
export function resolveQuestBlueprintGhosts(
  questId: string | null,
  components: PlacedComponent[]
): PlacementGhostTarget[] {
  if (!questId) return [];
  const items = QUEST_GHOST_BLUEPRINTS[questId];
  if (!items) return [];

  const breadboards = components.filter((c) => isBreadboardType(c.type));
  const primaryBb = breadboards[0];
  const dx = primaryBb ? primaryBb.x - CANONICAL_BB_X : 0;
  const dy = primaryBb ? primaryBb.y - CANONICAL_BB_Y : 0;

  const supplyVoltage = getActiveSupplyVoltage(components);
  const firstLed = components.find((c) => c.type === "led");
  const safeLedR = computeSafeLedResistance(
    supplyVoltage,
    firstLed?.props.ledColor
  );
  const safeLedRText = formatOhms(safeLedR);

  // Special handling for Quest 1.3 (debug resistor value): guide value adjustment on existing resistor
  if (questId === "q1-3-debug-led") {
    const res = components.find((c) => c.type === "resistor");
    if (!res || (res.props.resistance ?? 0) >= safeLedR) return [];
    const rDef = COMPONENT_CATALOG.resistor;
    const rDim = getRotatedDimensions(rDef, res.rotation);
    const rName = res.label || "R1";
    const pins: PlacementGhostPin[] = rDef.pins.map((pin) => {
      const wc = getPinWorldCoords(res, rDef, pin);
      const snap = snapWorldToBreadboardHole(wc.x, wc.y, breadboards, 8);
      return {
        pinId: pin.id,
        label: pin.label,
        worldX: snap ? snap.worldX : wc.x,
        worldY: snap ? snap.worldY : wc.y,
        holeId: snap?.hole.holeId,
      };
    });
    return [
      {
        componentId: res.id,
        componentType: "resistor",
        componentName: rName,
        x: res.x,
        y: res.y,
        width: rDim.width,
        height: rDim.height,
        rotation: res.rotation,
        fromCenterX: res.x + rDim.width / 2,
        fromCenterY: res.y + rDim.height / 2,
        pins,
        hintLabel: `Ubah ${rName} → ${safeLedRText} (${supplyVoltage}V)`,
        mode: "rotate",
      },
    ];
  }

  const normalizeSlotGroup = (type: ComponentType): string =>
    type === "slide-switch" || type === "push-button" ? "input-control" : type;

  // Track required slots vs user components per group so we NEVER suggest duplicate/extra components
  const requiredCountByGroup = new Map<string, number>();
  for (const item of items) {
    const grp = normalizeSlotGroup(item.type);
    requiredCountByGroup.set(grp, (requiredCountByGroup.get(grp) ?? 0) + 1);
  }
  const existingCountByGroup = new Map<string, number>();
  for (const c of components) {
    const grp = normalizeSlotGroup(c.type);
    existingCountByGroup.set(grp, (existingCountByGroup.get(grp) ?? 0) + 1);
  }

  const usedUserIds = new Set<string>();
  const matchedSlotIndices = new Set<number>();

  // Pass 1: match components already aligned on their canonical blueprint spot
  items.forEach((item, idx) => {
    const worldX = item.x + dx;
    const worldY = item.y + dy;
    const aligned = components.find(
      (c) =>
        !usedUserIds.has(c.id) &&
        c.type === item.type &&
        Math.abs(c.x - worldX) <= 14 &&
        Math.abs(c.y - worldY) <= 14 &&
        c.rotation === item.rotation
    );
    if (aligned) {
      usedUserIds.add(aligned.id);
      matchedSlotIndices.add(idx);
    }
  });

  // Pass 2: match already-seated breadboard components of same group (including switch <-> button)
  // so user-placed parts anywhere valid never spawn "add another" ghosts!
  items.forEach((item, idx) => {
    if (matchedSlotIndices.has(idx)) return;
    const targetGrp = normalizeSlotGroup(item.type);
    const seatedMatch = components.find((c) => {
      if (usedUserIds.has(c.id) || normalizeSlotGroup(c.type) !== targetGrp) {
        return false;
      }
      if (breadboards.length === 0) return true;
      return getComponentBreadboardPinMatches(c, breadboards, 10).length > 0;
    });
    if (seatedMatch) {
      usedUserIds.add(seatedMatch.id);
      matchedSlotIndices.add(idx);
    }
  });

  const targets: PlacementGhostTarget[] = [];

  items.forEach((item, idx) => {
    if (matchedSlotIndices.has(idx)) return;

    const targetGrp = normalizeSlotGroup(item.type);
    // Never prompt to add another component of this group if user already has >= blueprint quota on canvas
    const existingCount = existingCountByGroup.get(targetGrp) ?? 0;
    const requiredCount = requiredCountByGroup.get(targetGrp) ?? 0;
    const userComp = components.find(
      (c) => !usedUserIds.has(c.id) && normalizeSlotGroup(c.type) === targetGrp
    );
    if (existingCount >= requiredCount && !userComp) {
      return;
    }
    if (userComp) {
      usedUserIds.add(userComp.id);
    }

    const def = COMPONENT_CATALOG[item.type];
    if (!def) return;

    const worldX = item.x + dx;
    const worldY = item.y + dy;
    const dim = getRotatedDimensions(def, item.rotation);

    const ghostComp: PlacedComponent = {
      id: `bp-${questId}-${idx}`,
      type: item.type,
      x: worldX,
      y: worldY,
      rotation: item.rotation,
      label: item.label,
      props: {},
    };

    const pins: PlacementGhostPin[] = def.pins.map((pin) => {
      const wc = getPinWorldCoords(ghostComp, def, pin);
      const snap = snapWorldToBreadboardHole(wc.x, wc.y, breadboards, 8);
      return {
        pinId: pin.id,
        label: pin.label,
        worldX: snap ? snap.worldX : wc.x,
        worldY: snap ? snap.worldY : wc.y,
        holeId: snap?.hole.holeId,
      };
    });

    const userDef = userComp ? COMPONENT_CATALOG[userComp.type] : def;
    const userDim = userComp ? getRotatedDimensions(userDef, userComp.rotation) : dim;

    let dynamicHint = item.hintText;
    if (
      item.type === "resistor" &&
      (item.label.includes("220") || item.label.includes("R LED") || item.label.includes("R RGB"))
    ) {
      dynamicHint = `Taruh Resistor ${safeLedRText} (${supplyVoltage}V)`;
    }

    targets.push({
      componentId: `bp-${questId}-${idx}`,
      componentType: item.type,
      componentName: item.label,
      x: worldX,
      y: worldY,
      width: dim.width,
      height: dim.height,
      rotation: item.rotation,
      fromCenterX: userComp ? userComp.x + userDim.width / 2 : worldX + dim.width / 2,
      fromCenterY: userComp ? userComp.y + userDim.height / 2 : worldY + dim.height / 2,
      pins,
      hintLabel: dynamicHint,
      mode: "move",
    });
  });

  return targets;
}
