import { multiProblem } from "@/lib/multi-select";
import { playedIn, replayRoot, ReplayConflict } from "@/lib/replay";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateOrderingPayload } from "@/lib/question-validation";

// Block enabling auto-submit on a structured draft that wouldn't pass submit-time
// validation — otherwise auto-submit fires at round start, silently fails (logged
// only to server console), and the at-bat player has to manually re-submit.
function choiceProblemForAutoSubmit(d: {
  answerFormat?: string | null;
  category?: string | null;
  questionText?: string | null;
  correctOption?: unknown;
  orderingItems?: unknown;
  orderingCorrectOrder?: unknown;
  orderingDirection?: string | null;
  orderingItemValues?: unknown;
}): string | null {
  if (d.answerFormat === "multi_select") return multiProblem(d.orderingItems, d.correctOption);
  if (d.answerFormat !== "ordering") return null;
  const items = Array.isArray(d.orderingItems) ? d.orderingItems : null;
  const order = Array.isArray(d.orderingCorrectOrder) ? d.orderingCorrectOrder : null;
  const values = Array.isArray(d.orderingItemValues) ? d.orderingItemValues : null;
  return validateOrderingPayload({
    category: d.category ?? "",
    questionText: d.questionText ?? "",
    answerFormat: "ordering",
    orderingItems: items as string[] | undefined ?? undefined,
    orderingCorrectOrder: order as number[] | undefined ?? undefined,
    orderingDirection: d.orderingDirection ?? undefined,
    orderingItemValues: values as Array<string | number | null> | undefined ?? undefined,
  });
}

// GET - List user's drafts
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const drafts = await prisma.questionDraft.findMany({
    where: { userId: session.user.id },
    orderBy: { updatedAt: "desc" },
    take: 100,
  });

  const roundId = req.nextUrl.searchParams.get("roundId");
  if (!roundId) return NextResponse.json(drafts);
  const round = await prisma.round.findUnique({ where: { id: roundId }, select: {
    atBatPlayerId: true, game: { select: { season: { select: { leagueId: true } } } },
  } });
  const leagueId = round?.game.season.leagueId;
  if (!leagueId || !round.atBatPlayerId || !await prisma.leaguePlayer.findFirst({
    where: { id: round.atBatPlayerId, userId: session.user.id, leagueId, isActive: true },
  })) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const used = await playedIn(prisma, leagueId);
  return NextResponse.json(await Promise.all(drafts.map(async draft => {
    try {
      const root = await replayRoot(prisma, draft.originalQuestionId, session.user.id, draft.imageUrl);
      return { ...draft, blocked: used({ ...draft, originalQuestionId: root }) ? "Already played in this league" : null };
    } catch (error) {
      if (!(error instanceof ReplayConflict)) throw error;
      return { ...draft, blocked: error.message };
    }
  })));
}

// POST - Save a draft
export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();

  if (body.useOnNextRound) {
    const orderingProblem = choiceProblemForAutoSubmit(body);
    if (orderingProblem) {
      return NextResponse.json(
        { error: `Cannot enable auto-submit on this draft: ${orderingProblem}` },
        { status: 400 }
      );
    }
  }

  if (body.originalQuestionId) {
    try {
      body.originalQuestionId = await replayRoot(prisma, body.originalQuestionId, session.user.id, body.imageUrl);
    } catch (error) {
      if (error instanceof ReplayConflict) return NextResponse.json({ error: error.message }, { status: 409 });
      throw error;
    }
  }
  const draft = await prisma.questionDraft.create({
    data: {
      userId: session.user.id,
      category: body.category,
      reviewReceipt: typeof body.reviewReceipt === "string" && body.reviewReceipt.length <= 16384 ? body.reviewReceipt : null,
      questionText: body.questionText,
      answerFormat: body.answerFormat,
      optionA: body.optionA,
      optionB: body.optionB,
      optionC: body.optionC,
      optionD: body.optionD,
      correctOption: body.correctOption,
      correctAnswer: body.correctAnswer,
      acceptableAnswers: body.acceptableAnswers
        ? JSON.stringify(body.acceptableAnswers)
        : null,
      correctAnswerUnit: body.correctAnswerUnit ?? null,
      orderingItems: body.orderingItems
        ? JSON.stringify(body.orderingItems)
        : null,
      orderingCorrectOrder: body.orderingCorrectOrder
        ? JSON.stringify(body.orderingCorrectOrder)
        : null,
      orderingDirection: body.orderingDirection || null,
      orderingItemValues: body.orderingItemValues
        ? JSON.stringify(body.orderingItemValues)
        : null,
      useOnNextRound: body.useOnNextRound || false,
      leagueId: body.leagueId,
      imageUrl: body.imageUrl || null,
      imageSource: body.imageSource || null,
      imageAttribution: body.imageAttribution || null,
      isReplay: body.isReplay === true,
      originalQuestionId: body.originalQuestionId || null,
    },
  });

  return NextResponse.json(draft, { status: 201 });
}

