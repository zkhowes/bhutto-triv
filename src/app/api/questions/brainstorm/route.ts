import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { brainstormSeeds } from "@/lib/brainstorm";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!rateLimit(`ai:${session.user.id}`, 10, 60).allowed) {
    return NextResponse.json({ error: "Too many ideas at once. Try again in a minute." }, { status: 429 });
  }
  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  const avoid = Array.isArray(body?.avoid) ? body.avoid.filter((a: unknown) => typeof a === "string").map((a: string) => a.slice(0, 200)).slice(-12) : [];
  const steer = typeof body?.steer === "string" ? body.steer.slice(0, 120) : "";
  if (!topic || topic.length > 120) return NextResponse.json({ error: "Name a topic in a few words." }, { status: 400 });
  try {
    return NextResponse.json(await brainstormSeeds(topic, avoid, steer));
  } catch {
    return NextResponse.json({ error: "No ideas came back. Try again or name a different topic." }, { status: 502 });
  }
}
