import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { realUser } from "@/lib/admin-metrics";

export async function GET() {
  const { error } = await requireSuperAdmin();
  if (error) return error;
  const tests = await prisma.league.findMany({ where: { type: "test" }, select: { id: true } });
  const where = { user: realUser, OR: [{ leagueId: null }, { leagueId: { notIn: tests.map(l => l.id) } }] };
  const [groups, opened, settings, recent] = await Promise.all([
    prisma.notification.groupBy({ by: ["type", "smsStatus", "archived", "suppressionReason"], where, _count: true }),
    prisma.notification.findMany({ where: { ...where, smsStatus: "sent", clickedAt: { not: null } },
      select: { type: true, userId: true } }),
    prisma.globalSettings.findUnique({ where: { id: "singleton" } }),
    prisma.notification.findMany({ where, orderBy: { createdAt: "desc" }, take: 50,
      select: { id: true, type: true, title: true, userId: true, smsStatus: true, clickedAt: true, createdAt: true,
        user: { select: { nickname: true, name: true } } } }),
  ]);
  const byType = Array.from(new Set(groups.map(g => g.type)), type => {
    const rows = groups.filter(g => g.type === type);
    const count = (status?: string) => rows.filter(g => !status || g.smsStatus === status).reduce((n,g) => n + g._count, 0);
    const clicks = opened.filter(r => r.type === type);
    return { type, count: count(), smsCount: count("sent"), failed: count("failed"),
      clickCount: clicks.length, recipients: new Set(clicks.map(r => r.userId)).size };
  });
  const reasons: Record<string, number> = {};
  for (const group of groups) {
    if (group.smsStatus && !(group.archived && group.smsStatus === "queued")) continue;
    const reason = group.suppressionReason || (group.smsStatus === "queued" ? "Round ended" : "Unknown");
    reasons[reason] = (reasons[reason] ?? 0) + group._count;
  }
  const totalSms = byType.reduce((n,g) => n + g.smsCount, 0);
  return NextResponse.json({
    totalSent: byType.reduce((n,g) => n + g.count, 0), totalSms,
    failed: byType.reduce((n,g) => n + g.failed, 0),
    reasons, suppressed: Object.values(reasons).reduce((sum, count) => sum + count, 0),
    totalClicks: opened.length, recipients: new Set(opened.map(r => r.userId)).size,
    clickRate: totalSms ? 100 * opened.length / totalSms : null, byType,
    globalOverride: settings?.notificationOverride ?? "commissioner",
    recentNotifications: recent.map(({ user, ...n }) => ({ ...n, userNickname: user.nickname ?? user.name ?? "Unknown" })),
  });
}