// PUT - Update a draft
export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { id, ...updateData } = body;

  if (!id) {
    return NextResponse.json(
      { error: "Draft ID is required" },
      { status: 400 }
    );
  }

  const draft = await prisma.questionDraft.findFirst({
    where: { id, userId: session.user.id },
  });

  if (!draft) {
    return NextResponse.json(
      { error: "Draft not found" },
      { status: 404 }
    );
  }

  if (updateData.useOnNextRound === true) {
    const merged = {
      correctOption: "correctOption" in updateData ? updateData.correctOption : draft.correctOption,
      answerFormat:
        "answerFormat" in updateData ? updateData.answerFormat : draft.answerFormat,
      category: "category" in updateData ? updateData.category : draft.category,
      questionText:
        "questionText" in updateData ? updateData.questionText : draft.questionText,
      orderingItems:
        "orderingItems" in updateData
          ? updateData.orderingItems
          : draft.orderingItems
            ? JSON.parse(draft.orderingItems)
            : null,
      orderingCorrectOrder:
        "orderingCorrectOrder" in updateData
          ? updateData.orderingCorrectOrder
          : draft.orderingCorrectOrder
            ? JSON.parse(draft.orderingCorrectOrder)
            : null,
      orderingDirection:
        "orderingDirection" in updateData
          ? updateData.orderingDirection
          : draft.orderingDirection,
      orderingItemValues:
        "orderingItemValues" in updateData
          ? updateData.orderingItemValues
          : draft.orderingItemValues
            ? JSON.parse(draft.orderingItemValues)
            : null,
    };
    const orderingProblem = choiceProblemForAutoSubmit(merged);
    if (orderingProblem) {
      return NextResponse.json(
        { error: `Cannot enable auto-submit on this draft: ${orderingProblem}` },
        { status: 400 }
      );
    }

  }

  // Build update payload only from keys actually sent
  const data: Record<string, unknown> = {};
  if ("reviewReceipt" in updateData) {
    data.reviewReceipt = typeof updateData.reviewReceipt === "string" && updateData.reviewReceipt.length <= 16384 ? updateData.reviewReceipt : null;
  }
  const fields = ["category", "questionText", "answerFormat", "optionA", "optionB", "optionC", "optionD", "correctOption", "correctAnswer", "correctAnswerUnit", "useOnNextRound", "imageUrl", "imageSource", "imageAttribution", "orderingDirection"];
  for (const field of fields) {
    if (field in updateData) {
      data[field] = updateData[field];
    }
  }
  if ("acceptableAnswers" in updateData) {
    data.acceptableAnswers = updateData.acceptableAnswers
      ? JSON.stringify(updateData.acceptableAnswers)
      : null;
  }
  if ("orderingItems" in updateData) {
    data.orderingItems = updateData.orderingItems
      ? JSON.stringify(updateData.orderingItems)
      : null;
  }
  if ("orderingCorrectOrder" in updateData) {
    data.orderingCorrectOrder = updateData.orderingCorrectOrder
      ? JSON.stringify(updateData.orderingCorrectOrder)
      : null;
  }
  if ("orderingItemValues" in updateData) {
    data.orderingItemValues = updateData.orderingItemValues
      ? JSON.stringify(updateData.orderingItemValues)
      : null;
  }

  const updated = await prisma.questionDraft.update({
    where: { id },
    data,
  });

  return NextResponse.json(updated);
}

// DELETE - Delete a draft
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json(
      { error: "Draft ID is required" },
      { status: 400 }
    );
  }

  await prisma.questionDraft.deleteMany({
    where: { id, userId: session.user.id },
  });

  return NextResponse.json({ success: true });
}
