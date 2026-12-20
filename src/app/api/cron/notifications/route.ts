import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyAboutToBeSkipped, notifyActionReminder, notifyAutoSkipWarning, notifyAutoSkipped, notifyAutoCloseWarning, notifyAutoClosedRound, queuedSmsRecipient } from "@/lib/notifications";
import { randomUUID } from "node:crypto";
import { skipPlayerTurn, closeRound } from "@/lib/game-engine";
import { deferredSkipDeadline, isInQuietHours, type QuietHoursConfig } from "@/lib/quiet-hours";
import { sendSms } from "@/lib/sms";

const DEFAULT_TZ = "America/Los_Angeles";
const playableLeague = { isActive: true, type: { not: "test" } };
export const maxDuration = 240;

interface LeagueQuietCtx {
  config: QuietHoursConfig;
  timezone: string;
}

/**
 * Vercel calls this sweep every 15 minutes.
 *
 * 0. "Flush queued SMS" — sends notifications whose smsScheduledFor has passed
 *    AND whose league is no longer in quiet hours.
 * 1. "About to be skipped" — last player without bet+answer, deadline 30–90 min away
 * 2. "Action reminder" — round stale 24+ hours, reminds whoever is blocking progress
 * 3. "Auto-skip" — for leagues with autoSkipEnabled: skip at-bat players whose
 *    deferredSkipDeadline has passed (24h, deferred past quiet hours if needed)
 * 3b. "Auto-close" — for answering rounds: same logic
 *
 * Paused rounds (round.pausedAt != null) are excluded from sections 3 and 3b.
 */
export async function GET(request: NextRequest) {
  // Authenticate cron requests — always require secret
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret) {
    return NextResponse.json({ error: "Cron secret not configured" }, { status: 500 });
  }
  const secret = request.headers.get("x-cron-secret") ?? request.nextUrl.searchParams.get("secret");
  const bearer = request.headers.get("authorization");
  if (secret !== cronSecret && bearer !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const owner = randomUUID();
  // Atomic across hosts, including scheduled and manually dispatched invocations.
  // Five minutes exceeds the route's four-minute runtime limit.
  const acquired = await prisma.$executeRaw`
    INSERT INTO "SchedulerLease" ("name", "owner", "expiresAt")
    VALUES ('notifications', ${owner}, NOW() + INTERVAL '5 minutes')
    ON CONFLICT ("name") DO UPDATE SET "owner" = EXCLUDED."owner", "expiresAt" = EXCLUDED."expiresAt"
    WHERE "SchedulerLease"."expiresAt" <= NOW()
  `;
  if (!acquired) return NextResponse.json({ success: true, skipped: "sweep in progress" });
  try {
    return await sweep(new Date());
  } finally {
    await prisma.schedulerLease.deleteMany({ where: { name: "notifications", owner } });
  }
}

