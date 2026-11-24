import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseLeagueSettingsUpdate } from "@/lib/league-settings";

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const leagueId = params.id;

  // Verify commissioner
  const commissioner = await prisma.leaguePlayer.findFirst({
    where: {
      leagueId,
      userId: session.user.id,
      role: "commissioner",
      isActive: true,
    },
  });

  if (!commissioner) {
    return NextResponse.json({ error: "Not authorized" }, { status: 403 });
  }

  // Check no active season (settings only editable between seasons)
  const activeSeason = await prisma.season.findFirst({
    where: {
      leagueId,
      status: "active",
    },
  });

  const body = await req.json();

  const parsed = parseLeagueSettingsUpdate(body, Boolean(activeSeason));
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const updateData = parsed.data;

  const league = await prisma.league.update({
    where: { id: leagueId },
    data: updateData,
  });

  // When autoSkipEnabled is toggled, notify all players
  if (updateData.autoSkipEnabled === true || updateData.autoSkipEnabled === false) {
    try {
      const players = await prisma.leaguePlayer.findMany({
        where: { leagueId, isActive: true, isFake: false },
        include: { user: { select: { id: true, phoneNumber: true } } },
      });

      const { createNotification } = await import("@/lib/notifications");
      const enabled = updateData.autoSkipEnabled === true;

      await Promise.all(
        players.map((p) =>
          createNotification({
            userId: p.user.id,
            leagueId,
            type: enabled ? "auto_skip_enabled" : "auto_skip_disabled",
            title: enabled ? "24-Hour Rule Enabled" : "24-Hour Rule Disabled",
            message: enabled
              ? `${league.name} now has the 24-hour rule. You'll be auto-skipped after 24h of inactivity (deferred past quiet hours). Stay on top of your rounds!`
              : `${league.name} no longer has the 24-hour rule. The commissioner will manually progress the game.`,
            destinationUrl: `/leagues/${leagueId}`,
            phoneNumber: p.user.phoneNumber ?? undefined,
          })
        )
      );
    } catch (err) {
      console.error("[Settings] Failed to send auto-skip notifications:", err);
    }
  }

  return NextResponse.json(league);
}
