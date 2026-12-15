import {
  MCU_BOARD_SPECS,
  resolveBoardPin,
  type McuBoardType,
} from "@/engine/mcuBoardSpec";

export interface CodeDiagnostic {
  severity: "error" | "warning" | "info";
  line: number;
  message: string;
}

export interface VerifySketchResult {
  ok: boolean;
  errors: CodeDiagnostic[];
  warnings: CodeDiagnostic[];
  transpiledJs?: string;
}

export interface McuHardwareBridge {
  setPinMode: (pinId: string, mode: "OUTPUT" | "INPUT" | "INPUT_PULLUP") => void;
  digitalWrite: (pinId: string, high: boolean) => void;
  analogWrite: (pinId: string, duty01: number) => void;
  digitalRead: (pinId: string) => boolean;
  analogReadVoltage: (pinId: string) => number;
  onSerialBegin: (baud: number) => void;
  onSerialOutput: (text: string) => void;
  onDiagnostic: (diag: CodeDiagnostic) => void;
  onStateChange?: (running: boolean) => void;
}

class ExecutionStoppedError extends Error {
  constructor() {
    super("EXECUTION_STOPPED");
    this.name = "ExecutionStoppedError";
  }
}

interface MaskedSource {
  masked: string;
  literals: string[];
}

/**
 * Strip comments (preserving newlines 1-to-1) and replace string/char literals with placeholders.
 */
function maskCommentsAndLiterals(source: string): MaskedSource {
  const literals: string[] = [];
  let out = "";
  let i = 0;
  const n = source.length;

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    // Single-line comment
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < n && source[i] !== "\n") i++;
      continue;
    }

    // Multi-line comment (preserve line breaks!)
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n") out += "\n";
        i++;
      }
      if (i < n) i += 2;
      continue;
    }

    // String or char literal
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let lit = ch;
      i++;
      while (i < n) {
        const c = source[i];
        lit += c;
        if (c === "\\" && i + 1 < n) {
          i++;
          lit += source[i];
          i++;
          continue;
        }
        if (c === quote || c === "\n") {
          i++;
          break;
        }
        i++;
      }
      const token = `__LIT_${literals.length}__`;
      // Convert single-char literal 'A' safely at restore time
      literals.push(lit);
      out += token;
      continue;
    }

    out += ch;
    i++;
  }

  return { masked: out, literals };
}

function restoreLiterals(code: string, literals: string[]): string {
  return code.replace(/__LIT_(\d+)__/g, (_, idxStr) => {
    return literals[Number(idxStr)] ?? '""';
  });
}

function findLineNumber(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text[i] === "\n") line++;
  }
  return line;
}

function checkBracketBalance(masked: string): CodeDiagnostic | null {
  const stack: { ch: string; line: number }[] = [];
  const pairs: Record<string, string> = { "(": ")", "{": "}", "[": "]" };
  const closing: Record<string, string> = { ")": "(", "}": "{", "]": "[" };
  let line = 1;

  for (let i = 0; i < masked.length; i++) {
    const ch = masked[i];
    if (ch === "\n") {
      line++;
      continue;
    }
    if (pairs[ch]) {
      stack.push({ ch, line });
    } else if (closing[ch]) {
      const top = stack.pop();
      if (!top || top.ch !== closing[ch]) {
        return {
          severity: "error",
          line,
          message: `Tanda kurung '${ch}' tidak berpasangan dengan benar.`,
        };
      }
    }
  }

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    return {
      severity: "error",
      line: unclosed.line,
      message: `Kurung buka '${unclosed.ch}' pada baris ${unclosed.line} belum ditutup.`,
    };
  }
  return null;
}

