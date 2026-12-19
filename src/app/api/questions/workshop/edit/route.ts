import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { editWorkshopQuestion } from "@/lib/ai";
import type { WorkshopVariation } from "@/lib/ai";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_WORKSHOP_TEXT, readWorkshopHistory } from "@/lib/workshop-context";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = rateLimit(`ai:${session.user.id}`, 10, 60);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Try again shortly." }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const { question, instruction, alternatives } = body ?? {};
  const history = readWorkshopHistory(body?.history);

  if (!question || typeof question !== "object" || !history || typeof instruction !== "string" || !instruction.trim() || instruction.length > MAX_WORKSHOP_TEXT) {
    return NextResponse.json(
      { error: "Question and instruction are required" },
      { status: 400 }
    );
  }

  try {
    const response = await editWorkshopQuestion(
      question as WorkshopVariation,
      instruction,
      history,
      alternatives === true
    );
    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      { error: "The Monk is in silent retreat. Try again shortly." },
      { status: 500 }
    );
  }
}
