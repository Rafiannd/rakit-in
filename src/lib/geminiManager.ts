/**
 * Gemini Key Manager — Random Failover across many API keys.
 *
 * - Reads GEMINI_API_KEYS (comma separated) from the environment.
 * - Shuffles key order on every request (Fisher-Yates).
 * - Cooldown per key (Map): 429/503 -> 60s, invalid/blocked key (400/403) -> 10 min.
 * - If every key is cooling down, all keys are still tried in random order.
 * - Server-side only (never import from client components).
 */

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const COOLDOWN_RATE_LIMIT_MS = 60_000;
export const COOLDOWN_INVALID_KEY_MS = 10 * 60_000;

export interface GeminiContent {
  role: "user" | "model";
  parts: { text: string }[];
}

export interface GeminiRequest {
  contents: GeminiContent[];
  systemInstruction?: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  /** Per-key attempt timeout in ms (default 12000). */
  timeoutMs?: number;
}

export interface GeminiResult {
  text: string;
  model: string;
  /** Last 4 chars of the key that succeeded (safe to log). */
  keyTail: string;
  attempts: number;
}

/** Low-level single-key call. Injectable for tests. */
export type GeminiCaller = (
  apiKey: string,
  request: Required<Pick<GeminiRequest, "model">> & GeminiRequest
) => Promise<string>;

export class AllKeysFailedError extends Error {
  readonly code = "ALL_KEYS_FAILED";
  readonly attempts: number;
  constructor(message: string, attempts: number) {
    super(message);
    this.name = "AllKeysFailedError";
    this.attempts = attempts;
  }
}

export class NoApiKeysError extends Error {
  readonly code = "NO_API_KEYS";
  constructor() {
    super("GEMINI_API_KEYS belum dikonfigurasi.");
    this.name = "NoApiKeysError";
  }
}

/** A non-key problem (e.g. malformed request). Retrying other keys won't help. */
export class GeminiRequestError extends Error {
  readonly code = "BAD_REQUEST";
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "GeminiRequestError";
    this.status = status;
  }
}

const cooldownUntil = new Map<string, number>();

export function maskKey(key: string): string {
  return `****${key.slice(-4)}`;
}

function isPlaceholder(key: string): boolean {
  return !key || /^(your|isi|xxx|placeholder|changeme|api_key)/i.test(key);
}

/** Parse comma-separated keys (also accepts legacy GEMINI_API_KEY). */
export function parseGeminiKeys(
  raw: string | undefined = process.env.GEMINI_API_KEYS,
  legacy: string | undefined = process.env.GEMINI_API_KEY
): string[] {
  const merged = [raw ?? "", legacy ?? ""].join(",");
  const keys = merged
    .split(",")
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter((k) => k.length > 0 && !isPlaceholder(k));
  return Array.from(new Set(keys));
}

/** Fisher-Yates shuffle (returns a new array). */
export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isCoolingDown(key: string, now = Date.now()): boolean {
  const until = cooldownUntil.get(key);
  if (until === undefined) return false;
  if (until <= now) {
    cooldownUntil.delete(key);
    return false;
  }
  return true;
}

export function setCooldown(key: string, ms: number, now = Date.now()): void {
  cooldownUntil.set(key, now + ms);
}

export function resetCooldowns(): void {
  cooldownUntil.clear();
}

function extractStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") return undefined;
  const e = err as { status?: unknown; code?: unknown; message?: unknown };
  if (typeof e.status === "number") return e.status;
  if (typeof e.code === "number") return e.code;
  // @google/genai sometimes embeds the JSON body in message
  if (typeof e.message === "string") {
    const m = /"code"\s*:\s*(\d{3})/.exec(e.message) ?? /\b(4\d\d|5\d\d)\b/.exec(e.message);
    if (m) return Number(m[1]);
  }
  return undefined;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

type FailureKind =
  | { kind: "rate-limit" }
  | { kind: "invalid-key" }
  | { kind: "bad-request"; status: number }
  | { kind: "transient" };

