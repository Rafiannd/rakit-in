import { NextResponse } from "next/server";
import {
  AllKeysFailedError,
  GeminiRequestError,
  NoApiKeysError,
  generateWithFailover,
  type GeminiContent,
} from "@/lib/geminiManager";
import {
  buildGroundedSystemInstruction,
  evaluateRagGuardrail,
  formatRagContextBlock,
  retrieveRagSnippets,
} from "@/lib/ragKnowledgeBase";

interface ChatRequestBody {
  message?: string;
  history?: { role: "user" | "model" | "tutor" | "assistant"; content: string }[];
  systemInstruction?: string;
  model?: string;
}

const FRIENDLY_503 =
  "Asisten AI sedang sibuk. Silakan coba lagi dalam beberapa saat.";

/**
 * POST /api/chat  { message, history?, systemInstruction?, model? }
 * -> 200 { reply, model } | 400 | 503 { error }
 */
export async function POST(request: Request) {
  let body: ChatRequestBody;
  try {
    body = (await request.json()) as ChatRequestBody;
  } catch {
    return NextResponse.json({ error: "Body JSON tidak valid." }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json({ error: "Field 'message' wajib diisi." }, { status: 400 });
  }

  const guard = evaluateRagGuardrail(message, {
    hasCircuitContext: false,
    history: Array.isArray(body.history) ? body.history : undefined,
  });
  if (!guard.allowed && guard.refusalReply) {
    return NextResponse.json({
      reply: guard.refusalReply,
      guarded: true,
      model: "rag-guardrail",
    });
  }

  const ragDocs = retrieveRagSnippets(message, undefined, 4);
  const groundedPrompt = [
    "=== REFERENSI PENGETAHUAN RAKIT.IN (RAG) ===",
    formatRagContextBlock(ragDocs),
    "",
    `=== PERTANYAAN PENGGUNA ===\n${message.slice(0, 4000)}`,
  ].join("\n");

  const extraInstruction =
    typeof body.systemInstruction === "string" && body.systemInstruction.trim()
      ? `\n\nKONTEKS TAMBAHAN:\n${body.systemInstruction.trim().slice(0, 1500)}`
      : "";

  const history: GeminiContent[] = Array.isArray(body.history)
    ? body.history.slice(-10).map((m) => ({
        role: m.role === "user" ? "user" : "model",
        parts: [{ text: String(m.content ?? "").slice(0, 2000) }],
      }))
    : [];

  try {
    const result = await generateWithFailover({
      model: typeof body.model === "string" ? body.model : undefined,
      systemInstruction: `${buildGroundedSystemInstruction(guard.autoAssemblyRequested)}${extraInstruction}`,
      contents: [...history, { role: "user", parts: [{ text: groundedPrompt }] }],
    });
    return NextResponse.json({ reply: result.text, model: result.model });
  } catch (err) {
    if (err instanceof GeminiRequestError) {
      return NextResponse.json({ error: "Permintaan tidak dapat diproses." }, { status: 400 });
    }
    if (err instanceof NoApiKeysError || err instanceof AllKeysFailedError) {
      return NextResponse.json({ error: FRIENDLY_503 }, { status: 503 });
    }
    return NextResponse.json({ error: FRIENDLY_503 }, { status: 503 });
  }
}
