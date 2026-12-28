import type { CircuitProject } from "@/types/circuit";
import type { ChapterDefinition, QuestDefinition } from "@/types/quest";

export const CHAPTERS: ChapterDefinition[] = [
  {
    id: "bab-1",
    number: 1,
    title: "Bab 1: Dasar Kelistrikan DC",
    subtitle: "Hukum Ohm, LED, Saklar & Avometer",
    description:
      "Belajar menyalakan LED dengan aman, memakai saklar, mengukur tegangan, dan memperbaiki komponen gosong.",
  },
  {
    id: "bab-2",
    number: 2,
    title: "Bab 2: Gerbang Logika Digital",
    subtitle: "IC NOT, AND, OR, dan XOR di Breadboard",
    description:
      "Rangkai gerbang logika nyata memakai IC 74LS dengan catu daya +5V (Pin 14), GND (Pin 7), dan pull-down ≤ 1 kΩ.",
  },
  {
    id: "bab-3",
    number: 3,
    title: "Bab 3: Semikonduktor & Saklar Aktif",
    subtitle: "Dioda 1N4007 & Transistor NPN 2N2222",
    description:
      "Pahami penyearahan arus satu arah memakai Dioda 1N4007 serta pengendalian beban dengan Transistor NPN 2N2222.",
  },
  {
    id: "bab-4",
    number: 4,
    title: "Bab 4: Mikrokontroler (Arduino & ESP32)",
    subtitle: "GPIO Arduino Uno R3, PWM Servo SG90 & Sensor LDR ESP32",
    description:
      "Kendalikan LED lewat GPIO digital Arduino Uno R3, gerakkan lengan Motor Servo SG90 memakai PWM D9~, serta baca sensor LDR dan nyalakan LED RGB di ESP32.",
  },
];

function createBaseWorkbench(
  id: string,
  name: string,
  description: string
): CircuitProject {
  return {
    id,
    name,
    description,
    version: 1,
    updatedAt: Date.now(),
    components: [
      {
        id: `${id}-bb`,
        type: "breadboard-400",
        x: 288,
        y: 128,
        rotation: 0,
        label: "Breadboard",
        props: {},
      },
      {
        id: `${id}-psu`,
        type: "dc-supply",
        x: 96,
        y: 128,
        rotation: 0,
        label: "Supply 5V",
        props: {
          voltage: 5,
          enabled: true,
        },
      },
      {
        id: `${id}-avo`,
        type: "avo-probe",
        x: 112,
        y: 264,
        rotation: 0,
        label: "AVOMETER",
        props: {},
      },
    ],
    wires: [],
  };
}

function createIcWorkbench(
  id: string,
  name: string,
  description: string,
  icType: "ic-74ls04" | "ic-74ls08" | "ic-74ls32" | "ic-74ls86",
  icLabel: string
): CircuitProject {
  const base = createBaseWorkbench(id, name, description);
  return {
    ...base,
    components: [
      ...base.components,
      {
        id: `${id}-ic`,
        type: icType,
        x: 448,
        y: 240,
        rotation: 0,
        label: icLabel,
        props: {},
      },
    ],
  };
}

function createArduinoWorkbench(
  id: string,
  name: string,
  description: string,
  withServo = false
): CircuitProject {
  return {
    id,
    name,
    description,
    version: 1,
    updatedAt: Date.now(),
    components: [
      {
        id: `${id}-bb`,
        type: "breadboard-400",
        x: 288,
        y: 128,
        rotation: 0,
        label: "Breadboard",
        props: {},
      },
      {
        id: `${id}-uno`,
        type: "arduino-uno",
        x: 288,
        y: 456,
        rotation: 0,
        label: "UNO R3",
        props: {
          enabled: true,
          gpioOutputs: {
            d13: true,
            d12: false,
            d11: false,
            d10: false,
            d8: false,
            d7: false,
            d6: false,
            d5: false,
            d3: false,
          },
          pwmDuty: 0.5,
        },
      },
      ...(withServo
        ? [
            {
              id: `${id}-servo`,
              type: "servo-sg90" as const,
              x: 64,
              y: 240,
              rotation: 0 as const,
              label: "Servo SG90",
              props: { servoAngleOverride: 90 },
            },
          ]
        : []),
      {
        id: `${id}-avo`,
        type: "avo-probe",
        x: 96,
        y: 368,
        rotation: 0,
        label: "AVOMETER",
        props: {},
      },
    ],
    wires: [],
  };
}

