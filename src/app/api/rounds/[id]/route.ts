import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { buildRoundPayload } from "@/lib/round-payload";

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { status, body } = await buildRoundPayload(params.id, {
    userId: session.user.id,
    isSuperAdmin: session.user.isSuperAdmin,
    actAsPlayerId: new URL(req.url).searchParams.get("actAs"),
  });
  return NextResponse.json(body, { status });
}
