export type McuBoardType = "arduino-uno" | "esp32-devkit";

export interface BoardPinSpec {
  /** Catalog pinId on the canvas component (e.g. "d13", "gpio2", "a0") */
  pinId: string;
  /** Primary numeric pin identifier in Arduino/ESP32 code */
  num: number;
  /** Display label on the board (e.g. "D13", "D9~", "A0", "GPIO32") */
  label: string;
  /** Accepted string/alias tokens (case-insensitive) */
  aliases: string[];
  canOutput: boolean;
  canPwm: boolean;
  canDigitalRead: boolean;
  canAnalogRead: boolean;
}

export interface BoardSpec {
  type: McuBoardType;
  displayName: string;
  shortName: string;
  logicVoltage: number;
  adcResolution: number;
  ledBuiltin: number;
  defaultBaud: 9600 | 115200;
  pins: BoardPinSpec[];
  validPinsSummary: string;
}

export const MCU_BOARD_SPECS: Record<McuBoardType, BoardSpec> = {
  "arduino-uno": {
    type: "arduino-uno",
    displayName: "Arduino Uno R3",
    shortName: "UNO R3",
    logicVoltage: 5,
    adcResolution: 1023,
    ledBuiltin: 13,
    defaultBaud: 9600,
    validPinsSummary: "Digital 3, 5, 6, 7, 8, 9~, 10, 11, 12, 13 & Analog A0–A3",
    pins: [
      { pinId: "d13", num: 13, label: "D13", aliases: ["13", "d13", "led_builtin"], canOutput: true, canPwm: false, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d12", num: 12, label: "D12", aliases: ["12", "d12"], canOutput: true, canPwm: false, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d11", num: 11, label: "D11", aliases: ["11", "d11"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d10", num: 10, label: "D10", aliases: ["10", "d10"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d9", num: 9, label: "D9~", aliases: ["9", "d9"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d8", num: 8, label: "D8", aliases: ["8", "d8"], canOutput: true, canPwm: false, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d7", num: 7, label: "D7", aliases: ["7", "d7"], canOutput: true, canPwm: false, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d6", num: 6, label: "D6", aliases: ["6", "d6"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d5", num: 5, label: "D5", aliases: ["5", "d5"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "d3", num: 3, label: "D3", aliases: ["3", "d3"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "a0", num: 14, label: "A0", aliases: ["a0", "14"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
      { pinId: "a1", num: 15, label: "A1", aliases: ["a1", "15"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
      { pinId: "a2", num: 16, label: "A2", aliases: ["a2", "16"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
      { pinId: "a3", num: 17, label: "A3", aliases: ["a3", "17"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
    ],
  },
  "esp32-devkit": {
    type: "esp32-devkit",
    displayName: "ESP32 DevKit V1",
    shortName: "ESP32",
    logicVoltage: 3.3,
    adcResolution: 4095,
    ledBuiltin: 2,
    defaultBaud: 115200,
    validPinsSummary: "GPIO 2, 4, 5, 13, 14, 18~, 19, 21, 22, 23, 25, 26, 27 & ADC 32, 33, 34",
    pins: [
      { pinId: "gpio2", num: 2, label: "D2", aliases: ["2", "d2", "gpio2", "led_builtin"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio4", num: 4, label: "D4", aliases: ["4", "d4", "gpio4"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio5", num: 5, label: "D5", aliases: ["5", "d5", "gpio5"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio13", num: 13, label: "D13", aliases: ["13", "d13", "gpio13"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio14", num: 14, label: "D14", aliases: ["14", "d14", "gpio14"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio18", num: 18, label: "D18~", aliases: ["18", "d18", "gpio18"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio19", num: 19, label: "D19", aliases: ["19", "d19", "gpio19"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio21", num: 21, label: "D21", aliases: ["21", "d21", "gpio21"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio22", num: 22, label: "D22", aliases: ["22", "d22", "gpio22"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio23", num: 23, label: "D23", aliases: ["23", "d23", "gpio23"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio25", num: 25, label: "D25", aliases: ["25", "d25", "gpio25"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio26", num: 26, label: "D26", aliases: ["26", "d26", "gpio26"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio27", num: 27, label: "D27", aliases: ["27", "d27", "gpio27"], canOutput: true, canPwm: true, canDigitalRead: true, canAnalogRead: false },
      { pinId: "gpio32", num: 32, label: "D32", aliases: ["32", "d32", "gpio32"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
      { pinId: "gpio33", num: 33, label: "D33", aliases: ["33", "d33", "gpio33"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
      { pinId: "gpio34", num: 34, label: "D34", aliases: ["34", "d34", "gpio34"], canOutput: false, canPwm: false, canDigitalRead: true, canAnalogRead: true },
    ],
  },
};

export interface PinResolutionResult {
  valid: boolean;
  spec?: BoardPinSpec;
  error?: string;
}

/**
 * Resolve a raw pin argument (number, "A0", "GPIO2", "LED_BUILTIN", etc.) against the active board.
 */
export function resolveBoardPin(
  board: McuBoardType,
  rawPin: string | number
): PinResolutionResult {
  const spec = MCU_BOARD_SPECS[board];
  const key = String(rawPin).trim().toLowerCase();
  if (!key) {
    return {
      valid: false,
      error: `Pin kosong tidak valid untuk ${spec.displayName}. Pin tersedia: ${spec.validPinsSummary}.`,
    };
  }
  const found = spec.pins.find((p) => p.aliases.includes(key));
  if (!found) {
    return {
      valid: false,
      error: `Pin "${rawPin}" tidak tersedia di ${spec.displayName}. Gunakan: ${spec.validPinsSummary}.`,
    };
  }
  return { valid: true, spec: found };
}
