import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { buildFromSeed, isSeed } from "@/lib/brainstorm";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!rateLimit(`ai:${session.user.id}`, 10, 60).allowed) {
    return NextResponse.json({ error: "Too many requests at once. Try again in a minute." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === "string" ? body.topic.trim().slice(0, 120) : "";
  if (!isSeed(body?.seed)) return NextResponse.json({ error: "Pick one of the ideas." }, { status: 400 });
  try {
    return NextResponse.json({ question: await buildFromSeed(body.seed, topic) });
  } catch {
    return NextResponse.json({ error: "That idea didn't make a playable question. Pick another or try again." }, { status: 502 });
  }
}
