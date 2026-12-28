"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  Clock,
  Gauge,
  GitBranch,
  Plus,
  SlidersHorizontal,
  Volume2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  MCU_BOARD_SPECS,
  type BoardPinSpec,
  type McuBoardType,
} from "@/engine/mcuBoardSpec";

export type QuickBlockCategoryId =
  | "digital-output"
  | "pwm-output"
  | "buzzer"
  | "servo"
  | "read-input"
  | "delay"
  | "logic-serial";

interface CategoryDef {
  id: QuickBlockCategoryId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  iconClass: string;
}

const QUICK_BLOCK_CATEGORIES: CategoryDef[] = [
  {
    id: "digital-output",
    label: "Output Digital",
    shortLabel: "Digital",
    icon: Zap,
    iconClass: "text-[#1A73E8] dark:text-[#8AB4F8]",
  },
  {
    id: "pwm-output",
    label: "Output PWM",
    shortLabel: "PWM",
    icon: SlidersHorizontal,
    iconClass: "text-[#3B5CCC] dark:text-[#A8C7FA]",
  },
  {
    id: "buzzer",
    label: "Buzzer",
    shortLabel: "Buzzer",
    icon: Volume2,
    iconClass: "text-[#B06000] dark:text-[#FDD663]",
  },
  {
    id: "servo",
    label: "Servo",
    shortLabel: "Servo",
    icon: Gauge,
    iconClass: "text-[#137333] dark:text-[#81C995]",
  },
  {
    id: "read-input",
    label: "Baca Input",
    shortLabel: "Input",
    icon: Activity,
    iconClass: "text-[#174EA6] dark:text-[#8AB4F8]",
  },
  {
    id: "delay",
    label: "Jeda Waktu",
    shortLabel: "Jeda",
    icon: Clock,
    iconClass: "text-[#5F6368] dark:text-[#9AA0A6]",
  },
  {
    id: "logic-serial",
    label: "Logika if / Serial",
    shortLabel: "if / Serial",
    icon: GitBranch,
    iconClass: "text-[#3C4043] dark:text-[#BDC1C6]",
  },
];

export type DigitalOutputAction = "digitalWrite" | "pinMode";
export type PwmAction = "analogWrite" | "ledcWrite";
export type BuzzerAction = "tone" | "noTone";
export type ServoAction = "write" | "attach";
export type ReadInputAction = "digitalRead" | "analogRead";
export type DelayAction = "delay" | "delayMicroseconds";
export type LogicSerialAction = "if" | "println" | "print" | "begin";

/**
 * Returns the valid BoardPinSpec list for a given board & Quick Block card.
 * Enforces hardware constraints:
 * - Buzzer on Arduino Uno excludes D13 (built-in LED pin) and INPUT-only pins.
 * - ESP32 INPUT-only ADC pins (canOutput === false) only appear in "read-input".
 */
export function getPinsForQuickBlock(
  board: McuBoardType,
  category: QuickBlockCategoryId,
  readMode: ReadInputAction = "digitalRead"
): BoardPinSpec[] {
  const pins = MCU_BOARD_SPECS[board].pins;
  switch (category) {
    case "digital-output":
      return pins.filter((p) => p.canOutput);
    case "pwm-output":
    case "servo":
      return pins.filter((p) => p.canOutput && p.canPwm);
    case "buzzer":
      return pins.filter(
        (p) => p.canOutput && !(board === "arduino-uno" && p.pinId === "d13")
      );
    case "read-input":
      return readMode === "analogRead"
        ? pins.filter((p) => p.canAnalogRead)
        : pins.filter((p) => p.canDigitalRead);
    default:
      return [];
  }
}

function formatPinCodeArg(board: McuBoardType, pin: BoardPinSpec): string {
  if (board === "arduino-uno" && pin.pinId.startsWith("a")) {
    return pin.label;
  }
  return String(pin.num);
}

function formatPinOptionLabel(board: McuBoardType, pin: BoardPinSpec): string {
  if (board === "arduino-uno") {
    return pin.pinId.startsWith("a") ? pin.label : `${pin.label} (${pin.num})`;
  }
  const suffix = !pin.canOutput ? " · Input" : pin.canPwm ? " · PWM" : "";
  return `GPIO${pin.num}${suffix}`;
}

