import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { nanoid } from "nanoid";
import { isShareType } from "@/lib/share-snapshot";

// POST - Create shareable link
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { leagueId, type, entityId } = await req.json();

  if (!leagueId || !isShareType(type)) {
    return NextResponse.json(
      { error: "Invalid share request" },
      { status: 400 }
    );
  }

  if (["game", "round", "season"].includes(type) && !entityId) {
    return NextResponse.json({ error: "This share type requires an entity" }, { status: 400 });
  }

  // Verify user is a member of the league
  const membership = await prisma.leaguePlayer.findFirst({
    where: { leagueId, userId: session.user.id, isActive: true },
  });
  if (!membership) {
    return NextResponse.json({ error: "Not a member of this league" }, { status: 403 });
  }

  // Prevent a member from creating a valid-looking link to an entity in a
  // different league. The public endpoint repeats these checks defensively.
  if (type === "game") {
    const game = await prisma.game.findFirst({
      where: { id: entityId, season: { leagueId } },
      select: { id: true },
    });
    if (!game) return NextResponse.json({ error: "Game not found in this league" }, { status: 404 });
  } else if (type === "round") {
    const round = await prisma.round.findFirst({
      where: { id: entityId, game: { season: { leagueId } } },
      select: { id: true },
    });
    if (!round) return NextResponse.json({ error: "Round not found in this league" }, { status: 404 });
  } else if (type === "season") {
    const season = await prisma.season.findFirst({
      where: { id: entityId, leagueId },
      select: { id: true },
    });
    if (!season) return NextResponse.json({ error: "Season not found in this league" }, { status: 404 });
  }

  const existing = await prisma.shareableLink.findFirst({
    where: {
      leagueId,
      type,
      entityId: entityId ?? null,
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { createdAt: "desc" },
  });

  const link = existing ?? await prisma.shareableLink.create({
    data: { leagueId, type, token: nanoid(21), entityId: entityId ?? null },
  });

  return NextResponse.json({
    token: link.token,
    url: `${req.nextUrl.origin}/share/${link.token}`,
  });
}
