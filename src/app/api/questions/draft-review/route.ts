import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { draftQuestionSchema, independentDraftReview, signDraftReview } from "@/lib/draft-review-server";
import { rateLimit } from "@/lib/rate-limit";
import { answerProblem } from "@/lib/question-validation";
import { aiFixturesEnabled } from "@/lib/ai-fixtures";
import { monkDraftRemark } from "@/lib/monk-server";

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = draftQuestionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Finish the question and its answer key first. The Monk does not review half-thoughts." }, { status: 400 });
  const q = parsed.data;
  const problem = answerProblem(q);
  if (problem) return Response.json({ error: problem }, { status: 400 });
  if (aiFixturesEnabled()) {
    return Response.json({ finding: { kind: "clear", note: "The Monk’s answer matches.", wording: "The question has a clear goal.", difficulty: "Medium" }, receipt: null });
  }
  if (!rateLimit(`draft-review:${session.user.id}`, 6, 60).allowed)
    return Response.json({ error: "The Monk needs a minute of silence. Try again shortly." }, { status: 429 });
  try {
    const start = Date.now();
    // The remark runs alongside the review on a cheap model; it never fails the review.
    const [finding, remark] = await Promise.all([independentDraftReview(q), monkDraftRemark(q)]);
    const receipt = signDraftReview(session.user.id, q, finding, Date.now() - start);
    return Response.json({ finding: remark.source === "model" ? { ...finding, quip: remark.text } : finding, receipt });
  } catch {
    return Response.json({ error: "The Monk is deep in meditation. You can keep editing or submit your question." }, { status: 503 });
  }
}
