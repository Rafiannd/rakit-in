import { NextResponse } from "next/server";
import {
  runGroundedAiTutor,
  type McuTutorContext,
} from "@/lib/aiTutorService";

interface AiGuideRequestBody {
  question?: string;
  history?: { role: "user" | "tutor"; content: string }[];
  telemetry?: Record<string, unknown>;
  cbmSummary?: string;
  mcuContext?: McuTutorContext | null;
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

  const result = await runGroundedAiTutor({
    question,
    history: body.history,
    telemetry: body.telemetry,
    cbmSummary: body.cbmSummary,
    mcuContext: body.mcuContext,
    temperature: 0.4,
    maxOutputTokens: 768,
  });

  if (result.ok) {
    return NextResponse.json({
      fallback: false,
      guarded: result.guarded,
      layer: result.layer,
      reply: result.reply,
    });
  }

  if (result.reason === "NO_API_KEY") {
    return NextResponse.json(
      { fallback: true, reason: result.reason },
      { status: 200 }
    );
  }

  return NextResponse.json(
    {
      fallback: true,
      reason: result.reason,
      error: result.error,
    },
    { status: 503 }
  );
}
