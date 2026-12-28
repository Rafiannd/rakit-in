import {
  generateWithFailover,
  parseGeminiKeys,
  type GeminiContent,
} from "@/lib/geminiManager";
import {
  buildGroundedSystemInstruction,
  evaluateRagGuardrail,
  formatRagContextBlock,
  retrieveRagSnippets,
} from "@/lib/ragKnowledgeBase";

export interface McuTutorContext {
  board: "arduino-uno" | "esp32-devkit";
  code: string;
  diagnostics?: Array<{
    line: number;
    message: string;
    severity: "error" | "warning" | "info";
  }>;
}

export interface GroundedAiTutorInput {
  question: string;
  history?: Array<{ role: string; content: string }>;
  telemetry?: Record<string, unknown>;
  cbmSummary?: string;
  mcuContext?: McuTutorContext | null;
  extraSystemInstruction?: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
}

export type GroundedAiTutorResult =
  | {
      ok: true;
      guarded: boolean;
      layer: "gemini-online" | "rag-guardrail";
      reply: string;
      model?: string;
    }
  | {
      ok: false;
      reason: "NO_API_KEY" | "GEMINI_ALL_KEYS_FAILED";
      error: string;
    };

function formatMcuContextBlock(mcuContext?: McuTutorContext | null): string {
  if (!mcuContext) return "";
  const codeTrimmed = (mcuContext.code ?? "").trim();
  const diags = Array.isArray(mcuContext.diagnostics) ? mcuContext.diagnostics : [];
  if (!codeTrimmed && diags.length === 0) return "";

  const lines: string[] = [
    "=== KODE & DIAGNOSTIK MCU SISWA ===",
    `Board aktif: ${mcuContext.board === "esp32-devkit" ? "ESP32 DevKit V1" : "Arduino Uno R3"}`,
  ];

  if (diags.length > 0) {
    lines.push("Error / Peringatan Editor:");
    for (const d of diags.slice(0, 8)) {
      lines.push(`- [${d.severity.toUpperCase()}] Baris ${d.line}: ${d.message}`);
    }
  } else {
    lines.push("Error / Peringatan Editor: Tidak ada error yang tercatat.");
  }

  if (codeTrimmed) {
    const numbered = codeTrimmed
      .slice(0, 4500)
      .split("\n")
      .map((ln, idx) => `${idx + 1}: ${ln}`)
      .join("\n");
    lines.push("Kode Sketch Aktif:\n```cpp\n" + numbered + "\n```");
  }

  return lines.join("\n");
}

export async function runGroundedAiTutor(
  input: GroundedAiTutorInput
): Promise<GroundedAiTutorResult> {
  const question = input.question.trim();

  const guard = evaluateRagGuardrail(question, {
    hasCircuitContext: Boolean(input.telemetry || input.mcuContext),
    history: input.history,
  });

  if (!guard.allowed && guard.refusalReply) {
    return {
      ok: true,
      guarded: true,
      layer: "rag-guardrail",
      reply: guard.refusalReply,
      model: "rag-guardrail",
    };
  }

  if (parseGeminiKeys().length === 0) {
    return {
      ok: false,
      reason: "NO_API_KEY",
      error: "Kunci API AI belum dikonfigurasi.",
    };
  }

  const recentHistory: GeminiContent[] = Array.isArray(input.history)
    ? input.history.slice(-8).map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: String(m.content ?? "").slice(0, 1500) }],
      }))
    : [];

  const ragDocs = retrieveRagSnippets(question, input.telemetry, 4);
  const ragBlock = formatRagContextBlock(ragDocs);
  const mcuBlock = formatMcuContextBlock(input.mcuContext);

  const sections = [
    "=== REFERENSI PENGETAHUAN RAKIT.IN (RAG) ===",
    ragBlock,
  ];

  if (input.telemetry) {
    sections.push(
      "",
      "=== TELEMETRI RANGKAIAN SISWA (LIVE MNA) ===",
      JSON.stringify(input.telemetry, null, 2)
    );
  }

  if (mcuBlock) {
    sections.push("", mcuBlock);
  }

  if (input.cbmSummary) {
    sections.push("", "=== ANALISIS CBM OFFLINE ===", input.cbmSummary);
  }

  sections.push("", `=== PERTANYAAN SISWA ===\n${question.slice(0, 4000)}`);

  const extra =
    input.extraSystemInstruction && input.extraSystemInstruction.trim()
      ? `\n\nKONTEKS TAMBAHAN:\n${input.extraSystemInstruction.trim().slice(0, 1500)}`
      : "";

  try {
    const result = await generateWithFailover({
      model: input.model,
      systemInstruction: `${buildGroundedSystemInstruction(guard.autoAssemblyRequested)}${extra}`,
      contents: [
        ...recentHistory,
        { role: "user", parts: [{ text: sections.join("\n") }] },
      ],
      temperature: input.temperature ?? 0.4,
      maxOutputTokens: input.maxOutputTokens ?? 768,
    });

    return {
      ok: true,
      guarded: false,
      layer: "gemini-online",
      reply: result.text,
      model: result.model,
    };
  } catch {
    return {
      ok: false,
      reason: "GEMINI_ALL_KEYS_FAILED",
      error: "Asisten AI sedang sibuk. Silakan coba lagi dalam beberapa saat.",
    };
  }
}
