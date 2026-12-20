// Deterministic stand-ins for model calls, used by the browser acceptance
// suite so a full run costs nothing. Never active on Vercel production.
import { AUTHORING_FORMATS, type Seed } from "./authoring-formats";
import type { WorkshopResponse, WorkshopVariation } from "./ai";

export function aiFixturesEnabled(): boolean {
  return process.env.BWIZ_AI_FIXTURES === "1" && process.env.VERCEL_ENV !== "production";
}

export function fixtureSeeds(topic: string, avoid: string[]): { reply: string; seeds: Seed[] } {
  const batch = Math.floor(avoid.length / AUTHORING_FORMATS.length) + 1;
  const tag = batch > 1 ? ` (take ${batch})` : "";
  const place = topic.replace(/^the\s+/i, "");
  return {
    reply: `${topic}${tag}. A bold choice for someone of your altitude. Four paths up the mountain.`,
    seeds: [
      { format: "price_is_right", prompt: `How tall is the highest peak in the ${place}?${tag}`, angle: "Answer in meters" },
      { format: "multiple_choice", prompt: `Which country holds the most of the ${place}?${tag}`, angle: "Four neighbors to choose from" },
      { format: "multi_select", prompt: `Which of these peaks are in the ${place}?${tag}`, angle: "Find every Himalayan peak" },
      { format: "ordering", prompt: `Order the four highest peaks of the ${place} by height${tag}`, angle: "Tallest to shortest" },
    ],
  };
}

export function fixtureBuild(seed: Seed, topic: string): WorkshopVariation {
  const base = { category: "Geography", difficulty: "medium" as const, hook: seed.angle };
  if (seed.format === "price_is_right") {
    return { ...base, answerFormat: "price_is_right", questionText: seed.prompt.replace(/\?.*$/, "?"), correctAnswer: "8849", correctAnswerUnit: "meters" };
  }
  if (seed.format === "multi_select") {
    return {
      ...base, answerFormat: "multi_select", questionText: "Which of these peaks are in the Himalayas?",
      orderingItems: ["Everest", "Kilimanjaro", "Lhotse", "Denali"], correctOption: "AC",
    };
  }
  if (seed.format === "ordering") {
    return {
      ...base, answerFormat: "ordering", questionText: `Order these ${topic.replace(/^the\s+/i, "")} peaks from tallest to shortest`,
      orderingItems: ["Everest", "K2", "Kangchenjunga", "Lhotse"], orderingCorrectOrder: [1, 2, 3, 4],
      orderingDirection: "tallest to shortest", orderingItemValues: [8849, 8611, 8586, 8516],
    };
  }
  return {
    ...base, answerFormat: "multiple_choice", questionText: seed.prompt.replace(/\?.*$/, "?"),
    optionA: "India", optionB: "Nepal", optionC: "Bhutan", optionD: "China", correctOption: "B",
  };
}

export function fixtureWorkshopReply(request: string): WorkshopResponse {
  try {
    const parsed = JSON.parse(request) as { currentDraft?: WorkshopVariation; request?: string };
    if (parsed.currentDraft) {
      return { type: "questions", variations: [{ ...parsed.currentDraft, questionText: `${parsed.currentDraft.questionText.replace(/ \(.*\)$/, "")} (${parsed.request?.toLowerCase().slice(0, 30)})` }] };
    }
  } catch { /* a plain prompt */ }
  return { type: "questions", variations: [fixtureBuild({ format: "multiple_choice", prompt: `Which country holds the most of the ${request}?`, angle: "Four countries" }, request)] };
}
