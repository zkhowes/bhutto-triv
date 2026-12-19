// Guided brainstorming: a topic becomes three short seeds, each already tagged
// with the answer format it would make. Picking one builds the full question in
// that format. Both calls are small and capped so an idea costs fractions of a cent.
import type Anthropic from "@anthropic-ai/sdk";
import { enforceOrderingValidation, getClient, type WorkshopVariation } from "./ai";
import { aiFixturesEnabled, fixtureBuild, fixtureSeeds, type Seed } from "./ai-fixtures";
import { checkMonkLine, fitMonkLine, monkQuip, MONK_VOICE } from "./monk";
import { MONK_EFFORT, MONK_LIMITS, MONK_MODEL } from "./monk-server";

export type { Seed };
// Seeds are short ideas plus the Monk's line: the cheapest model is plenty.
// The build step writes the answer key, so it stays on the model it was tuned on.
const SEED_MODEL = MONK_MODEL;
const BUILD_MODEL = "claude-haiku-4-5-20251001";
const FORMATS = ["multiple_choice", "price_is_right", "ordering"] as const;

const SEED_SYSTEM = `You help a player of a friends' trivia league find a question to ask. Given a topic, offer exactly three different question ideas, one per answer format:
- "price_is_right": a question whose answer is a single number (a height, year, count, distance)
- "multiple_choice": a question with one clear answer among four options
- "ordering": put 3-4 items in order by a measurable value
Each idea is one short question as a player would ask it (under 90 characters), plus an "angle" of 2-6 words saying what makes it work, without naming the format (e.g. "Answer in meters", "Tallest to shortest"). Favor surprising, checkable facts over obscure trivia. Avoid any idea listed under "avoid".
The ideas themselves are plain, well-written questions. Only "reply" carries your voice: exactly one sentence of at most 24 words, with one specific true detail about the topic and a dry jab at the topic choice or, after "steer", at the player's taste. On tragedies or real people, stay dignified.
Reply with JSON only: {"reply": "one line in character", "seeds": [{"format": "...", "prompt": "...", "angle": "..."}]}

${MONK_VOICE}`;

const BUILD_SYSTEM = `Turn a trivia idea into one complete, accurate question for a friends' trivia league. Use exactly the requested format.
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
  return !!s && FORMATS.includes(s.format) && typeof s.prompt === "string" && s.prompt.trim().length > 0
    && s.prompt.length <= 200 && typeof s.angle === "string" && s.angle.length <= 80;
}

export async function brainstormSeeds(topic: string, avoid: string[] = [], steer = ""): Promise<{ reply: string; seeds: Seed[] }> {
  if (aiFixturesEnabled()) return fixtureSeeds(topic, avoid);
  const user = JSON.stringify({ topic, steer: steer || undefined, avoid: avoid.slice(-12) });
  const parsed = json(await ask(SEED_MODEL, SEED_SYSTEM, user, 2000)) as { reply?: unknown; seeds?: unknown[] };
  const seeds = (parsed.seeds ?? []).filter(isSeed).slice(0, 3);
  if (!seeds.length) throw new Error("No usable ideas");
  const reply = checkMonkLine(fitMonkLine(parsed.reply, MONK_LIMITS.reply), { max: MONK_LIMITS.reply });
  if (!reply.ok) console.warn(`[monk] fallback (ideasReady): ${reply.reasons.join(",")}`);
  return { reply: reply.ok ? reply.line : monkQuip("ideasReady", topic), seeds };
}

export async function buildFromSeed(seed: Seed, topic: string): Promise<WorkshopVariation> {
  if (aiFixturesEnabled()) return fixtureBuild(seed, topic);
  const raw = json(await ask(BUILD_MODEL, BUILD_SYSTEM, JSON.stringify({ topic, idea: seed.prompt, format: seed.format, angle: seed.angle }), 700)) as WorkshopVariation;
  const checked = await enforceOrderingValidation({ type: "questions", variations: [{ ...raw, answerFormat: seed.format }] });
  const built = checked.variations?.[0];
  if (built?.answerFormat === "price_is_right" && /^years?$/i.test(built.correctAnswerUnit?.trim() ?? "")) built.correctAnswerUnit = undefined;
  if (!built) throw new Error("That idea didn't make a playable question");
  return built;
}