function clampInt(raw: string, min: number, max: number, fallback: number): number {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function pickValidPin(
  pins: BoardPinSpec[],
  preferredPinId: string,
  fallbackPinId?: string
): BoardPinSpec | undefined {
  if (pins.length === 0) return undefined;
  return (
    pins.find((p) => p.pinId === preferredPinId) ??
    (fallbackPinId ? pins.find((p) => p.pinId === fallbackPinId) : undefined) ??
    pins[0]
  );
}

export interface QuickBlockBarProps {
  board: McuBoardType;
  disabled?: boolean;
  onInsert: (snippet: string) => void;
}

const INPUT_CLASS =
  "h-7 rounded-lg border border-[#DADCE0] bg-white px-2 font-mono text-[11px] text-[#202124] focus:border-[#1A73E8] focus:outline-none dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:focus:border-[#8AB4F8]";

const LABEL_CLASS =
  "font-sans text-[10px] font-semibold text-[#5F6368] dark:text-[#9AA0A6]";

export function QuickBlockBar({
  board,
  disabled = false,
  onInsert,
}: QuickBlockBarProps) {
  const [activeCategory, setActiveCategory] =
    useState<QuickBlockCategoryId | null>(null);

  // Per-category compact parameter state
  const [digitalAction, setDigitalAction] =
    useState<DigitalOutputAction>("digitalWrite");
  const [digitalPinId, setDigitalPinId] = useState<string>("d13");
  const [digitalLevel, setDigitalLevel] = useState<"HIGH" | "LOW">("HIGH");
  const [pinModeValue, setPinModeValue] = useState<
    "OUTPUT" | "INPUT" | "INPUT_PULLUP"
  >("OUTPUT");

  const [pwmAction, setPwmAction] = useState<PwmAction>("analogWrite");
  const [pwmPinId, setPwmPinId] = useState<string>("d9");
  const [pwmDuty, setPwmDuty] = useState<string>("128");

  const [buzzerAction, setBuzzerAction] = useState<BuzzerAction>("tone");
  const [buzzerPinId, setBuzzerPinId] = useState<string>("d9");
  const [buzzerFreq, setBuzzerFreq] = useState<string>("1000");
  const [buzzerDuration, setBuzzerDuration] = useState<string>("500");

  const [servoAction, setServoAction] = useState<ServoAction>("write");
  const [servoName, setServoName] = useState<string>("servoSaya");
  const [servoPinId, setServoPinId] = useState<string>("d9");
  const [servoAngle, setServoAngle] = useState<string>("90");

  const [readAction, setReadAction] = useState<ReadInputAction>("digitalRead");
  const [readPinId, setReadPinId] = useState<string>("d7");
  const [readVarName, setReadVarName] = useState<string>("nilai");

  const [delayAction, setDelayAction] = useState<DelayAction>("delay");
  const [delayAmount, setDelayAmount] = useState<string>("500");

  const [logicAction, setLogicAction] = useState<LogicSerialAction>("if");
  const [ifCondition, setIfCondition] = useState<string>("nilai == LOW");
  const [serialPayload, setSerialPayload] = useState<string>('"Halo Rakit.in"');
  const [serialBaud, setSerialBaud] = useState<"9600" | "115200">(
    MCU_BOARD_SPECS[board].defaultBaud === 115200 ? "115200" : "9600"
  );

  // Dynamic pin pools derived straight from MCU_BOARD_SPECS
  const digitalPins = useMemo(
    () => getPinsForQuickBlock(board, "digital-output"),
    [board]
  );
  const pwmPins = useMemo(
    () => getPinsForQuickBlock(board, "pwm-output"),
    [board]
  );
  const buzzerPins = useMemo(
    () => getPinsForQuickBlock(board, "buzzer"),
    [board]
  );
  const servoPins = useMemo(
    () => getPinsForQuickBlock(board, "servo"),
    [board]
  );
  const readPins = useMemo(
    () => getPinsForQuickBlock(board, "read-input", readAction),
    [board, readAction]
  );

  const selectedDigitalPin = pickValidPin(
    digitalPins,
    digitalPinId,
    board === "arduino-uno" ? "d13" : "gpio2"
  );
  const selectedPwmPin = pickValidPin(
    pwmPins,
    pwmPinId,
    board === "arduino-uno" ? "d9" : "gpio18"
  );
  const selectedBuzzerPin = pickValidPin(
    buzzerPins,
    buzzerPinId,
    board === "arduino-uno" ? "d9" : "gpio18"
  );
  const selectedServoPin = pickValidPin(
    servoPins,
    servoPinId,
    board === "arduino-uno" ? "d9" : "gpio18"
  );
  const selectedReadPin = pickValidPin(
    readPins,
    readPinId,
    readAction === "analogRead"
      ? board === "arduino-uno"
        ? "a0"
        : "gpio34"
      : board === "arduino-uno"
        ? "d7"
        : "gpio4"
  );

  const effectivePwmAction: PwmAction =
    board === "esp32-devkit" ? pwmAction : "analogWrite";

  const previewCode = useMemo(() => {
    switch (activeCategory) {
      case "digital-output": {
        if (!selectedDigitalPin) return "";
        const pinArg = formatPinCodeArg(board, selectedDigitalPin);
        if (digitalAction === "pinMode") {
          return `pinMode(${pinArg}, ${pinModeValue});`;
        }
        return `digitalWrite(${pinArg}, ${digitalLevel});`;
      }
      case "pwm-output": {
        if (!selectedPwmPin) return "";
        const pinArg = formatPinCodeArg(board, selectedPwmPin);
        const duty = clampInt(pwmDuty, 0, 255, 128);
        return `${effectivePwmAction}(${pinArg}, ${duty});`;
      }
      case "buzzer": {
        if (!selectedBuzzerPin) return "";
        const pinArg = formatPinCodeArg(board, selectedBuzzerPin);
        if (buzzerAction === "noTone") {
          return `noTone(${pinArg});`;
        }
        const freq = clampInt(buzzerFreq, 31, 20000, 1000);
        const durTrim = buzzerDuration.trim();
        if (durTrim.length > 0) {
          const dur = clampInt(durTrim, 1, 60000, 500);
          return `tone(${pinArg}, ${freq}, ${dur});`;
        }
        return `tone(${pinArg}, ${freq});`;
      }
      case "servo": {
        const safeName =
          servoName.trim().replace(/[^A-Za-z0-9_]/g, "") || "servoSaya";
        if (servoAction === "attach") {
          if (!selectedServoPin) return "";
          const pinArg = formatPinCodeArg(board, selectedServoPin);
          return `${safeName}.attach(${pinArg});`;
        }
        const angle = clampInt(servoAngle, 0, 180, 90);
        return `${safeName}.write(${angle});`;
      }
      case "read-input": {
        if (!selectedReadPin) return "";
        const pinArg = formatPinCodeArg(board, selectedReadPin);
        const safeVar =
          readVarName.trim().replace(/[^A-Za-z0-9_]/g, "") || "nilai";
        return `int ${safeVar} = ${readAction}(${pinArg});`;
      }
      case "delay": {
        const ms = clampInt(
          delayAmount,
          1,
          delayAction === "delay" ? 60000 : 100000,
          delayAction === "delay" ? 500 : 100
        );
        return `${delayAction}(${ms});`;
      }
      case "logic-serial": {
        if (logicAction === "if") {
          const cond = ifCondition.trim() || "nilai == LOW";
          return `if (${cond}) {\n  \n}`;
        }
        if (logicAction === "begin") {
          return `Serial.begin(${serialBaud});`;
        }
        const payload = serialPayload.trim() || '""';
        return `Serial.${logicAction}(${payload});`;
      }
      default:
        return "";
    }
  }, [
    activeCategory,
    board,
    buzzerAction,
    buzzerDuration,
    buzzerFreq,
    delayAction,
    delayAmount,
    digitalAction,
    digitalLevel,
    effectivePwmAction,
    ifCondition,
    logicAction,
    pinModeValue,
    pwmDuty,
    readAction,
    readVarName,
    selectedBuzzerPin,
    selectedDigitalPin,
    selectedPwmPin,
    selectedReadPin,
    selectedServoPin,
    serialBaud,
    serialPayload,
    servoAction,
    servoAngle,
    servoName,
  ]);

  const handleInsert = () => {
    if (disabled || !previewCode) return;
    onInsert(previewCode);
  };

  return (
    <div
      data-quick-block-bar="true"
      className="border-b border-[#DADCE0] bg-[#F8FAFD] dark:border-[#3C4043] dark:bg-[#181A1D]"
    >
      {/* Slim 1-row bar with 7 category pills */}
      <div
        className="flex items-center gap-1 overflow-x-auto px-3 py-1.5"
        role="toolbar"
        aria-label="Kategori Blok Cepat"
      >
        {QUICK_BLOCK_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() =>
                setActiveCategory((prev) => (prev === cat.id ? null : cat.id))
              }
              title={cat.label}
              aria-pressed={isActive}
              className={`g-btn inline-flex h-6 shrink-0 items-center gap-1 rounded-lg border px-2 font-sans text-[10.5px] font-medium transition ${
                isActive
                  ? "border-[#AECBFA] bg-[#E8F0FE] text-[#174EA6] dark:border-[#8AB4F8]/45 dark:bg-[#1F334D] dark:text-[#8AB4F8]"
                  : "border-[#DADCE0] bg-white text-[#3C4043] hover:border-[#AECBFA] hover:bg-[#F1F5FA] dark:border-[#3C4043] dark:bg-[#282A2C] dark:text-[#E8EAED] dark:hover:border-[#8AB4F8]/40 dark:hover:bg-[#303338]"
              }`}
            >
              <Icon
                className={`h-3 w-3 shrink-0 ${
                  isActive ? "text-current" : cat.iconClass
                }`}
              />
              <span>{cat.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Compact Parameter Mini-Panel (max 2 parameter rows + preview & actions) */}
      {activeCategory && (
        <div className="space-y-1.5 border-t border-[#DADCE0]/80 bg-white/90 px-3 py-2 dark:border-[#3C4043]/80 dark:bg-[#202225]">
          {activeCategory === "digital-output" && (
            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Fungsi</span>
                <select
                  aria-label="Fungsi Output Digital"
                  value={digitalAction}
                  onChange={(e) =>
                    setDigitalAction(e.target.value as DigitalOutputAction)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="digitalWrite">digitalWrite</option>
                  <option value="pinMode">pinMode</option>
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Pin</span>
                <select
                  aria-label="Pin Output Digital"
                  value={selectedDigitalPin?.pinId ?? ""}
                  onChange={(e) => setDigitalPinId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {digitalPins.map((p) => (
                    <option key={p.pinId} value={p.pinId}>
                      {formatPinOptionLabel(board, p)}
                    </option>
                  ))}
                </select>
              </label>

              {digitalAction === "digitalWrite" ? (
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Status</span>
                  <select
                    aria-label="Level Logika"
                    value={digitalLevel}
                    onChange={(e) =>
                      setDigitalLevel(e.target.value as "HIGH" | "LOW")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="HIGH">HIGH (Nyala)</option>
                    <option value="LOW">LOW (Mati)</option>
                  </select>
                </label>
              ) : (
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Mode</span>
                  <select
                    aria-label="Mode Pin"
                    value={pinModeValue}
                    onChange={(e) =>
                      setPinModeValue(
                        e.target.value as "OUTPUT" | "INPUT" | "INPUT_PULLUP"
                      )
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="OUTPUT">OUTPUT</option>
                    <option value="INPUT">INPUT</option>
                    <option value="INPUT_PULLUP">INPUT_PULLUP</option>
                  </select>
                </label>
              )}
            </div>
          )}

          {activeCategory === "pwm-output" && (
            <div
              className={`grid gap-1.5 ${
                board === "esp32-devkit" ? "grid-cols-3" : "grid-cols-2"
              }`}
            >
              {board === "esp32-devkit" && (
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Fungsi</span>
                  <select
                    aria-label="Fungsi PWM"
                    value={pwmAction}
                    onChange={(e) => setPwmAction(e.target.value as PwmAction)}
                    className={INPUT_CLASS}
                  >
                    <option value="analogWrite">analogWrite</option>
                    <option value="ledcWrite">ledcWrite</option>
                  </select>
                </label>
              )}

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Pin PWM</span>
                <select
                  aria-label="Pin PWM"
                  value={selectedPwmPin?.pinId ?? ""}
                  onChange={(e) => setPwmPinId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {pwmPins.map((p) => (
                    <option key={p.pinId} value={p.pinId}>
                      {formatPinOptionLabel(board, p)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Nilai (0–255)</span>
                <input
                  type="number"
                  min={0}
                  max={255}
                  value={pwmDuty}
                  onChange={(e) => setPwmDuty(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          )}

          {activeCategory === "buzzer" && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Fungsi</span>
                  <select
                    aria-label="Fungsi Buzzer"
                    value={buzzerAction}
                    onChange={(e) =>
                      setBuzzerAction(e.target.value as BuzzerAction)
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="tone">tone (Bunyikan)</option>
                    <option value="noTone">noTone (Matikan)</option>
                  </select>
                </label>

                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>
                    Pin{board === "arduino-uno" ? " (non-D13)" : ""}
                  </span>
                  <select
                    aria-label="Pin Buzzer"
                    value={selectedBuzzerPin?.pinId ?? ""}
                    onChange={(e) => setBuzzerPinId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {buzzerPins.map((p) => (
                      <option key={p.pinId} value={p.pinId}>
                        {formatPinOptionLabel(board, p)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {buzzerAction === "tone" && (
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-0.5">
                    <span className={LABEL_CLASS}>Frekuensi (Hz)</span>
                    <input
                      type="number"
                      min={31}
                      max={20000}
                      value={buzzerFreq}
                      onChange={(e) => setBuzzerFreq(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className={LABEL_CLASS}>Durasi ms (opsional)</span>
                    <input
                      type="number"
                      min={1}
                      max={60000}
                      placeholder="Kosong = terus"
                      value={buzzerDuration}
                      onChange={(e) => setBuzzerDuration(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {activeCategory === "servo" && (
            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Fungsi</span>
                <select
                  aria-label="Fungsi Servo"
                  value={servoAction}
                  onChange={(e) =>
                    setServoAction(e.target.value as ServoAction)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="write">servo.write</option>
                  <option value="attach">servo.attach</option>
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Objek</span>
                <input
                  type="text"
                  value={servoName}
                  onChange={(e) => setServoName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>

              {servoAction === "write" ? (
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Sudut (0–180°)</span>
                  <input
                    type="number"
                    min={0}
                    max={180}
                    value={servoAngle}
                    onChange={(e) => setServoAngle(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </label>
              ) : (
                <label className="flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Pin Servo</span>
                  <select
                    aria-label="Pin Servo"
                    value={selectedServoPin?.pinId ?? ""}
                    onChange={(e) => setServoPinId(e.target.value)}
                    className={INPUT_CLASS}
                  >
                    {servoPins.map((p) => (
                      <option key={p.pinId} value={p.pinId}>
                        {formatPinOptionLabel(board, p)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {activeCategory === "read-input" && (
            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Fungsi</span>
                <select
                  aria-label="Fungsi Baca Input"
                  value={readAction}
                  onChange={(e) =>
                    setReadAction(e.target.value as ReadInputAction)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="digitalRead">digitalRead</option>
                  <option value="analogRead">analogRead</option>
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Pin Input</span>
                <select
                  aria-label="Pin Input"
                  value={selectedReadPin?.pinId ?? ""}
                  onChange={(e) => setReadPinId(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {readPins.map((p) => (
                    <option key={p.pinId} value={p.pinId}>
                      {formatPinOptionLabel(board, p)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Variabel</span>
                <input
                  type="text"
                  value={readVarName}
                  onChange={(e) => setReadVarName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          )}

          {activeCategory === "delay" && (
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Fungsi</span>
                <select
                  aria-label="Fungsi Jeda"
                  value={delayAction}
                  onChange={(e) =>
                    setDelayAction(e.target.value as DelayAction)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="delay">delay (milidetik)</option>
                  <option value="delayMicroseconds">
                    delayMicroseconds (µs)
                  </option>
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>
                  Durasi ({delayAction === "delay" ? "ms" : "µs"})
                </span>
                <input
                  type="number"
                  min={1}
                  max={delayAction === "delay" ? 60000 : 100000}
                  value={delayAmount}
                  onChange={(e) => setDelayAmount(e.target.value)}
                  className={INPUT_CLASS}
                />
              </label>
            </div>
          )}

          {activeCategory === "logic-serial" && (
            <div className="grid grid-cols-3 gap-1.5">
              <label className="flex flex-col gap-0.5">
                <span className={LABEL_CLASS}>Blok</span>
                <select
                  aria-label="Jenis Logika atau Serial"
                  value={logicAction}
                  onChange={(e) =>
                    setLogicAction(e.target.value as LogicSerialAction)
                  }
                  className={INPUT_CLASS}
                >
                  <option value="if">if (kondisi)</option>
                  <option value="println">Serial.println</option>
                  <option value="print">Serial.print</option>
                  <option value="begin">Serial.begin</option>
                </select>
              </label>

              {logicAction === "if" && (
                <label className="col-span-2 flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Kondisi</span>
                  <input
                    type="text"
                    value={ifCondition}
                    onChange={(e) => setIfCondition(e.target.value)}
                    placeholder="nilai == LOW"
                    className={INPUT_CLASS}
                  />
                </label>
              )}

              {(logicAction === "println" || logicAction === "print") && (
                <label className="col-span-2 flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Teks / Variabel</span>
                  <input
                    type="text"
                    value={serialPayload}
                    onChange={(e) => setSerialPayload(e.target.value)}
                    placeholder='"Halo" atau nilai'
                    className={INPUT_CLASS}
                  />
                </label>
              )}

              {logicAction === "begin" && (
                <label className="col-span-2 flex flex-col gap-0.5">
                  <span className={LABEL_CLASS}>Baud Rate</span>
                  <select
                    aria-label="Baud Rate Serial"
                    value={serialBaud}
                    onChange={(e) =>
                      setSerialBaud(e.target.value as "9600" | "115200")
                    }
                    className={INPUT_CLASS}
                  >
                    <option value="9600">9600</option>
                    <option value="115200">115200</option>
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Code preview + Batal / + Sisip row */}
          <div className="flex items-center gap-1.5 pt-0.5">
            <pre
              data-quick-block-preview="true"
              className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-[#DADCE0] bg-[#F8FAFD] px-2 py-1 font-mono text-xs leading-snug text-[#202124] dark:border-[#3C4043] dark:bg-[#131519] dark:text-[#E8EAED]"
            >
              <code>{previewCode}</code>
            </pre>

            <button
              type="button"
              onClick={() => setActiveCategory(null)}
              className="g-btn inline-flex h-7 shrink-0 items-center rounded-lg px-2 font-sans text-[11px] font-medium text-[#5F6368] hover:bg-black/5 hover:text-[#202124] dark:text-[#9AA0A6] dark:hover:bg-white/10 dark:hover:text-[#E8EAED]"
            >
              Batal
            </button>

            <button
              type="button"
              disabled={disabled || !previewCode}
              onClick={handleInsert}
              title={
                disabled
                  ? "Hentikan simulasi terlebih dahulu untuk menyisipkan kode"
                  : "Sisipkan kode di posisi kursor editor"
              }
              className="g-btn inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#1A73E8] px-2.5 font-mono text-[11px] font-bold text-white hover:bg-[#1765CC] disabled:opacity-50 dark:bg-[#8AB4F8] dark:text-[#131314] dark:hover:bg-[#AECBFA]"
            >
              <Plus className="h-3 w-3" />
              Sisip
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
