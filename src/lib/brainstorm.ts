// Guided brainstorming: a topic becomes one idea per format, each already tagged
// with the answer format it would make. Picking one builds the full question in
// that format. Both calls are small and capped so an idea costs fractions of a cent.
import type Anthropic from "@anthropic-ai/sdk";
import { enforceOrderingValidation, getClient, MULTI_SELECT_INSTRUCTIONS, type WorkshopVariation } from "./ai";
import { aiFixturesEnabled, fixtureBuild, fixtureSeeds } from "./ai-fixtures";
import { AUTHORING_FORMATS, isAuthoringFormat, type AuthoringFormat, type Seed } from "./authoring-formats";
import { checkMonkLine, fitMonkLine, monkQuip, MONK_VOICE } from "./monk";
import { MONK_EFFORT, MONK_LIMITS, MONK_MODEL } from "./monk-server";

export type { Seed };
// Seeds are short ideas plus the Monk's line: the cheapest model is plenty.
// The build step writes the answer key, so it stays on the model it was tuned on.
const SEED_MODEL = MONK_MODEL;
const BUILD_MODEL = "claude-haiku-4-5-20251001";
// A partial reply should never hide an authoring option. Fill missing formats
// with a topic-specific direction and let the normal build call supply the facts.
const directions: Record<AuthoringFormat, string> = {
  multiple_choice: "Find the one true statement",
  multi_select: "Spot every true statement",
  price_is_right: "Estimate a surprising number",
  ordering: "Rank related items by size",
};

const SEED_SYSTEM = `You help a player of a friends' trivia league find a question to ask. Given a topic, offer exactly ${AUTHORING_FORMATS.length} different question ideas, one per answer format:
- "multi_select": select all that apply from 4-6 choices with multiple correct answers and at least one false option
- "price_is_right": a question whose answer is a single number (a height, year, count, distance)
- "multiple_choice": a question with one clear answer among four options
- "ordering": put 3-4 items in order by a measurable value
Each idea is one short question as a player would ask it (under 90 characters), plus an "angle" of 2-6 words saying what makes it work, without naming the format (e.g. "Answer in meters", "Tallest to shortest"). Favor surprising, checkable facts over obscure trivia. Avoid any idea listed under "avoid".
The ideas themselves are plain, well-written questions. Only "reply" carries your voice: exactly one sentence of at most 24 words, with one specific true detail about the topic and a dry jab at the topic choice or, after "steer", at the player's taste. On tragedies or real people, stay dignified.
Reply with JSON only: {"reply": "one line in character", "seeds": [{"format": "...", "prompt": "...", "angle": "..."}]}

${MONK_VOICE}`;

const SELECT_ALL_BUILD = `Write one specific, factually accurate trivia question about the requested topic using the idea as guidance.
${MULTI_SELECT_INSTRUCTIONS}
Return only JSON. Use a single orderingItems array, never separate option fields. Example shape:
{"category":"Science","questionText":"Which of these planets have rings?","answerFormat":"multi_select","orderingItems":["Mercury","Jupiter","Earth","Saturn","Uranus"],"correctOption":"BDE","difficulty":"medium","hook":"Look beyond the best-known rings"}`;

const BUILD_SYSTEM = `Turn a trivia idea into one complete, accurate question for a friends' trivia league. Use exactly the requested format. If the idea is a broad direction, write a specific question about the topic.
${MULTI_SELECT_INSTRUCTIONS}
- multiple_choice: optionA-D (plausible distractors), correctOption A-D. Vary which letter is correct.
- price_is_right: correctAnswer is a plain number string; correctAnswerUnit is a short plural unit ("meters", "miles") and is omitted for years and plain counts.
- ordering: orderingItems listed IN the correct order, orderingCorrectOrder [1..n], orderingDirection like "tallest to shortest", orderingItemValues the numeric value of each item in the same order.
Pick a fitting category (Geography, Sports, Politics, Science, History, Entertainment, Arts & Literature, Food & Drink, Technology, General Knowledge, or a short custom one).
Only use facts you are confident are correct. Reply with JSON only:
{"category": "...", "questionText": "...", "answerFormat": "...", ...format fields, "difficulty": "easy|medium|hard", "hook": "5-8 word teaser"}`;

function json(text: string): unknown {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("No JSON in reply");
  return JSON.parse(match[0]);
}

async function ask(model: string, system: string, user: string, maxTokens: number): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Brainstorm unavailable");
  const body = { model, max_tokens: maxTokens, system, messages: [{ role: "user" as const, content: user }],
    // Haiku 5.5 thinks adaptively by default; see MONK_EFFORT. The pinned SDK's types predate output_config.
    ...(model === MONK_MODEL ? { output_config: { effort: MONK_EFFORT } } : {}) };
  const response = await getClient().messages.create(body as unknown as Anthropic.MessageCreateParamsNonStreaming);
  if (response.stop_reason === "max_tokens") throw new Error("Reply was cut off");
  const block = response.content.find(b => b.type === "text");
  return block?.type === "text" ? block.text : "";
}

export function isSeed(value: unknown): value is Seed {
  const s = value as Seed;
  return !!s && isAuthoringFormat(s.format) && typeof s.prompt === "string" && s.prompt.trim().length > 0
    && s.prompt.length <= 200 && typeof s.angle === "string" && s.angle.length <= 80;
}

export async function brainstormSeeds(topic: string, avoid: string[] = [], steer = ""): Promise<{ reply: string; seeds: Seed[] }> {
  const user = JSON.stringify({ topic, steer: steer || undefined, avoid: avoid.slice(-12) });
  const parsed = aiFixturesEnabled() ? fixtureSeeds(topic, avoid)
    : json(await ask(SEED_MODEL, SEED_SYSTEM, user, 2000)) as { reply?: unknown; seeds?: unknown[] };
  if (!Array.isArray(parsed?.seeds)) throw new Error("No usable ideas");
  const byFormat = new Map<AuthoringFormat, Seed>();
  for (const candidate of parsed.seeds) {
    if (isSeed(candidate) && !byFormat.has(candidate.format)) byFormat.set(candidate.format, candidate);
  }
  for (const format of AUTHORING_FORMATS) {
    if (!byFormat.has(format)) {
      byFormat.set(format, { format, prompt: `${topic} — ${directions[format]}`, angle: steer.slice(0, 80) || "Let the Monk choose" });
    }
  }
  const seeds = [...byFormat.values()];
  const reply = checkMonkLine(fitMonkLine(parsed.reply, MONK_LIMITS.reply), { max: MONK_LIMITS.reply });
  if (!reply.ok) console.warn(`[monk] fallback (ideasReady): ${reply.reasons.join(",")}`);
  return { reply: reply.ok ? reply.line : monkQuip("ideasReady", topic), seeds };
}

export async function buildFromSeed(seed: Seed, topic: string): Promise<WorkshopVariation> {
  const system = seed.format === "multi_select" ? SELECT_ALL_BUILD : BUILD_SYSTEM;
  const raw = aiFixturesEnabled() ? fixtureBuild(seed, topic)
    : json(await ask(BUILD_MODEL, system, JSON.stringify({ topic, idea: seed.prompt, format: seed.format, angle: seed.angle }), 700)) as WorkshopVariation;
  const checked = await enforceOrderingValidation({ type: "questions", variations: [{ ...raw, answerFormat: seed.format }] });
  const built = checked.variations?.[0];
  if (built?.answerFormat === "price_is_right" && /^years?$/i.test(built.correctAnswerUnit?.trim() ?? "")) built.correctAnswerUnit = undefined;
  if (!built) throw new Error("That idea didn't make a playable question");
  return built;
}
