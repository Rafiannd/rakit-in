import { NextResponse } from "next/server";
import { runGroundedAiTutor } from "@/lib/aiTutorService";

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
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message) {
    return NextResponse.json(
      { error: "Field 'message' wajib diisi." },
      { status: 400 }
    );
  }

  const result = await runGroundedAiTutor({
    question: message,
    history: body.history,
    extraSystemInstruction: body.systemInstruction,
    model: typeof body.model === "string" ? body.model : undefined,
  });

  if (result.ok) {
    return NextResponse.json({
      reply: result.reply,
      guarded: result.guarded,
      model: result.model,
    });
  }

  return NextResponse.json({ error: FRIENDLY_503 }, { status: 503 });
}
