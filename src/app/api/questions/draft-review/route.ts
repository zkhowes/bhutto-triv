import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { draftQuestionSchema, independentDraftReview, signDraftReview } from "@/lib/draft-review-server";
import { rateLimit } from "@/lib/rate-limit";
import { validateOrderingPayload } from "@/lib/ai";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = draftQuestionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Finish the question and its answer key before reviewing." }, { status: 400 });
  const q = parsed.data;
  if (q.answerFormat === "ordering") {
    const problem = validateOrderingPayload({ ...q, difficulty: "medium", hook: "" });
    if (problem) return Response.json({ error: problem }, { status: 400 });
  }
  if (!rateLimit(`draft-review:${session.user.id}`, 6, 60).allowed)
    return Response.json({ error: "Please wait a minute before reviewing again." }, { status: 429 });
  try {
    const start = Date.now();
    const finding = await independentDraftReview(q);
    return Response.json({ finding, receipt: signDraftReview(session.user.id, q, finding, Date.now() - start) });
  } catch {
    return Response.json({ error: "The reviewer is unavailable. You can keep editing or submit your question." }, { status: 503 });
  }
}