function createEsp32Workbench(
  id: string,
  name: string,
  description: string
): CircuitProject {
  return {
    id,
    name,
    description,
    version: 1,
    updatedAt: Date.now(),
    components: [
      {
        id: `${id}-bb`,
        type: "breadboard-400",
        x: 288,
        y: 128,
        rotation: 0,
        label: "Breadboard",
        props: {},
      },
      {
        id: `${id}-esp`,
        type: "esp32-devkit",
        x: 288,
        y: 456,
        rotation: 0,
        label: "ESP32",
        props: {
          enabled: true,
          gpioOutputs: {
            gpio2: true,
            gpio4: false,
            gpio5: false,
            gpio19: false,
            gpio21: false,
            gpio22: false,
            gpio23: false,
            gpio13: false,
            gpio14: false,
            gpio25: false,
            gpio26: false,
            gpio27: false,
          },
          pwmDuty: 0.5,
        },
      },
      {
        id: `${id}-avo`,
        type: "avo-probe",
        x: 96,
        y: 320,
        rotation: 0,
        label: "AVOMETER",
        props: {},
      },
    ],
    wires: [],
  };
}

const STARTER_CODE_Q4_1_UNO = `// Misi 4.1: Kontrol LED GPIO Arduino Uno R3
// Tugas: Atur pin LED sebagai OUTPUT, lalu nyalakan/kedipkan LED!
void setup() {
  // Contoh: pinMode(13, OUTPUT);
}

void loop() {
  // Contoh: digitalWrite(13, HIGH); delay(500);
}`;

const STARTER_CODE_Q4_2_UNO = `// Misi 4.2: Kendali Sudut Servo SG90 via PWM D9~
// Tugas: Gerakkan Servo di pin D9~ memakai Servo.h (.attach & .write) atau analogWrite(9, nilai)
#include <Servo.h>

Servo servoSaya;

void setup() {
  // Contoh: servoSaya.attach(9);
}

void loop() {
  // Contoh: servoSaya.write(36); delay(1000); servoSaya.write(144); delay(1000);
}`;

const STARTER_CODE_Q4_3_ESP32 = `// Misi 4.3: Sensor Cahaya LDR & LED RGB ESP32
// Tugas: Baca sensor LDR lewat analogRead(32/33/34), lalu kendalikan LED RGB lewat GPIO!
void setup() {
  // Contoh:
  // Serial.begin(115200);
  // pinMode(2, OUTPUT);
}

void loop() {
  // Contoh:
  // int cahaya = analogRead(32);
  // digitalWrite(2, cahaya < 2000 ? HIGH : LOW);
}`;

