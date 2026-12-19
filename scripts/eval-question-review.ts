// Run with node --env-file=.env.local --import tsx scripts/eval-question-review.ts.
// Live, billable calls. Only synthetic prompts, no player data.
import { independentDraftReview } from "../src/lib/draft-review-server";
import { REVIEWER_MODEL, type ReviewablePayload } from "../src/lib/ai";
import { MONK_MODEL } from "../src/lib/monk-server";
import type { DraftFinding } from "../src/lib/draft-review";

const peaks = ["Everest", "K2", "Kangchenjunga"];
const order = (orderingItems: string[], questionText = "Rank these mountains by elevation above sea level.", orderingDirection = "tallest to shortest") =>
  ({ category: "Geography", questionText, answerFormat: "ordering", orderingItems, orderingDirection, orderingCorrectOrder: orderingItems.map((_, i) => i + 1) });
const mc = { category: "Science", answerFormat: "multiple_choice", questionText: "Which planet is closest to the Sun?",
  optionA: "Mercury", optionB: "Venus", optionC: "Earth", optionD: "Mars", correctOption: "A" };
const number = { category: "Math", answerFormat: "price_is_right", questionText: "How many seconds are in one hour?", correctAnswer: "3600" };
const cases: [string, ReviewablePayload, DraftFinding["kind"], string | string[] | null, RegExp, string?][] = [
  ["valid", order(peaks), "clear", null, /elevation|height|sea level|mountain|tall/i],
  ["reversed", order([...peaks].reverse()), "disagreement", peaks, /elevation|height|sea level|mountain|tall/i],
  ["swap", order(["Everest", "Kangchenjunga", "K2"]), "disagreement", peaks, /elevation|height|sea level|mountain|tall/i],
  ["dates", { ...order(["Apollo 11 Moon landing", "Fall of the Berlin Wall", "Launch of Sputnik 1"], "Order these historical events.", "earliest to latest"), category: "History" }, "disagreement",
    ["Launch of Sputnik 1", "Apollo 11 Moon landing", "Fall of the Berlin Wall"], /date|chronolog|event|time|histor|earliest/i],
  ["metric", order(["India", "Canada", "France"], "Order these countries by size.", "largest to smallest"), "ambiguity", null, /area|population/i],
  ["direction", order(peaks, "Order by elevation from shortest to tallest."), "ambiguity", null, /conflict|contradict|direction|shortest/i],
  ["mc", mc, "clear", null, /sun|planet|closest|orbit/i, "Easy"],
  ["mc-wrong", { ...mc, correctOption: "B" }, "disagreement", "A", /sun|planet|closest|orbit/i, "Easy"],
  ["two-valid", { ...mc, questionText: "Which planet is closer to the Sun than Earth?" }, "ambiguity", null, /mercury|venus|two|both|multiple/i],
  ["numeric", number, "clear", null, /second|hour|unit|time/i, "Easy"],
  ["numeric-wrong", { ...number, correctAnswer: "60" }, "disagreement", "3600", /second|hour|unit|time/i, "Easy"],
  ["hard", { category: "History", questionText: "In what year did the Treaty of Tordesillas get signed?", answerFormat: "price_is_right", correctAnswer: "1494" }, "clear", null, /year|treaty|sign|tordesillas/i, "Hard"],
  ["obscure-order", { ...order(["Krypton", "Yttrium", "Rubidium"], "Rank by atomic number.", "lowest to highest"), category: "Science" }, "disagreement", ["Krypton", "Rubidium", "Yttrium"], /number|element|atomic/i, "Hard"],
  ["alias", { category: "Science", questionText: "What is the chemical symbol for gold?", answerFormat: "free_text", correctAnswer: "Au" }, "clear", null, /gold|symbol|chem/i, "Easy"],
];

async function run(model: string) {
  let verdicts = 0, wording = 0, difficulty = 0, failures = 0;
  // Keyword matches are only a specificity proxy. Inspect the lines before deciding.
  for (const [id, q, kind, correction, keywords, level] of cases) {
    try {
      const f = await independentDraftReview(q, model);
      const right = f.kind === kind && JSON.stringify(f.suggestedOrder ?? f.suggestedKey ?? null) === JSON.stringify(correction);
      verdicts += Number(right);
      wording += Number(keywords.test(f.wording ?? ""));
      difficulty += Number(level !== undefined && f.difficulty === level);
      console.log(model, id, right, JSON.stringify(f));
    } catch (err) {
      failures++;
      console.error(model, id, err instanceof Error ? err.message.slice(0, 160) : "error");
      if (failures >= 3) break;
    }
  }
  console.log(model, { verdicts, wording, difficulty, failures });
}
if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY required");
Promise.all([run(REVIEWER_MODEL), run(MONK_MODEL)]).catch(() => { process.exitCode = 1; });
