// Guided brainstorming: a topic becomes three short seeds, each already tagged
// with the answer format it would make. Picking one builds the full question in
// that format. Both calls are small and capped so an idea costs fractions of a cent.
import { enforceOrderingValidation, getClient, type WorkshopVariation } from "./ai";
import { aiFixturesEnabled, fixtureBuild, fixtureSeeds, type Seed } from "./ai-fixtures";

export type { Seed };
const MODEL = "claude-haiku-4-5-20251001";
const FORMATS = ["multiple_choice", "price_is_right", "ordering"] as const;

const SEED_SYSTEM = `You help a player of a friends' trivia league find a question to ask. Given a topic, offer exactly three different question ideas, one per answer format:
- "price_is_right": a question whose answer is a single number (a height, year, count, distance)
- "multiple_choice": a question with one clear answer among four options
- "ordering": put 3-4 items in order by a measurable value
Each idea is one short question as a player would ask it (under 90 characters), plus an "angle" of 2-6 words saying what makes it work, without naming the format (e.g. "Answer in meters", "Tallest to shortest"). Favor surprising, checkable facts over obscure trivia. Avoid any idea listed under "avoid".
Reply with JSON only: {"reply": "one short friendly line", "seeds": [{"format": "...", "prompt": "...", "angle": "..."}]}`;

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

async function ask(system: string, user: string, maxTokens: number): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error("Brainstorm unavailable");
  const response = await getClient().messages.create({
    model: MODEL, max_tokens: maxTokens, system, messages: [{ role: "user", content: user }],
  });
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
  const parsed = json(await ask(SEED_SYSTEM, user, 400)) as { reply?: unknown; seeds?: unknown[] };
  const seeds = (parsed.seeds ?? []).filter(isSeed).slice(0, 3);
  if (!seeds.length) throw new Error("No usable ideas");
  return { reply: typeof parsed.reply === "string" ? parsed.reply.slice(0, 160) : "", seeds };
}

export async function buildFromSeed(seed: Seed, topic: string): Promise<WorkshopVariation> {
  if (aiFixturesEnabled()) return fixtureBuild(seed, topic);
  const raw = json(await ask(BUILD_SYSTEM, JSON.stringify({ topic, idea: seed.prompt, format: seed.format, angle: seed.angle }), 700)) as WorkshopVariation;
  const checked = await enforceOrderingValidation({ type: "questions", variations: [{ ...raw, answerFormat: seed.format }] });
  const built = checked.variations?.[0];
  if (built?.answerFormat === "price_is_right" && /^years?$/i.test(built.correctAnswerUnit?.trim() ?? "")) built.correctAnswerUnit = undefined;
  if (!built) throw new Error("That idea didn't make a playable question");
  return built;
}