async function sweep(now: Date) {
  let progressionErrors = 0;
  let notificationsSent = 0;
  let queuedFlushed = 0;

  // ─── 0. Flush queued SMS whose scheduledFor has passed ──────────────────────
  // Re-checks current quiet-hours state per league — if the commissioner extended
  // quiet hours after queueing, leave the message queued until the next sweep.
  const queued = await prisma.notification.findMany({
    where: {
      archived: false, smsStatus: "queued",
      smsScheduledFor: { lte: now },
    },
    select: {
      id: true,
      title: true,
      type: true,
      leagueId: true,
      userId: true,
    },
    take: 100,
  });

  const leagueQuietCache = new Map<string, LeagueQuietCtx | null>();
  async function getLeagueQuietCtx(leagueId: string | null): Promise<LeagueQuietCtx | null> {
    if (!leagueId) return null;
    if (leagueQuietCache.has(leagueId)) return leagueQuietCache.get(leagueId)!;
    const league = await prisma.league.findUnique({
      where: { id: leagueId },
      select: { quietHoursEnabled: true, quietHoursStart: true, quietHoursEnd: true },
    });
    if (!league) {
      leagueQuietCache.set(leagueId, null);
      return null;
    }
    const comm = await prisma.leaguePlayer.findFirst({
      where: { leagueId, role: "commissioner", isActive: true },
      select: { user: { select: { timezone: true } } },
    });
    const ctx: LeagueQuietCtx = {
      config: league,
      timezone: comm?.user?.timezone ?? DEFAULT_TZ,
    };
    leagueQuietCache.set(leagueId, ctx);
    return ctx;
  }

  for (const n of queued) {
    const quietCtx = await getLeagueQuietCtx(n.leagueId);
    if (quietCtx && isInQuietHours(now, quietCtx.config, quietCtx.timezone)) {
      // Still in quiet hours (commissioner extended) — leave queued, next sweep will retry.
      continue;
    }
    const recipient = await queuedSmsRecipient(n.userId, n.leagueId, n.type);
    if (!recipient) {
      await prisma.notification.updateMany({
        where: { id: n.id, archived: false, smsStatus: "queued" },
        data: { smsStatus: null, smsScheduledFor: null, suppressionReason: "Recipient no longer eligible" },
      });
      continue;
    }
    // Claim before contacting the provider. A crash after acceptance must
    // never cause the next sweep to send the same text again.
    const claimed = await prisma.notification.updateMany({
      where: { id: n.id, archived: false, smsStatus: "queued" },
      data: { smsStatus: "sending", smsScheduledFor: null },
    });
    if (!claimed.count) continue;
    const appUrl = process.env.NEXTAUTH_URL ?? "";
    const clickUrl = `${appUrl}/api/notifications/click/${n.id}`;
    const smsBody = `${n.title}\n${clickUrl}`;
    const result = await sendSms(recipient, smsBody);
    await prisma.notification.updateMany({
      where: { id: n.id },
      data: {
        smsStatus: result.success ? "sent" : "failed",
        smsSentAt: result.success ? new Date() : null,
        smsScheduledFor: null,
      },
    });
    if (result.success) queuedFlushed++;
  }

  // ─── 1. About to be skipped (existing) ──────────────────────────────────────

  const windowStart = new Date(now.getTime() + 30 * 60 * 1000);  // 30 min from now
  const windowEnd = new Date(now.getTime() + 90 * 60 * 1000);    // 90 min from now

  // Find active rounds in the category_revealed state approaching deadline
  const approachingRounds = await prisma.round.findMany({
    where: {
      status: "category_revealed",
      pausedAt: null,
      game: { status: "active", season: { status: "active", league: playableLeague } },
      deadlineAt: {
        gte: windowStart,
        lte: windowEnd,
      },
    },
    include: {
      answers: {
        select: { leaguePlayerId: true, betPlacedAt: true, answeredAt: true },
      },
      game: {
        include: {
          playerStates: {
            where: { isEliminated: false },
            select: { leaguePlayerId: true },
          },
        },
      },
    },
  });

  for (const round of approachingRounds) {
    // Find players who haven't completed both bet+answer
    const incompletePlayerIds = round.game.playerStates
      .filter((ps) => {
        // Skip at-bat player (they don't bet/answer their own question)
        if (ps.leaguePlayerId === round.atBatPlayerId) return false;

        const answer = round.answers.find((a) => a.leaguePlayerId === ps.leaguePlayerId);
        // Incomplete if: no answer record, or no bet, or no answer submitted
        return !answer || !answer.betPlacedAt || !answer.answeredAt;
      })
      .map((ps) => ps.leaguePlayerId);

    if (incompletePlayerIds.length === 0) continue;

    // Only notify the single last holdout (as per requirements)
    // If multiple players are incomplete, notify only the one who hasn't even bet
    // (the "furthest behind" player)
    const noBetIds = incompletePlayerIds.filter((id) => {
      const answer = round.answers.find((a) => a.leaguePlayerId === id);
      return !answer || !answer.betPlacedAt;
    });

    const targetId = noBetIds.length > 0 ? noBetIds[0] : incompletePlayerIds[0];

    await notifyAboutToBeSkipped(round.id, targetId);
    notificationsSent++;
  }

  // ─── 2. 24-hour action reminders ────────────────────────────────────────────
  // Deadline = round.updatedAt + 24h, deferred to quiet-end + 1h if it lands
  // inside the league's quiet hours — same rule as auto-skip (§3) so in-app
  // reminders don't appear with a 3am timestamp while SMS waits at the gate.

  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  // §3/§3b widen eligibility by 1h so a round enters the auto-skip / auto-close
  // sweep ~1h before its natural deadline — giving the cron (15-min cadence) up
  // to ~4 ticks to fire the warning before the close. The actual close still
  // gates on the full deferredSkipDeadline (updatedAt + 24h, quiet-hours-deferred).
  const twentyThreeHoursAgo = new Date(now.getTime() - 23 * 60 * 60 * 1000);
  const WARN_LEAD_MS = 60 * 60 * 1000; // warn when within 1h of the deadline

  // 2a. Awaiting question — at-bat player hasn't submitted after 24h
  const staleAwaitingQuestion = await prisma.round.findMany({
    where: {
      status: "awaiting_question",
      updatedAt: { lte: twentyFourHoursAgo },
      pausedAt: null,
      game: { status: "active", season: { status: "active", league: { ...playableLeague, autoSkipEnabled: false } } },
    },
    select: {
      id: true,
      updatedAt: true,
      atBatPlayerId: true,
      game: { select: { season: { select: { league: { select: { id: true } } } } } },
    },
    take: 50,
  });

  for (const round of staleAwaitingQuestion) {
    if (!round.atBatPlayerId) continue;
    const leagueId = round.game.season.league.id;
    const quietCtx = await getLeagueQuietCtx(leagueId);
    const tz = quietCtx?.timezone ?? DEFAULT_TZ;
    const cfg: QuietHoursConfig = quietCtx?.config ?? {
      quietHoursEnabled: false,
      quietHoursStart: 0,
      quietHoursEnd: 0,
    };
    if (now < deferredSkipDeadline(round.updatedAt, cfg, tz)) continue;
    await notifyActionReminder(round.id, round.atBatPlayerId, "question");
    notificationsSent++;
  }

  // 2b. Question submitted / category revealed — players haven't answered after 24h
  const staleAwaitingAnswers = await prisma.round.findMany({
    where: {
      status: { in: ["question_submitted", "category_revealed"] },
      updatedAt: { lte: twentyFourHoursAgo },
      pausedAt: null,
      game: { status: "active", season: { status: "active", league: { ...playableLeague, autoSkipEnabled: false } } },
    },
    include: {
      answers: {
        select: { leaguePlayerId: true, betPlacedAt: true, answeredAt: true },
      },
      game: {
        include: {
          playerStates: {
            select: { leaguePlayerId: true, isEliminated: true },
          },
          season: { select: { league: { select: { id: true } } } },
        },
      },
    },
    take: 50,
  });

  for (const round of staleAwaitingAnswers) {
    const leagueId = round.game.season.league.id;
    const quietCtx = await getLeagueQuietCtx(leagueId);
    const tz = quietCtx?.timezone ?? DEFAULT_TZ;
    const cfg: QuietHoursConfig = quietCtx?.config ?? {
      quietHoursEnabled: false,
      quietHoursStart: 0,
      quietHoursEnd: 0,
    };
    if (now < deferredSkipDeadline(round.updatedAt, cfg, tz)) continue;

    const incompletePlayerIds = round.game.playerStates
      .filter((ps) => {
        if (ps.leaguePlayerId === round.atBatPlayerId) return false;
        const answer = round.answers.find((a) => a.leaguePlayerId === ps.leaguePlayerId);
        // Busted players don't bet — they only need to answer to bank a +1 next-game bonus.
        if (ps.isEliminated) return !answer || !answer.answeredAt;
        return !answer || !answer.betPlacedAt || !answer.answeredAt;
      })
      .map((ps) => ps.leaguePlayerId);

    for (const playerId of incompletePlayerIds) {
      await notifyActionReminder(round.id, playerId, "answer");
      notificationsSent++;
    }
  }

  // ─── 3. Auto-skip (leagues with autoSkipEnabled) ─────────────────────────────
  // Skip at-bat players whose deferred skip deadline has passed.
  // Deadline = round.updatedAt + 24h, OR if that lands in quiet hours,
  // quiet-end + 1h so the player gets the morning ping AND an hour to act.

  let autoSkipsPerformed = 0;
  let autoSkipWarningsSent = 0;

  const autoSkipStaleRounds = await prisma.round.findMany({
    where: {
      status: "awaiting_question",
      updatedAt: { lte: twentyThreeHoursAgo },
      pausedAt: null,
      game: {
        status: "active",
        season: { status: "active", league: { ...playableLeague, autoSkipEnabled: true } },
      },
    },
    select: {
      id: true,
      updatedAt: true,
      atBatPlayerId: true,
      game: {
        select: {
          season: {
            select: {
              league: {
                select: { id: true, quietHoursEnabled: true, quietHoursStart: true, quietHoursEnd: true },
              },
            },
          },
        },
      },
    },
    take: 50,
  });

  for (const round of autoSkipStaleRounds) {
    if (!round.atBatPlayerId) continue;

    // Look up the user ID for the at-bat player
    const atBatPlayer = await prisma.leaguePlayer.findUnique({
      where: { id: round.atBatPlayerId },
      select: { userId: true, isFake: true },
    });
    if (!atBatPlayer || atBatPlayer.isFake) continue;

    const league = round.game.season.league;
    const quietCtx = await getLeagueQuietCtx(league.id);
    const tz = quietCtx?.timezone ?? DEFAULT_TZ;
    const cfg: QuietHoursConfig = {
      quietHoursEnabled: league.quietHoursEnabled,
      quietHoursStart: league.quietHoursStart,
      quietHoursEnd: league.quietHoursEnd,
    };

    const effectiveDeadline = deferredSkipDeadline(round.updatedAt, cfg, tz);

    if (now >= effectiveDeadline) {
      // Time to skip
      try {
        await skipPlayerTurn(round.id, round.atBatPlayerId);
        await notifyAutoSkipped(round.id, round.atBatPlayerId);
        autoSkipsPerformed++;
        notificationsSent++;
      } catch (err) {
        progressionErrors++;
        console.error("[AutoSkip] Failed to skip player:", err);
      }
    } else if (effectiveDeadline.getTime() - now.getTime() <= WARN_LEAD_MS) {
      // Within 1h of the deadline — send the heads-up if not already sent.
      // notifyAutoSkipWarning dedupes per round/player, so it's safe across ticks.
      const existingWarning = await prisma.notification.findFirst({
        where: {
          roundId: round.id,
          userId: atBatPlayer.userId,
          type: "auto_skip_warning",
        },
        select: { id: true },
      });
      if (!existingWarning) {
        await notifyAutoSkipWarning(round.id, round.atBatPlayerId);
        notificationsSent++;
        autoSkipWarningsSent++;
      }
    }
    // else: more than 1h out (or quiet-hours-deferred) — too early to warn.
  }

  // ─── 3b. Auto-close stale answering rounds (leagues with autoSkipEnabled) ───
  // Same deferred-deadline logic for rounds in the answering phase.

  let autoClosesPerformed = 0;
  let autoCloseWarningsSent = 0;

  const autoCloseStaleRounds = await prisma.round.findMany({
    where: {
      status: { in: ["question_submitted", "category_revealed"] },
      updatedAt: { lte: twentyThreeHoursAgo },
      pausedAt: null,
      game: {
        status: "active",
        season: { status: "active", league: { ...playableLeague, autoSkipEnabled: true } },
      },
    },
    include: {
      question: { select: { id: true } },
      answers: {
        select: { leaguePlayerId: true, betPlacedAt: true, answeredAt: true },
      },
      game: {
        include: {
          playerStates: {
            where: { isEliminated: false },
            include: {
              leaguePlayer: { select: { isActive: true, isPaused: true, isFake: true, userId: true } },
            },
          },
          season: {
            select: {
              league: {
                select: { id: true, quietHoursEnabled: true, quietHoursStart: true, quietHoursEnd: true },
              },
            },
          },
        },
      },
    },
    take: 50,
  });

  for (const round of autoCloseStaleRounds) {
    // Find active, non-paused, non-eliminated, non-fake players who haven't answered
    const incompletePlayerIds = round.game.playerStates
      .filter((ps) => {
        if (ps.leaguePlayerId === round.atBatPlayerId) return false;
        if (!ps.leaguePlayer.isActive || ps.leaguePlayer.isPaused || ps.leaguePlayer.isFake) return false;
        const answer = round.answers.find((a) => a.leaguePlayerId === ps.leaguePlayerId);
        return !answer || !answer.betPlacedAt || !answer.answeredAt;
      })
      .map((ps) => ps.leaguePlayerId);

    if (incompletePlayerIds.length === 0) continue;

    const league = round.game.season.league;
    const quietCtx = await getLeagueQuietCtx(league.id);
    const tz = quietCtx?.timezone ?? DEFAULT_TZ;
    const cfg: QuietHoursConfig = {
      quietHoursEnabled: league.quietHoursEnabled,
      quietHoursStart: league.quietHoursStart,
      quietHoursEnd: league.quietHoursEnd,
    };

    const effectiveDeadline = deferredSkipDeadline(round.updatedAt, cfg, tz);

    if (now >= effectiveDeadline) {
      // closeRound creates absent RoundAnswers with the correct penalty
      try {
        await closeRound(round.id);
        await notifyAutoClosedRound(round.id);
        autoClosesPerformed++;
        notificationsSent++;
      } catch (err) {
        progressionErrors++;
        console.error("[AutoClose] Failed to auto-close round:", err);
      }
    } else if (effectiveDeadline.getTime() - now.getTime() <= WARN_LEAD_MS) {
      // Within 1h of the deadline — warn each incomplete player (once per round).
      const warnings = await prisma.notification.findMany({
        where: { roundId: round.id, type: "auto_close_warning" },
        select: { userId: true },
      });
      const warnedUsers = new Set(warnings.map((w) => w.userId));
      for (const ps of round.game.playerStates) {
        if (!incompletePlayerIds.includes(ps.leaguePlayerId) || warnedUsers.has(ps.leaguePlayer.userId)) continue;
        await notifyAutoCloseWarning(round.id, ps.leaguePlayerId);
        notificationsSent++;
        autoCloseWarningsSent++;
      }
    }
    // else: more than 1h out (or quiet-hours-deferred) — too early to warn.
  }

  return NextResponse.json({
    success: progressionErrors === 0,
    progressionErrors,
    queuedFlushed,
    approachingRoundsChecked: approachingRounds.length,
    staleRoundsChecked:
      staleAwaitingQuestion.length + staleAwaitingAnswers.length,
    autoSkipRoundsChecked: autoSkipStaleRounds.length,
    autoSkipsPerformed,
    autoSkipWarningsSent,
    autoCloseRoundsChecked: autoCloseStaleRounds.length,
    autoClosesPerformed,
    autoCloseWarningsSent,
    notificationsSent,
    timestamp: now.toISOString(),
  }, { status: progressionErrors ? 500 : 200 });
}
