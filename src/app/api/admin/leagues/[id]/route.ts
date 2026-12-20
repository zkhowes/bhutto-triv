import { NextRequest, NextResponse } from "next/server";
import { audited, requireSuperAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { deleteLeagueCascade } from "@/lib/league-delete";

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { session, error } = await requireSuperAdmin();
  if (error) return error;

  const leagueId = params.id;
  const body = await req.json();
  const { name } = body;

  if (!name || typeof name !== "string" || name.trim().length === 0) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const league = await prisma.league.findUnique({ where: { id: leagueId } });
  if (!league) {
    return NextResponse.json({ error: "League not found" }, { status: 404 });
  }

  return audited(session.user.id, "rename", "league", leagueId, async () => {
    const updated = await prisma.league.update({
      where: { id: leagueId },
      data: { name: name.trim() },
    });

    return NextResponse.json({ id: updated.id, name: updated.name });
  });
}

export async function DELETE(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { session, error } = await requireSuperAdmin();
  if (error) return error;

  const leagueId = params.id;
  const league = await prisma.league.findUnique({ where: { id: leagueId } });
  if (!league) {
    return NextResponse.json({ error: "League not found" }, { status: 404 });
  }

  const body = await _req.json().catch(() => null);
  if (body?.name !== league.name) return NextResponse.json({ error: "League name must match" }, { status: 409 });
  return audited(session.user.id, "delete", "league", leagueId, async () => {
    // Clean up fake user records created for test players
    const fakePlayers = await prisma.leaguePlayer.findMany({
      where: { leagueId, isFake: true },
    });
    const fakeUserIds = fakePlayers.map((p) => p.userId);

    try {
      await deleteLeagueCascade(leagueId);
    } catch (err) {
      console.error("Admin league delete failed", leagueId, err);
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to delete league" },
        { status: 500 }
      );
    }

    if (fakeUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: fakeUserIds } } });
    }

    return NextResponse.json({ deleted: true });
  });
}