export const QUESTS: QuestDefinition[] = [
  {
    id: "q1-1-led-aman",
    chapterId: "bab-1",
    order: 1,
    title: "Menyalakan LED dengan Aman",
    subtitle: "Misi 1.1 • Hukum Ohm",
    difficulty: "Pemula",
    estimatedMinutes: 5,
    story: "Nyalakan LED 5mm dari sumber 5V memakai resistor pembatas agar arus tetap aman (di bawah 25 mA).",
    flowDiagram: ["+5V", "Resistor 220Ω", "LED (A → K)", "GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Resistor & LED",
        actionHint: "Klik tombol + pada Resistor dan LED 5mm di katalog kiri.",
      },
      {
        id: "wire-loop",
        title: "Sambungkan Jalur +5V hingga GND",
        actionHint: "Klik lubang/pin asal lalu klik tujuan: +5V → Resistor → Anoda (+) LED → Katoda (-) → GND.",
      },
      {
        id: "verify",
        title: "Uji Rangkaian",
        actionHint: "Jika LED sudah menyala hijau/merah tanpa peringatan, klik tombol Uji Rangkaian.",
      },
    ],
    objectives: [
      "Pasang Resistor (≥ 100 Ω) dan LED 5mm di breadboard.",
      "Hubungkan +5V → Resistor → Anoda (+) LED → Katoda (-) → GND.",
      "LED menyala aman (3–25 mA) tanpa error di Safety Log.",
    ],
    concepts: ["Hukum Ohm", "Polaritas LED"],
    recommendedComponents: ["resistor", "led"],
    validatorType: "q1-1-led-aman",
    createStarterProject: () =>
      createBaseWorkbench(
        "quest-q1-1-led-aman",
        "Quest 1.1: Menyalakan LED dengan Aman",
        "Tambahkan Resistor dan LED 5mm ke breadboard lalu sambungkan ke DC Supply 5V."
      ),
  },
  {
    id: "q1-2-saklar-kendali",
    chapterId: "bab-1",
    order: 2,
    title: "Kendali Saklar & Avometer",
    subtitle: "Misi 1.2 • Saklar Seri & V DC",
    difficulty: "Pemula",
    estimatedMinutes: 7,
    story: "Kendalikan nyala LED dengan saklar seri, lalu ukur tegangannya memakai Avometer mode V DC.",
    flowDiagram: ["+5V", "Saklar", "Resistor", "LED", "GND (+ Probe V DC)"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Saklar, Resistor & LED",
        actionHint: "Klik + pada Saklar Geser (atau Push Button), Resistor, dan LED 5mm di katalog kiri.",
      },
      {
        id: "wire-switch",
        title: "Rangkai Seri & Uji Nyala LED",
        actionHint: "Susun +5V → Saklar → Resistor → LED → GND agar saklar memutus-sambung LED.",
      },
      {
        id: "measure-vdc",
        title: "Ukur Tegangan dengan Avometer V DC",
        actionHint: "Pastikan Avometer di mode V DC, lalu tarik probe Merah (+) & Hitam (COM) ke dua kaki LED.",
      },
    ],
    objectives: [
      "Tambahkan Saklar Geser / Push Button secara seri dengan Resistor & LED.",
      "Saklar ON menyalakan LED; Saklar OFF memadamkan LED.",
      "Avometer di mode V DC membaca tegangan 1.5V – 5.5V.",
    ],
    concepts: ["Saklar Seri", "Pengukuran V DC"],
    recommendedComponents: ["slide-switch", "resistor", "led"],
    validatorType: "q1-2-saklar-kendali",
    createStarterProject: () =>
      createBaseWorkbench(
        "quest-q1-2-saklar-kendali",
        "Quest 1.2: Kendali Saklar & Ukur Tegangan",
        "Rangkai Saklar, Resistor, dan LED secara seri serta ukur tegangannya dengan Avometer V DC."
      ),
  },
  {
    id: "q1-3-debug-led",
    chapterId: "bab-1",
    order: 3,
    title: "Misi Detektif: LED Gosong!",
    subtitle: "Misi 1.3 • Perbaiki Overcurrent",
    difficulty: "Menengah",
    estimatedMinutes: 5,
    story: "Resistor 47 Ω di papan membuat arus LED melampaui 25 mA sehingga gosong. Perbaiki nilai hambatannya!",
    flowDiagram: ["Klik R1 (47Ω)", "Ubah ke ≥ 220Ω", "LED Aman (< 25 mA)"],
    steps: [
      {
        id: "inspect-error",
        title: "Klik Resistor R1 (47 Ω)",
        actionHint: "Klik komponen resistor di breadboard untuk membuka pengaturan nilainya di bagian atas kanvas.",
      },
      {
        id: "fix-resistance",
        title: "Naikkan Hambatan ke ≥ 150 Ω",
        actionHint: "Ubah nilai resistor menjadi 220 Ω atau 330 Ω agar arus LED turun ke kisaran aman.",
      },
      {
        id: "verify",
        title: "Uji Rangkaian",
        actionHint: "Pastikan Safety Log hijau (aman) dan LED menyala normal, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Atasi peringatan LED Overcurrent (> 25 mA).",
      "Naikkan nilai Resistor menjadi minimal 150 Ω (disarankan 220 Ω).",
      "LED menyala normal (3–25 mA) tanpa error.",
    ],
    concepts: ["Troubleshooting", "Batas Arus 25 mA"],
    recommendedComponents: ["resistor", "led"],
    validatorType: "q1-3-debug-led",
    createStarterProject: () => ({
      id: "quest-q1-3-debug-led",
      name: "Quest 1.3: Perbaiki LED Gosong",
      description:
        "Rangkaian rusak: resistor 47 Ω membuat arus LED terlalu tinggi. Perbaiki nilai hambatannya!",
      version: 1,
      updatedAt: Date.now(),
      components: [
        {
          id: "bb-debug",
          type: "breadboard-400",
          x: 288,
          y: 128,
          rotation: 0,
          label: "Breadboard",
          props: {},
        },
        {
          id: "psu-debug",
          type: "dc-supply",
          x: 96,
          y: 128,
          rotation: 0,
          label: "Supply 5V",
          props: { voltage: 5, enabled: true },
        },
        {
          id: "sw-debug",
          type: "slide-switch",
          x: 368,
          y: 192,
          rotation: 0,
          label: "Saklar",
          props: { isClosed: true },
        },
        {
          id: "res-debug",
          type: "resistor",
          x: 400,
          y: 240,
          rotation: 0,
          label: "R1 (47Ω)",
          props: { resistance: 47 },
        },
        {
          id: "led-debug",
          type: "led",
          x: 528,
          y: 176,
          rotation: 0,
          label: "LED Merah",
          props: { ledColor: "merah" },
        },
        {
          id: "avo-debug",
          type: "avo-probe",
          x: 112,
          y: 264,
          rotation: 0,
          label: "AVOMETER",
          props: {},
        },
      ],
      wires: [
        {
          id: "wd-psu-pos",
          color: "#EF4444",
          from: { kind: "pin", componentId: "psu-debug", pinId: "pos" },
          to: { kind: "hole", breadboardId: "bb-debug", holeId: "tp2" },
        },
        {
          id: "wd-psu-neg",
          color: "#111827",
          from: { kind: "pin", componentId: "psu-debug", pinId: "neg" },
          to: { kind: "hole", breadboardId: "bb-debug", holeId: "tm2" },
        },
        {
          id: "wd-rail-sw",
          color: "#EF4444",
          from: { kind: "hole", breadboardId: "bb-debug", holeId: "tp5" },
          to: { kind: "hole", breadboardId: "bb-debug", holeId: "a5" },
        },
        {
          id: "wd-res-led",
          color: "#F59E0B",
          from: { kind: "hole", breadboardId: "bb-debug", holeId: "d11" },
          to: { kind: "hole", breadboardId: "bb-debug", holeId: "d15" },
        },
        {
          id: "wd-led-gnd",
          color: "#111827",
          from: { kind: "hole", breadboardId: "bb-debug", holeId: "a16" },
          to: { kind: "hole", breadboardId: "bb-debug", holeId: "tm16" },
        },
      ],
    }),
  },
  {
    id: "q1-4-potensiometer-buzzer",
    chapterId: "bab-1",
    order: 4,
    title: "Pembagi Tegangan & Buzzer",
    subtitle: "Misi 1.4 • Potensiometer & Buzzer Aktif",
    difficulty: "Menengah",
    estimatedMinutes: 7,
    story: "Gunakan Potensiometer sebagai pembagi tegangan untuk menyalakan Buzzer Aktif saat tegangan ≥ 2.5V.",
    flowDiagram: ["+5V → Pot (3)", "Wiper (W) → Buzzer (+)", "Pot (1) & Buzzer (-) → GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Potensiometer & Buzzer",
        actionHint: "Klik + pada Potensiometer dan Buzzer Aktif di katalog kiri.",
      },
      {
        id: "wire-divider",
        title: "Rangkai Pembagi Tegangan ke Buzzer",
        actionHint: "Sambungkan terminal 1 ke GND, terminal 3 ke +5V, dan kaki tengah Wiper (W) ke Buzzer (+) lalu Buzzer (-) ke GND.",
      },
      {
        id: "verify",
        title: "Putar Knob & Uji Rangkaian",
        actionHint: "Klik Potensiometer lalu geser posisi Wiper hingga Buzzer aktif, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Pasang Potensiometer dan Buzzer Aktif di breadboard.",
      "Saat Wiper di posisi tinggi (≥ 80%), Buzzer aktif (≥ 2.5V).",
      "Saat Wiper di posisi rendah (≤ 10%), Buzzer mati (< 2.5V).",
    ],
    concepts: ["Pembagi Tegangan", "Buzzer Aktif"],
    recommendedComponents: ["potentiometer", "buzzer"],
    validatorType: "q1-4-potensiometer-buzzer",
    createStarterProject: () =>
      createBaseWorkbench(
        "quest-q1-4-potensiometer-buzzer",
        "Quest 1.4: Potensiometer & Buzzer",
        "Rangkai Potensiometer sebagai pembagi tegangan untuk mengendalikan Buzzer Aktif."
      ),
  },
  {
    id: "q2-1-gerbang-not",
    chapterId: "bab-2",
    order: 1,
    title: "Inverter Logika",
    subtitle: "Misi 2.1 • Gerbang NOT",
    difficulty: "Menengah",
    estimatedMinutes: 8,
    story: "Balikkan sinyal input dengan IC 74LS04: input LOW (0) menyalakan LED, input HIGH (1) memadamkan LED.",
    flowDiagram: ["Pin 14→+5V & Pin 7→GND", "Tombol + Pull-down ≤1kΩ → 1A", "1Y → R 220Ω → LED"],
    steps: [
      {
        id: "ic-power",
        title: "Beri Daya IC (Pin 14 & Pin 7)",
        actionHint: "Sambungkan Pin 14 (kiri atas IC) ke +5V dan Pin 7 (kanan bawah IC) ke GND.",
      },
      {
        id: "ic-input",
        title: "Pasang 1 Input + Pull-down ≤ 1 kΩ",
        actionHint: "Tambah 1 Tombol/Saklar ke pin input 1A dan pasang resistor 1 kΩ (atau 470 Ω) dari 1A ke GND.",
      },
      {
        id: "ic-output",
        title: "Pasang LED Output & Uji Tabel Kebenaran",
        actionHint: "Hubungkan pin output 1Y → Resistor 220 Ω → LED → GND, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Hubungkan Pin 14 (+5V) dan Pin 7 (GND) pada IC 74LS04.",
      "Pasang 1 input dengan pull-down ≤ 1 kΩ ke pin input gerbang.",
      "Lolos uji NOT: (0 → LED ON) dan (1 → LED OFF).",
    ],
    concepts: ["Gerbang NOT", "Pull-down ≤ 1 kΩ"],
    recommendedComponents: ["push-button", "slide-switch", "resistor", "led"],
    validatorType: "q2-1-gerbang-not",
    createStarterProject: () =>
      createIcWorkbench(
        "quest-q2-1-gerbang-not",
        "Quest 2.1: Inverter Logika (74LS04)",
        "Beri daya Pin 14 (+5V) & Pin 7 (GND) pada IC 74LS04 lalu rangkai input dan LED output.",
        "ic-74ls04",
        "74LS04"
      ),
  },
  {
    id: "q2-2-gerbang-and",
    chapterId: "bab-2",
    order: 2,
    title: "Sistem Keamanan Ganda",
    subtitle: "Misi 2.2 • Gerbang AND",
    difficulty: "Menengah",
    estimatedMinutes: 10,
    story: "LED indikator hanya boleh menyala jika KEDUA input (A dan B) sama-sama aktif (HIGH).",
    flowDiagram: ["Pin 14→+5V & Pin 7→GND", "Input A & B (Pull-down ≤1kΩ) → 1A, 1B", "1Y → R 220Ω → LED"],
    steps: [
      {
        id: "ic-power",
        title: "Beri Daya IC (Pin 14 & Pin 7)",
        actionHint: "Sambungkan Pin 14 (kiri atas IC) ke +5V dan Pin 7 (kanan bawah IC) ke GND.",
      },
      {
        id: "ic-inputs",
        title: "Pasang 2 Input + Pull-down ≤ 1 kΩ",
        actionHint: "Tambah 2 Tombol/Saklar ke pin 1A dan 1B, masing-masing dengan resistor ≤ 1 kΩ ke GND.",
      },
      {
        id: "ic-output",
        title: "Pasang LED Output & Uji 4 Kombinasi",
        actionHint: "Hubungkan pin 1Y → Resistor 220 Ω → LED → GND, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Beri daya +5V (Pin 14) dan GND (Pin 7) pada IC 74LS08.",
      "Pasang 2 input terpisah dengan pull-down ≤ 1 kΩ.",
      "Lolos uji AND: LED ON hanya saat (1, 1).",
    ],
    concepts: ["Gerbang AND", "Tabel Kebenaran"],
    recommendedComponents: ["push-button", "slide-switch", "resistor", "led"],
    validatorType: "q2-2-gerbang-and",
    createStarterProject: () =>
      createIcWorkbench(
        "quest-q2-2-gerbang-and",
        "Quest 2.2: Gerbang AND (74LS08)",
        "Rangkai dua input dengan pull-down ≤ 1 kΩ ke IC 74LS08 dan tampilkan output pada LED.",
        "ic-74ls08",
        "74LS08"
      ),
  },
  {
    id: "q2-3-gerbang-xor",
    chapterId: "bab-2",
    order: 3,
    title: "Detektor Perbedaan",
    subtitle: "Misi 2.3 • Gerbang XOR",
    difficulty: "Tantangan",
    estimatedMinutes: 10,
    story: "Buat LED menyala HANYA saat Input A dan Input B berbeda, lalu padam jika keduanya sama.",
    flowDiagram: ["Pin 14→+5V & Pin 7→GND", "Input A & B (Pull-down ≤1kΩ) → 1A, 1B", "1Y → R 220Ω → LED"],
    steps: [
      {
        id: "ic-power",
        title: "Beri Daya IC (Pin 14 & Pin 7)",
        actionHint: "Sambungkan Pin 14 (kiri atas IC) ke +5V dan Pin 7 (kanan bawah IC) ke GND.",
      },
      {
        id: "ic-inputs",
        title: "Pasang 2 Input + Pull-down ≤ 1 kΩ",
        actionHint: "Tambah 2 Tombol/Saklar ke pin 1A dan 1B, masing-masing dengan resistor ≤ 1 kΩ ke GND.",
      },
      {
        id: "ic-output",
        title: "Pasang LED Output & Uji 4 Kombinasi",
        actionHint: "Hubungkan pin 1Y → Resistor 220 Ω → LED → GND, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Beri daya +5V (Pin 14) dan GND (Pin 7) pada IC 74LS86.",
      "Pasang 2 input terpisah dengan pull-down ≤ 1 kΩ.",
      "Lolos uji XOR: LED ON hanya saat (0, 1) atau (1, 0).",
    ],
    concepts: ["Gerbang XOR", "Komparator Logika"],
    recommendedComponents: ["push-button", "slide-switch", "resistor", "led"],
    validatorType: "q2-3-gerbang-xor",
    createStarterProject: () =>
      createIcWorkbench(
        "quest-q2-3-gerbang-xor",
        "Quest 2.3: Gerbang XOR (74LS86)",
        "Rangkai dua input dengan pull-down ≤ 1 kΩ ke IC 74LS86 untuk mendeteksi perbedaan logika.",
        "ic-74ls86",
        "74LS86"
      ),
  },
  {
    id: "q2-4-gerbang-or",
    chapterId: "bab-2",
    order: 4,
    title: "Alarm 2 Sensor",
    subtitle: "Misi 2.4 • Gerbang OR",
    difficulty: "Menengah",
    estimatedMinutes: 9,
    story: "Buat alarm LED menyala jika SALAH SATU atau KEDUA sensor (Input A / B) aktif menggunakan IC 74LS32.",
    flowDiagram: ["Pin 14→+5V & Pin 7→GND", "Input A & B (Pull-down ≤1kΩ) → 1A, 1B", "1Y → R 220Ω → LED"],
    steps: [
      {
        id: "ic-power",
        title: "Beri Daya IC (Pin 14 & Pin 7)",
        actionHint: "Sambungkan Pin 14 (+5V) dan Pin 7 (GND) pada IC 74LS32.",
      },
      {
        id: "ic-inputs",
        title: "Pasang 2 Input + Pull-down ≤ 1 kΩ",
        actionHint: "Tambah 2 Tombol/Saklar ke pin 1A dan 1B dengan masing-masing resistor pull-down ≤ 1 kΩ ke GND.",
      },
      {
        id: "ic-output",
        title: "Pasang LED Output & Uji Tabel OR",
        actionHint: "Hubungkan pin 1Y → Resistor 220 Ω → LED → GND, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Beri daya +5V (Pin 14) dan GND (Pin 7) pada IC 74LS32.",
      "Pasang 2 input dengan pull-down ≤ 1 kΩ.",
      "Lolos uji OR: LED padam hanya saat (0, 0), menyala pada kombinasi lainnya.",
    ],
    concepts: ["Gerbang OR", "Sistem Alarm"],
    recommendedComponents: ["push-button", "slide-switch", "resistor", "led"],
    validatorType: "q2-4-gerbang-or",
    createStarterProject: () =>
      createIcWorkbench(
        "quest-q2-4-gerbang-or",
        "Quest 2.4: Gerbang OR (74LS32)",
        "Rangkai dua input dengan pull-down ≤ 1 kΩ ke IC 74LS32 agar LED menyala bila minimal satu input HIGH.",
        "ic-74ls32",
        "74LS32"
      ),
  },
  {
    id: "q3-1-dioda-penyearah",
    chapterId: "bab-3",
    order: 1,
    title: "Proteksi Satu Arah",
    subtitle: "Misi 3.1 • Bias Maju Dioda",
    difficulty: "Pemula",
    estimatedMinutes: 6,
    story: "Pasang Dioda 1N4007 seri dengan Resistor dan LED agar arus hanya mengalir satu arah (Anoda → Katoda).",
    flowDiagram: ["+5V", "Dioda 1N4007 (A → K)", "Resistor 220Ω", "LED", "GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Dioda 1N4007, Resistor & LED",
        actionHint: "Klik + pada Dioda 1N4007, Resistor, dan LED 5mm di katalog kiri.",
      },
      {
        id: "wire-diode",
        title: "Rangkai Seri Bias Maju (A → K)",
        actionHint: "Sambungkan +5V → Anoda (A) Dioda → Katoda (K, garis perak) → Resistor → LED → GND.",
      },
      {
        id: "verify",
        title: "Uji Rangkaian",
        actionHint: "Pastikan LED menyala aman (~10 mA) melewati Dioda, lalu klik Uji Rangkaian.",
      },
    ],
    objectives: [
      "Pasang Dioda 1N4007 dalam bias maju (A → K) secara seri dengan beban LED.",
      "LED menyala aman saat Daya ON dan padam saat Daya OFF.",
      "Nol error di Safety Log.",
    ],
    concepts: ["Dioda Bias Maju", "Drop Tegangan 0.7V"],
    recommendedComponents: ["diode-1n4007", "resistor", "led"],
    validatorType: "q3-1-dioda-penyearah",
    createStarterProject: () =>
      createBaseWorkbench(
        "quest-q3-1-dioda-penyearah",
        "Quest 3.1: Dioda Penyearah (1N4007)",
        "Pasang Dioda 1N4007 secara seri dengan Resistor dan LED untuk proteksi polaritas."
      ),
  },
  {
    id: "q3-2-transistor-saklar",
    chapterId: "bab-3",
    order: 2,
    title: "Saklar Transistor",
    subtitle: "Misi 3.2 • Switching NPN",
    difficulty: "Tantangan",
    estimatedMinutes: 10,
    story: "Kendalikan LED lewat arus kecil pada kaki Basis (B) Transistor NPN 2N2222 memakai saklar/tombol.",
    flowDiagram: ["Saklar → R_base 1kΩ → B", "+5V → R 220Ω → LED → C", "E → GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah 2N2222, Saklar, 2 Resistor & LED",
        actionHint: "Pasang Transistor 2N2222, Saklar/Tombol, Resistor Basis (1 kΩ), Resistor LED (220 Ω), dan LED.",
      },
      {
        id: "wire-npn",
        title: "Hubungkan Basis, Kolektor & Emitor",
        actionHint: "Emitor (E) ke GND, LED+220Ω dari +5V ke Kolektor (C), dan Saklar+1kΩ dari +5V ke Basis (B).",
      },
      {
        id: "verify",
        title: "Uji Switching Transistor",
        actionHint: "Saat Saklar ON, Transistor menghantar dan LED menyala; saat OFF, LED padam. Klik Uji Rangkaian!",
      },
    ],
    objectives: [
      "Gunakan Transistor NPN 2N2222 dengan Emitter (E) ke GND.",
      "Saklar mengendalikan arus Basis (B) melalui resistor pembatas.",
      "Saat Saklar ON → Transistor aktif & LED menyala; saat OFF → LED padam.",
    ],
    concepts: ["Transistor NPN", "Saklar Elektronik"],
    recommendedComponents: ["transistor-2n2222", "slide-switch", "resistor", "led"],
    validatorType: "q3-2-transistor-saklar",
    createStarterProject: () =>
      createBaseWorkbench(
        "quest-q3-2-transistor-saklar",
        "Quest 3.2: Saklar Transistor NPN (2N2222)",
        "Kendalikan beban LED pada Kolektor menggunakan sinyal Basis pada Transistor 2N2222."
      ),
  },
  {
    id: "q4-1-arduino-led",
    chapterId: "bab-4",
    order: 1,
    title: "Kontrol LED GPIO Arduino Uno R3",
    subtitle: "Misi 4.1 • Digital Output Pin D13",
    difficulty: "Pemula",
    estimatedMinutes: 6,
    story: "Gunakan pin GPIO digital Arduino Uno R3 (mis. D13) untuk menyalakan dan memadamkan LED 5mm secara aman lewat resistor pembatas.",
    flowDiagram: ["Arduino D13 → R 220Ω → LED (A → K) → GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Resistor & LED",
        actionHint: "Ambil Resistor (220 Ω) dan LED 5mm lalu tancapkan ke breadboard.",
      },
      {
        id: "wire-arduino-led",
        title: "Hubungkan GPIO Arduino ke LED & GND",
        actionHint: "Tarik kabel dari pin D13 (atau pin D3–D12) Arduino ke Resistor → LED → GND Arduino.",
      },
      {
        id: "write-code",
        title: "Lengkapi Kode LED di Code Editor (.INO)",
        actionHint: "Buka Code Editor, atur pinMode(..., OUTPUT) dan nyalakan LED dengan digitalWrite(...).",
      },
      {
        id: "verify",
        title: "Uji Rangkaian & Kode Arduino",
        actionHint: "Klik Uji Rangkaian untuk memverifikasi rangkaian LED & validitas kode Arduino.",
      },
    ],
    objectives: [
      "Pasang Resistor pembatas arus (≥ 100 Ω) seri dengan LED 5mm.",
      "Hubungkan output GPIO Arduino Uno R3 (mis. D13) ke rangkaian LED dan kembalikan Katoda ke GND.",
      "LED menyala aman (3–25 mA) saat pin HIGH dan padam saat pin LOW.",
      "Tulis kode Arduino valid di Code Editor yang mengatur pinMode(..., OUTPUT) dan digitalWrite(...).",
    ],
    concepts: ["Arduino Uno R3", "GPIO Digital Output", "Hukum Ohm"],
    recommendedComponents: ["resistor", "led"],
    validatorType: "q4-1-arduino-led",
    starterMcuCode: { "arduino-uno": STARTER_CODE_Q4_1_UNO },
    createStarterProject: () => ({
      ...createArduinoWorkbench(
        "quest-q4-1-arduino-led",
        "Quest 4.1: Kontrol LED GPIO Arduino Uno R3",
        "Kendalikan LED 5mm melalui pin digital output Arduino Uno R3 dengan resistor pembatas aman.",
        false
      ),
      mcuCodes: { "arduino-uno": STARTER_CODE_Q4_1_UNO },
    }),
  },
  {
    id: "q4-2-arduino-servo-pwm",
    chapterId: "bab-4",
    order: 2,
    title: "Kendali Sudut Servo SG90 via PWM D9~",
    subtitle: "Misi 4.2 • Aktuator PWM 0°–180°",
    difficulty: "Menengah",
    estimatedMinutes: 7,
    story: "Berikan catu daya +5V & GND dari Arduino Uno R3 ke Motor Servo SG90, lalu hubungkan sinyal PWM D9~ agar lengan servo berputar sesuai duty cycle.",
    flowDiagram: ["5V Arduino → Servo +5V", "GND → Servo GND", "D9~ → Servo SIG"],
    steps: [
      {
        id: "power-servo",
        title: "Beri Daya +5V & GND ke Servo",
        actionHint: "Salurkan 5V dan GND Arduino ke rel breadboard lalu sambungkan ke +5V & GND Servo SG90.",
      },
      {
        id: "wire-pwm",
        title: "Hubungkan Sinyal PWM D9~ ke SIG",
        actionHint: "Tarik kabel sinyal dari pin D9~ Arduino Uno R3 ke pin SIG (oranye) Servo SG90.",
      },
      {
        id: "write-code",
        title: "Lengkapi Kode Servo/PWM di Code Editor (.INO)",
        actionHint: "Buka Code Editor lalu lengkapi perintah servoSaya.attach(9) & servoSaya.write(...) atau analogWrite(9, ...).",
      },
      {
        id: "verify",
        title: "Uji Gerak Sudut PWM & Kode Servo",
        actionHint: "Klik Uji Rangkaian untuk menguji pergerakan Servo (PWM 20% & 80%) serta validitas kode.",
      },
    ],
    objectives: [
      "Hubungkan pin +5V dan GND Arduino Uno R3 ke Servo SG90.",
      "Hubungkan pin PWM D9~ Arduino ke pin SIG Servo SG90.",
      "Pada PWM 20% Servo mengarah ~36° dan pada PWM 80% bergerak ke ~144°.",
      "Tulis kode Arduino valid di Code Editor yang mengendalikan Servo (.write / analogWrite).",
    ],
    concepts: ["Sinyal PWM", "Motor Servo SG90", "Catu Daya 5V"],
    recommendedComponents: ["arduino-uno", "servo-sg90"],
    validatorType: "q4-2-arduino-servo-pwm",
    starterMcuCode: { "arduino-uno": STARTER_CODE_Q4_2_UNO },
    createStarterProject: () => ({
      ...createArduinoWorkbench(
        "quest-q4-2-arduino-servo-pwm",
        "Quest 4.2: Kendali Sudut Servo SG90 PWM",
        "Hubungkan Servo SG90 ke +5V, GND, dan pin PWM D9~ Arduino Uno R3.",
        true
      ),
      mcuCodes: { "arduino-uno": STARTER_CODE_Q4_2_UNO },
    }),
  },
  {
    id: "q4-3-esp32-ldr-rgb",
    chapterId: "bab-4",
    order: 3,
    title: "Sensor Cahaya LDR & LED RGB ESP32",
    subtitle: "Misi 4.3 • ADC Sensor & RGB 3.3V",
    difficulty: "Tantangan",
    estimatedMinutes: 10,
    story: "Baca intensitas cahaya memakai pembagi tegangan LDR pada pin ADC ESP32 (D32/D33/D34) dan kendalikan kanal LED RGB dari GPIO 3.3V.",
    flowDiagram: ["3V3 → R 10kΩ → LDR → GND (Tengah → D32)", "D2 → R 220Ω → RGB LED → GND"],
    steps: [
      {
        id: "place-parts",
        title: "Tambah Resistor, LDR & LED RGB",
        actionHint: "Pasang 2 Resistor (10 kΩ & 220 Ω), Sensor Cahaya LDR, dan LED RGB 5mm di breadboard.",
      },
      {
        id: "wire-ldr-adc",
        title: "Rangkai Pembagi LDR ke ADC ESP32",
        actionHint: "Hubungkan 3V3 → R 10kΩ → LDR → GND dan sambungkan titik tengahnya ke pin D32 (ADC).",
      },
      {
        id: "wire-rgb-gpio",
        title: "Kendalikan LED RGB lewat GPIO D2",
        actionHint: "Sambungkan pin D2 (atau GPIO lain) → R 220Ω → kanal R/G/B LED RGB dan GND ke rel negatif.",
      },
      {
        id: "write-code",
        title: "Lengkapi Kode LDR & RGB di Code Editor (.INO)",
        actionHint: "Buka Code Editor (board ESP32), baca sensor pakai analogRead(32/33/34) dan kendalikan LED RGB lewat digitalWrite/analogWrite/ledcWrite.",
      },
      {
        id: "verify",
        title: "Uji Pembacaan Sensor, RGB & Kode",
        actionHint: "Klik Uji Rangkaian untuk menguji perubahan tegangan LDR, nyala RGB, dan validitas kode ESP32.",
      },
    ],
    objectives: [
      "Pembagi tegangan LDR menghasilkan perubahan tegangan ≥ 1.2V di pin ADC ESP32 (D32/D33/D34) saat Gelap vs Terang.",
      "LED RGB menyala aman melalui resistor pembatas saat GPIO ESP32 bernilai HIGH.",
      "LED RGB padam sepenuhnya saat GPIO pengendalinya bernilai LOW.",
      "Tulis kode ESP32 valid di Code Editor yang membaca analogRead() dan mengendalikan output GPIO/PWM.",
    ],
    concepts: ["ESP32 DevKit 3.3V", "Input Analog ADC", "Sensor LDR", "LED RGB"],
    recommendedComponents: ["resistor", "ldr", "rgb-led"],
    validatorType: "q4-3-esp32-ldr-rgb",
    starterMcuCode: { "esp32-devkit": STARTER_CODE_Q4_3_ESP32 },
    createStarterProject: () => ({
      ...createEsp32Workbench(
        "quest-q4-3-esp32-ldr-rgb",
        "Quest 4.3: Sensor Cahaya LDR & LED RGB ESP32",
        "Rangkai pembagi tegangan LDR ke ADC ESP32 dan kontrol LED RGB melalui GPIO 3.3V.",
      ),
      mcuCodes: { "esp32-devkit": STARTER_CODE_Q4_3_ESP32 },
    }),
  },
];

export function getQuestById(id: string | null | undefined): QuestDefinition | undefined {
  if (!id) return undefined;
  return QUESTS.find((q) => q.id === id);
}

export function getQuestsByChapter(chapterId: ChapterDefinition["id"]): QuestDefinition[] {
  return QUESTS.filter((q) => q.chapterId === chapterId).sort((a, b) => a.order - b.order);
}

export function getNextQuest(currentQuestId: string): QuestDefinition | undefined {
  const idx = QUESTS.findIndex((q) => q.id === currentQuestId);
  if (idx === -1 || idx + 1 >= QUESTS.length) return undefined;
  return QUESTS[idx + 1];
}