function classify(err: unknown): FailureKind {
  const status = extractStatus(err);
  const msg = errorMessage(err);
  if (status === 429 || status === 503) return { kind: "rate-limit" };
  if (status === 403) return { kind: "invalid-key" };
  if (status === 400) {
    // 400 only means "bad key" when Google says so; otherwise the request itself is faulty.
    if (/api key|api_key|key not valid|invalid.*key/i.test(msg)) {
      return { kind: "invalid-key" };
    }
    return { kind: "bad-request", status };
  }
  return { kind: "transient" };
}

const defaultCaller: GeminiCaller = async (apiKey, request) => {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), request.timeoutMs ?? 12_000);
  try {
    const response = await ai.models.generateContent({
      model: request.model,
      contents: request.contents,
      config: {
        systemInstruction: request.systemInstruction,
        temperature: request.temperature,
        maxOutputTokens: request.maxOutputTokens,
        abortSignal: controller.signal,
      },
    });
    return (response.text ?? "").trim();
  } finally {
    clearTimeout(timer);
  }
};

export interface FailoverOptions {
  keys?: string[];
  caller?: GeminiCaller;
  log?: (message: string) => void;
}

/**
 * Generate content with random failover across all configured keys.
 */
export async function generateWithFailover(
  request: GeminiRequest,
  options: FailoverOptions = {}
): Promise<GeminiResult> {
  const keys = options.keys ?? parseGeminiKeys();
  if (keys.length === 0) throw new NoApiKeysError();

  const caller = options.caller ?? defaultCaller;
  const log = options.log ?? ((m: string) => console.warn(m));
  const model =
    request.model?.trim() || process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

  const available = keys.filter((k) => !isCoolingDown(k));
  let candidates: string[];
  if (available.length > 0) {
    candidates = shuffle(available);
  } else {
    log("[Gemini] Semua key sedang cooldown — mencoba semua key secara acak (fallback terakhir).");
    candidates = shuffle(keys);
  }

  let attempts = 0;
  let lastError = "unknown";

  for (let i = 0; i < candidates.length; i++) {
    const key = candidates[i];
    attempts++;
    try {
      const text = await caller(key, { ...request, model });
      if (!text) {
        // Empty answer (e.g. safety block): treat as transient and try another key.
        lastError = "EMPTY_REPLY";
        log(`[Gemini] Key ${maskKey(key)} mengembalikan balasan kosong. Failover...`);
        continue;
      }
      cooldownUntil.delete(key);
      return { text, model, keyTail: key.slice(-4), attempts };
    } catch (err) {
      const failure = classify(err);
      lastError = errorMessage(err).slice(0, 160);
      const hasNext = i < candidates.length - 1;

      if (failure.kind === "bad-request") {
        throw new GeminiRequestError(lastError, failure.status);
      }
      if (failure.kind === "rate-limit") {
        setCooldown(key, COOLDOWN_RATE_LIMIT_MS);
        log(
          `[Gemini] Key ${maskKey(key)} rate-limit/overload (429/503) — cooldown 60 detik.${hasNext ? " Failover ke key acak berikutnya..." : ""}`
        );
      } else if (failure.kind === "invalid-key") {
        setCooldown(key, COOLDOWN_INVALID_KEY_MS);
        log(
          `[Gemini] Key ${maskKey(key)} tidak valid/diblokir (400/403) — cooldown 10 menit.${hasNext ? " Failover ke key acak berikutnya..." : ""}`
        );
      } else {
        log(
          `[Gemini] Key ${maskKey(key)} gagal (${lastError.slice(0, 60)}).${hasNext ? " Failover ke key acak berikutnya..." : ""}`
        );
      }
    }
  }

  throw new AllKeysFailedError(
    `Semua API key Gemini gagal (${attempts} percobaan). Error terakhir: ${lastError}`,
    attempts
  );
}