function collectConstantPins(masked: string, board: McuBoardType): Record<string, string> {
  const map: Record<string, string> = {
    LED_BUILTIN: String(MCU_BOARD_SPECS[board].ledBuiltin),
    A0: "A0",
    A1: "A1",
    A2: "A2",
    A3: "A3",
  };

  for (const m of masked.matchAll(/^\s*#define\s+([A-Za-z_]\w*)\s+([A-Za-z0-9_]+)\s*$/gm)) {
    const [, name, rawVal] = m;
    map[name] = map[rawVal] ?? rawVal;
  }

  for (const m of masked.matchAll(
    /(?:const\s+)?(?:int|byte|uint8_t|short|long)\s+([A-Za-z_]\w*)\s*=\s*([A-Za-z0-9_]+)\s*;/g
  )) {
    const [, name, rawVal] = m;
    map[name] = map[rawVal] ?? rawVal;
  }

  return map;
}

function validatePinCalls(
  masked: string,
  board: McuBoardType,
  constPins: Record<string, string>,
  errors: CodeDiagnostic[],
  warnings: CodeDiagnostic[]
): void {
  const callRegex =
    /\b(pinMode|digitalWrite|digitalRead|analogWrite|analogRead|ledcAttach|ledcAttachPin|[A-Za-z_]\w*\.attach)\s*\(\s*([A-Za-z0-9_]+)\s*(?:,|\))/g;

  for (const m of masked.matchAll(callRegex)) {
    const fnName = m[1];
    const rawArg = m[2];
    const line = findLineNumber(masked, m.index ?? 0);

    // If it's a variable not in constPins (e.g. a function parameter or loop var), skip static pin check
    const isLiteralPin = /^\d+$/.test(rawArg) || /^A[0-3]$/i.test(rawArg);
    const resolvedToken = isLiteralPin ? rawArg : constPins[rawArg];
    if (!resolvedToken) continue;

    const pinRes = resolveBoardPin(board, resolvedToken);
    if (!pinRes.valid || !pinRes.spec) {
      errors.push({
        severity: "error",
        line,
        message: `${fnName}(${rawArg}): ${pinRes.error}`,
      });
      continue;
    }

    const spec = pinRes.spec;
    if ((fnName === "digitalWrite" || fnName === "analogWrite" || fnName.startsWith("ledc") || fnName.endsWith(".attach")) && !spec.canOutput) {
      errors.push({
        severity: "error",
        line,
        message: `${fnName}(${rawArg}): Pin ${spec.label} pada ${MCU_BOARD_SPECS[board].displayName} khusus INPUT saja (tidak mendukung output).`,
      });
    } else if (fnName === "analogWrite" && !spec.canPwm) {
      warnings.push({
        severity: "warning",
        line,
        message: `analogWrite(${rawArg}): Pin ${spec.label} bukan pin PWM hardware di Arduino Uno R3 (gunakan pin PWM 3, 5, 6, 9~, 10, atau 11).`,
      });
    } else if (fnName === "analogRead" && !spec.canAnalogRead) {
      errors.push({
        severity: "error",
        line,
        message: `analogRead(${rawArg}): Pin ${spec.label} tidak memiliki kanal ADC pada ${MCU_BOARD_SPECS[board].displayName}.`,
      });
    }
  }
}

let cachedWrapperLineOffset: number | null = null;
function getFunctionLineOffset(): number {
  if (cachedWrapperLineOffset !== null) return cachedWrapperLineOffset;
  try {
    const probe = new Function("__rt", "throw new Error('__PROBE__');");
    probe({});
  } catch (err) {
    const stack = err instanceof Error ? err.stack ?? "" : "";
    const m = /<anonymous>:(\d+):\d+|Function:(\d+):\d+/.exec(stack);
    const raw = m ? Number(m[1] ?? m[2]) : 3;
    cachedWrapperLineOffset = Math.max(0, raw - 1);
    return cachedWrapperLineOffset;
  }
  return 2;
}

const CPP_TYPES =
  "(?:(?:static|volatile|inline|extern|unsigned|signed)\\s+)*(?:void|int|long|short|float|double|bool|boolean|byte|char|String|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|size_t)";

function stripParameterTypes(paramsRaw: string): string {
  if (!paramsRaw.trim()) return "";
  return paramsRaw
    .split(",")
    .map((param) => {
      const cleaned = param
        .replace(/[*&]/g, " ")
        .replace(/\[\s*\]/g, "")
        .trim();
      if (!cleaned) return "";
      const parts = cleaned.split(/\s+/);
      return parts[parts.length - 1] ?? "";
    })
    .filter(Boolean)
    .join(", ");
}

/**
 * Line-preserving C++ (Arduino/ESP32 subset) -> async JavaScript transpiler.
 * Every source line maps 1-to-1 to the transpiled body lines.
 */
function transpileArduinoToAsyncJs(source: string): {
  jsBody: string;
  errors: CodeDiagnostic[];
} {
  const { masked, literals } = maskCommentsAndLiterals(source);
  const lines = masked.split("\n");
  const userFunctions = new Set<string>();

  // Pass 1: find user-defined functions so calls to them are awaited
  for (const rawLine of lines) {
    const fnMatch = new RegExp(
      `^\\s*${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)\\s*\\{?\\s*$`
    ).exec(rawLine);
    if (fnMatch) {
      const name = fnMatch[1];
      if (name !== "setup" && name !== "loop") {
        userFunctions.add(name);
      }
    }
  }

  // Pass 2: transform line-by-line preserving exact line count
  const transformedLines = lines.map((line, idx) => {
    const lineNum = idx + 1;
    let out = line;

    // #include lines
    if (/^\s*#include\b/.test(out)) {
      return `/* include ignored */`;
    }

    // #define constants/macros
    const defMatch = /^\s*#define\s+([A-Za-z_]\w*)\s+(.+?)\s*$/.exec(out);
    if (defMatch) {
      return `const ${defMatch[1]} = ${defMatch[2]};`;
    }

    // Servo object declaration
    const servoMatch = /^\s*Servo\s+([A-Za-z_]\w*)\s*;\s*$/.exec(out);
    if (servoMatch) {
      return `const ${servoMatch[1]} = __rt.createServo();`;
    }

    // Function declarations
    const fnDeclMatch = new RegExp(
      `^(\\s*)${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)(.*)$`
    ).exec(out);
    if (fnDeclMatch) {
      const [, indent, fnName, params, tail] = fnDeclMatch;
      out = `${indent}async function ${fnName}(${stripParameterTypes(params)})${tail}`;
    } else {
      // `for (int i = 0; ...)` or `for (unsigned long i = ...)`
      out = out.replace(
        new RegExp(`\\bfor\\s*\\(\\s*${CPP_TYPES}\\s+`, "g"),
        "for (let "
      );

      // Typed array declaration e.g. `int pins[] = {1, 2, 3};`
      out = out.replace(
        new RegExp(
          `^(\\s*)(const\\s+)?${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\s*\\[[^\\]]*\\]\\s*=\\s*\\{([^}]*)\\}\\s*;?`
        ),
        (_, indent, isConst, name, items) =>
          `${indent}${isConst ? "const" : "let"} ${name} = [${items}];`
      );

      // `const <type> var = expr;`
      out = out.replace(
        new RegExp(`^(\\s*)const\\s+${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\b`),
        "$1const $2"
      );

      // `<type> var = expr;` or `<type> var;`
      out = out.replace(
        new RegExp(`^(\\s*)${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\s*;\\s*$`),
        "$1let $2;"
      );
      out = out.replace(
        new RegExp(`^(\\s*)${CPP_TYPES}\\s+([A-Za-z_]\\w*)\\b`),
        "$1let $2"
      );
    }

    // Floating-point suffix e.g. 5.0f -> 5.0
    out = out.replace(/\b(\d+(?:\.\d+)?)[fFlLuU]+\b/g, "$1");

    // String casts: String(x) -> String(x) already works in JS; (float)x / (int)x casts
    out = out.replace(/\(\s*(?:float|double)\s*\)/g, "Number");
    out = out.replace(/\(\s*int\s*\)/g, "Math.trunc");

    // Cooperative yield inside while/for/do loops so infinite loops never lock the UI
    if (/\b(?:while|for)\s*\([^)]*\)\s*\{/.test(out)) {
      out = out.replace(
        /(\b(?:while|for)\s*\([^)]*\)\s*\{)/,
        `$1 await __rt.tick(${lineNum});`
      );
    } else if (/^\s*do\s*\{/.test(out)) {
      out = out.replace(/^(\s*do\s*\{)/, `$1 await __rt.tick(${lineNum});`);
    }

    // Async runtime primitives
    out = out.replace(/\bdelay\s*\(/g, "await __rt.delay(");
    out = out.replace(/\bdelayMicroseconds\s*\(/g, "await __rt.delayMicroseconds(");
    out = out.replace(/\bWiFi\.begin\s*\(/g, "await __rt.WiFi.begin(");

    // User functions (calls)
    for (const ufn of userFunctions) {
      if (!new RegExp(`async\\s+function\\s+${ufn}\\b`).test(out)) {
        out = out.replace(new RegExp(`\\b${ufn}\\s*\\(`, "g"), `await ${ufn}(`);
      }
    }

    return out;
  });

  const restoredBody = restoreLiterals(transformedLines.join("\n"), literals);
  const fullProgram = [
    `"use strict"; const { HIGH, LOW, INPUT, OUTPUT, INPUT_PULLUP, LED_BUILTIN, A0, A1, A2, A3, WL_CONNECTED, WL_DISCONNECTED, WL_IDLE_STATUS, pinMode, digitalWrite, digitalRead, analogRead, analogWrite, delay, delayMicroseconds, millis, micros, map, constrain, min, max, abs, random, randomSeed, ledcSetup, ledcAttachPin, ledcAttach, ledcWrite, Serial, WiFi } = __rt;`,
    restoredBody,
    `return { setup: typeof setup === "function" ? setup : null, loop: typeof loop === "function" ? loop : null };`,
  ].join("\n");

  const errors: CodeDiagnostic[] = [];
  try {
    // Validate JS syntax right away
    new Function("__rt", fullProgram);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const offset = getFunctionLineOffset();
    const stack = err instanceof Error ? err.stack ?? "" : "";
    const m = /<anonymous>:(\d+):\d+|Function:(\d+):\d+/.exec(stack);
    const rawLine = m ? Number(m[1] ?? m[2]) : offset + 2;
    const sketchLine = Math.max(1, Math.min(lines.length, rawLine - offset - 1));
    errors.push({
      severity: "error",
      line: sketchLine,
      message: `Kesalahan sintaks: ${msg}. Periksa penulisan perintah atau tanda ';' di sekitar baris ${sketchLine}.`,
    });
  }

  return { jsBody: fullProgram, errors };
}

/**
 * Compile and statically check an Arduino/ESP32 sketch before running.
 */
export function verifySketch(
  code: string,
  board: McuBoardType
): VerifySketchResult {
  const errors: CodeDiagnostic[] = [];
  const warnings: CodeDiagnostic[] = [];
  const trimmed = code.trim();

  if (!trimmed) {
    errors.push({
      severity: "error",
      line: 1,
      message: "Editor kode masih kosong. Tulis fungsi setup() dan loop() terlebih dahulu.",
    });
    return { ok: false, errors, warnings };
  }

  const { masked } = maskCommentsAndLiterals(code);
  const bracketErr = checkBracketBalance(masked);
  if (bracketErr) {
    errors.push(bracketErr);
  }

  if (!/\bvoid\s+setup\s*\(/.test(masked)) {
    errors.push({
      severity: "error",
      line: 1,
      message: "Fungsi wajib 'void setup()' tidak ditemukan.",
    });
  }
  if (!/\bvoid\s+loop\s*\(/.test(masked)) {
    errors.push({
      severity: "error",
      line: 1,
      message: "Fungsi wajib 'void loop()' tidak ditemukan.",
    });
  }

  const constPins = collectConstantPins(masked, board);
  validatePinCalls(masked, board, constPins, errors, warnings);

  const { jsBody, errors: syntaxErrors } = transpileArduinoToAsyncJs(code);
  errors.push(...syntaxErrors);

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    transpiledJs: errors.length === 0 ? jsBody : undefined,
  };
}

/**
 * Asynchronous non-blocking Arduino/ESP32 execution runner.
 * Modular interface designed to be swappable with full C++ compilers (e.g. avr8js) in the future.
 */
export class McuExecutionRunner {
  private abortController: AbortController | null = null;
  private activeTimers = new Set<ReturnType<typeof setTimeout>>();
  private serialInputBuffer: string[] = [];
  private running = false;
  private startTimeMs = 0;

  isRunning(): boolean {
    return this.running;
  }

  activeTimerCount(): number {
    return this.activeTimers.size;
  }

  sendSerialInput(text: string, appendNewline = true): void {
    const payload = appendNewline ? `${text}\n` : text;
    for (const ch of payload) {
      this.serialInputBuffer.push(ch);
    }
  }

  stop(): void {
    const wasRunning = this.running;
    this.running = false;
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    for (const t of this.activeTimers) {
      clearTimeout(t);
    }
    this.activeTimers.clear();
    this.serialInputBuffer = [];
    if (wasRunning && this.activeBridge?.onStateChange) {
      this.activeBridge.onStateChange(false);
    }
    this.activeBridge = null;
  }

  private activeBridge: McuHardwareBridge | null = null;

  start(
    code: string,
    board: McuBoardType,
    bridge: McuHardwareBridge
  ): VerifySketchResult {
    this.stop();

    const verified = verifySketch(code, board);
    if (!verified.ok || !verified.transpiledJs) {
      for (const err of verified.errors) {
        bridge.onDiagnostic(err);
      }
      for (const warn of verified.warnings) {
        bridge.onDiagnostic(warn);
      }
      return verified;
    }

    for (const warn of verified.warnings) {
      bridge.onDiagnostic(warn);
    }

    const controller = new AbortController();
    this.abortController = controller;
    this.activeBridge = bridge;
    this.running = true;
    this.startTimeMs = Date.now();
    bridge.onStateChange?.(true);

    const spec = MCU_BOARD_SPECS[board];
    const ledcChannels = new Map<number, { pin?: number | string; maxVal: number }>();
    const ledcPinToMaxVal = new Map<string, number>();
    let wifiConnected = false;
    let delayCalledInTick = false;

    const assertAlive = () => {
      if (controller.signal.aborted || !this.running) {
        throw new ExecutionStoppedError();
      }
    };

    const waitMs = (ms: number): Promise<void> =>
      new Promise((resolve, reject) => {
        if (controller.signal.aborted || !this.running) {
          reject(new ExecutionStoppedError());
          return;
        }
        const safeMs = Math.max(0, Math.min(ms, 60_000));
        const onAbort = () => {
          clearTimeout(timer);
          this.activeTimers.delete(timer);
          reject(new ExecutionStoppedError());
        };
        const timer = setTimeout(() => {
          this.activeTimers.delete(timer);
          controller.signal.removeEventListener("abort", onAbort);
          resolve();
        }, safeMs);
        this.activeTimers.add(timer);
        controller.signal.addEventListener("abort", onAbort, { once: true });
      });

    const resolveRuntimePin = (rawPin: string | number, lineHint = 1) => {
      const res = resolveBoardPin(board, rawPin);
      if (!res.valid || !res.spec) {
        throw Object.assign(new Error(res.error ?? `Pin tidak valid: ${rawPin}`), {
          sketchLine: lineHint,
        });
      }
      return res.spec;
    };

    const formatPrintVal = (val: unknown): string => {
      if (val === undefined || val === null) return "";
      if (typeof val === "number" && !Number.isInteger(val)) {
        return Number.isFinite(val) ? val.toFixed(2) : String(val);
      }
      if (typeof val === "boolean") return val ? "1" : "0";
      return String(val);
    };

    let lastYieldAt = Date.now();

    const rt = {
      HIGH: 1,
      LOW: 0,
      INPUT: "INPUT",
      OUTPUT: "OUTPUT",
      INPUT_PULLUP: "INPUT_PULLUP",
      LED_BUILTIN: spec.ledBuiltin,
      A0: 14,
      A1: 15,
      A2: 16,
      A3: 17,
      WL_IDLE_STATUS: 0,
      WL_CONNECTED: 3,
      WL_DISCONNECTED: 6,

      pinMode: (pin: string | number, mode: unknown) => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        const normMode =
          mode === "INPUT" || mode === "INPUT_PULLUP" ? mode : "OUTPUT";
        if (normMode === "OUTPUT" && !pinSpec.canOutput) {
          throw new Error(
            `Pin ${pinSpec.label} pada ${spec.displayName} hanya mendukung mode INPUT.`
          );
        }
        bridge.setPinMode(pinSpec.pinId, normMode);
      },

      digitalWrite: (pin: string | number, value: unknown) => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        if (!pinSpec.canOutput) {
          throw new Error(
            `Pin ${pinSpec.label} hanya mendukung INPUT, tidak bisa digitalWrite.`
          );
        }
        bridge.digitalWrite(pinSpec.pinId, Boolean(value));
      },

      digitalRead: (pin: string | number): number => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        return bridge.digitalRead(pinSpec.pinId) ? 1 : 0;
      },

      analogRead: (pin: string | number): number => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        const volts = bridge.analogReadVoltage(pinSpec.pinId);
        const norm = Math.max(0, Math.min(1, volts / spec.logicVoltage));
        return Math.round(norm * spec.adcResolution);
      },

      analogWrite: (pin: string | number, value: number) => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        if (!pinSpec.canOutput) {
          throw new Error(
            `Pin ${pinSpec.label} hanya mendukung INPUT, tidak bisa analogWrite.`
          );
        }
        const duty01 = Math.max(0, Math.min(1, Number(value) / 255));
        bridge.analogWrite(pinSpec.pinId, duty01);
      },

      ledcSetup: (channel: number, _freq: number, resolutionBits = 8) => {
        assertAlive();
        const maxVal = Math.max(1, Math.pow(2, Number(resolutionBits) || 8) - 1);
        const existing = ledcChannels.get(Number(channel)) ?? { maxVal };
        existing.maxVal = maxVal;
        ledcChannels.set(Number(channel), existing);
      },

      ledcAttachPin: (pin: string | number, channel: number) => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        const existing = ledcChannels.get(Number(channel)) ?? { maxVal: 255 };
        existing.pin = pinSpec.num;
        ledcChannels.set(Number(channel), existing);
        ledcPinToMaxVal.set(pinSpec.pinId, existing.maxVal);
      },

      ledcAttach: (pin: string | number, _freq: number, resolutionBits = 8) => {
        assertAlive();
        const pinSpec = resolveRuntimePin(pin);
        const maxVal = Math.max(1, Math.pow(2, Number(resolutionBits) || 8) - 1);
        ledcPinToMaxVal.set(pinSpec.pinId, maxVal);
      },

      ledcWrite: (channelOrPin: string | number, duty: number) => {
        assertAlive();
        const ch = ledcChannels.get(Number(channelOrPin));
        if (ch && ch.pin !== undefined) {
          const pinSpec = resolveRuntimePin(ch.pin);
          const ratio = Math.max(0, Math.min(1, Number(duty) / ch.maxVal));
          bridge.analogWrite(pinSpec.pinId, ratio);
          return;
        }
        const pinSpec = resolveRuntimePin(channelOrPin);
        const maxVal = ledcPinToMaxVal.get(pinSpec.pinId) ?? 255;
        const ratio = Math.max(0, Math.min(1, Number(duty) / maxVal));
        bridge.analogWrite(pinSpec.pinId, ratio);
      },

      createServo: () => {
        let attachedPinId: string | null = null;
        let currentAngle = 90;
        return {
          attach: (pin: string | number) => {
            assertAlive();
            const pinSpec = resolveRuntimePin(pin);
            attachedPinId = pinSpec.pinId;
            bridge.setPinMode(pinSpec.pinId, "OUTPUT");
            bridge.analogWrite(pinSpec.pinId, currentAngle / 180);
          },
          write: (angle: number) => {
            assertAlive();
            currentAngle = Math.max(0, Math.min(180, Number(angle) || 0));
            if (attachedPinId) {
              bridge.analogWrite(attachedPinId, currentAngle / 180);
            }
          },
          read: () => currentAngle,
          attached: () => attachedPinId !== null,
        };
      },

      delay: async (ms: number) => {
        delayCalledInTick = true;
        lastYieldAt = Date.now();
        await waitMs(Number(ms) || 0);
      },

      delayMicroseconds: async (us: number) => {
        const ms = (Number(us) || 0) / 1000;
        if (ms >= 1) {
          delayCalledInTick = true;
          await waitMs(ms);
        } else {
          assertAlive();
        }
      },

      millis: () => Date.now() - this.startTimeMs,
      micros: () => (Date.now() - this.startTimeMs) * 1000,
      map: (
        x: number,
        inMin: number,
        inMax: number,
        outMin: number,
        outMax: number
      ) => {
        if (inMax === inMin) return outMin;
        return Math.round(
          ((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin
        );
      },
      constrain: (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)),
      min: Math.min,
      max: Math.max,
      abs: Math.abs,
      random: (minOrMax: number, maxVal?: number) =>
        maxVal === undefined
          ? Math.floor(Math.random() * minOrMax)
          : Math.floor(minOrMax + Math.random() * (maxVal - minOrMax)),
      randomSeed: () => undefined,

      tick: async (line?: number) => {
        void line;
        assertAlive();
        if (Date.now() - lastYieldAt >= 16) {
          lastYieldAt = Date.now();
          await waitMs(0);
        }
      },

      Serial: {
        begin: (baud = spec.defaultBaud) => {
          assertAlive();
          bridge.onSerialBegin(Number(baud) || spec.defaultBaud);
        },
        print: (val: unknown = "") => {
          assertAlive();
          bridge.onSerialOutput(formatPrintVal(val));
        },
        println: (val: unknown = "") => {
          assertAlive();
          bridge.onSerialOutput(`${formatPrintVal(val)}\n`);
        },
        available: (): number => {
          assertAlive();
          return this.serialInputBuffer.length;
        },
        read: (): string | number => {
          assertAlive();
          if (this.serialInputBuffer.length === 0) return -1;
          return this.serialInputBuffer.shift() ?? -1;
        },
        readString: (): string => {
          assertAlive();
          const txt = this.serialInputBuffer.join("");
          this.serialInputBuffer = [];
          return txt;
        },
        readStringUntil: (terminator: string): string => {
          assertAlive();
          const idx = this.serialInputBuffer.indexOf(terminator);
          if (idx === -1) {
            const all = this.serialInputBuffer.join("");
            this.serialInputBuffer = [];
            return all;
          }
          const slice = this.serialInputBuffer.slice(0, idx).join("");
          this.serialInputBuffer.splice(0, idx + 1);
          return slice;
        },
      },

      WiFi: {
        begin: async (ssid?: string, pass?: string) => {
          void ssid;
          void pass;
          assertAlive();
          wifiConnected = false;
          await waitMs(450);
          wifiConnected = true;
        },
        status: () => {
          assertAlive();
          return wifiConnected ? 3 : 6;
        },
        localIP: () => (wifiConnected ? "192.168.4.12" : "0.0.0.0"),
      },
    };

    const totalSketchLines = code.split("\n").length;

    void (async () => {
      try {
        const factory = new Function("__rt", verified.transpiledJs!);
        const program = factory(rt) as {
          setup: (() => Promise<void>) | null;
          loop: (() => Promise<void>) | null;
        };

        if (program.setup) {
          await program.setup();
        }

        while (!controller.signal.aborted && this.running) {
          delayCalledInTick = false;
          if (program.loop) {
            await program.loop();
          }
          if (!delayCalledInTick) {
            await waitMs(32);
          } else {
            await waitMs(0);
          }
        }
      } catch (err) {
        if (err instanceof ExecutionStoppedError) return;
        const msg = err instanceof Error ? err.message : String(err);
        const explicitLine = (err as { sketchLine?: number }).sketchLine;
        const stack = err instanceof Error ? err.stack ?? "" : "";
        const m = /<anonymous>:(\d+):\d+|Function:(\d+):\d+/.exec(stack);
        const offset = getFunctionLineOffset();
        const mappedLine =
          explicitLine ??
          (m
            ? Math.max(1, Math.min(totalSketchLines, Number(m[1] ?? m[2]) - offset - 1))
            : 1);
        bridge.onDiagnostic({
          severity: "error",
          line: mappedLine,
          message: `Runtime error: ${msg}`,
        });
        this.stop();
      }
    })();

    return verified;
  }
}
