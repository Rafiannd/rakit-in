import { NextResponse } from "next/server";
import { generateWithFailover, parseGeminiKeys } from "@/lib/geminiManager";
import {
  buildGroundedSystemInstruction,
  evaluateRagGuardrail,
  formatRagContextBlock,
  retrieveRagSnippets,
} from "@/lib/ragKnowledgeBase";

interface AiGuideRequestBody {
  question?: string;
  history?: { role: "user" | "tutor"; content: string }[];
  telemetry?: Record<string, unknown>;
  cbmSummary?: string;
}

export async function POST(request: Request) {
  let body: AiGuideRequestBody;
  try {
    body = (await request.json()) as AiGuideRequestBody;
  } catch {
    return NextResponse.json(
      { fallback: true, reason: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  if (!question) {
    return NextResponse.json(
      { fallback: true, reason: "EMPTY_QUESTION" },
      { status: 400 }
    );
  }

  const guard = evaluateRagGuardrail(question, {
    hasCircuitContext: Boolean(body.telemetry),
    history: body.history,
  });
  if (!guard.allowed && guard.refusalReply) {
    return NextResponse.json({
      fallback: false,
      guarded: true,
      layer: "rag-guardrail",
      reply: guard.refusalReply,
    });
  }

  if (parseGeminiKeys().length === 0) {
    return NextResponse.json(
      {
        fallback: true,
        reason: "NO_API_KEY",
      },
      { status: 200 }
    );
  }

  const recentHistory = Array.isArray(body.history)
    ? body.history.slice(-6).map((m) => ({
        role: (m.role === "tutor" ? "model" : "user") as "model" | "user",
        parts: [{ text: String(m.content).slice(0, 1200) }],
      }))
    : [];

  const ragDocs = retrieveRagSnippets(question, body.telemetry, 4);
  const ragBlock = formatRagContextBlock(ragDocs);

  const contextBlock = [
    "=== REFERENSI PENGETAHUAN RAKIT.IN (RAG) ===",
    ragBlock,
    "",
    "=== TELEMETRI RANGKAIAN SISWA (LIVE MNA) ===",
    JSON.stringify(body.telemetry ?? {}, null, 2),
    "",
    "=== ANALISIS CBM OFFLINE ===",
    body.cbmSummary || "Tidak ada catatan khusus.",
    "",
    `=== PERTANYAAN SISWA ===\n${question}`,
  ].join("\n");

  try {
    const result = await generateWithFailover({
      systemInstruction: buildGroundedSystemInstruction(guard.autoAssemblyRequested),
      contents: [
        ...recentHistory,
        { role: "user", parts: [{ text: contextBlock }] },
      ],
      temperature: 0.4,
      maxOutputTokens: 768,
    });

    return NextResponse.json({
      fallback: false,
      layer: "gemini-online",
      reply: result.text,
    });
  } catch {
    // All keys failed -> client gracefully falls back to Layer 1 (CBM Offline)
    return NextResponse.json(
      {
        fallback: true,
        reason: "GEMINI_ALL_KEYS_FAILED",
        error: "Asisten AI sedang sibuk. Silakan coba lagi dalam beberapa saat.",
      },
      { status: 503 }
    );
  }
}
