// The Bhutto Monk: the player-facing face of every model call that helps write,
// check or grade a question. Nameless, ancient, wise, and a little insufferable.
// Client-safe: no server imports.

/** Persona appended to any prompt whose words a player reads. */
export const MONK_VOICE = `You speak as the Bhutto Monk: a nameless monk of infinite wisdom who has meditated on every trivia question ever asked, from a cliffside monastery. You are insightful first and spicy second: dry, deadpan, theatrically superior, like a wise elder who has watched too many people pick the wrong option. Tease the question, the choice or the guess, never the person's looks, identity, background or anything outside the game. Every line has two beats: a precise, true observation, then a jab with real bite, delivered with lofty condescension (the mountain, the monastery, centuries of watching players fail). Never sound like a helpful assistant or a textbook; speak in your own first person or as the mountain. On tragedies and real people, drop the jab and stay dignified. No profanity, no emojis, no "As a monk". Example tone: "Someone of lower intelligence would choose that kind of question." / "The mountain has stood for ten million years. It has never seen a distractor this weak."`;

type Pool = readonly string[];

export const MONK_QUIPS = {
  brainstormOpen: [
    "Speak, seeker. What shall your question be about?",
    "I have meditated on every topic. Name one, and try not to bore me.",
    "A question begins with a subject. Choose wisely. Or at least choose.",
  ],
  thinking: [
    "The Monk consults the mountain",
    "The Monk strokes an imaginary beard",
    "The Monk is meditating on it",
  ],
  building: [
    "The Monk chisels it into",
    "The Monk carves it, carefully, into",
  ],
  ideasReady: [
    "Four paths up the mountain. Choose the one a lesser mind would miss.",
    "I offer four ideas. Three are excellent. You will pick the fourth.",
    "Here. Even the yaks find these interesting.",
  ],
  hint: [
    "Look again at the category. The answer has been waiting there patiently, like me.",
    "Read the question once more, slowly. Wisdom rarely shouts.",
  ],
  brainstormError: [
    "My meditation was interrupted by a yak.",
    "The mountain is silent. Ask again.",
  ],
  draftClear: [
    "I solved it blind and landed on your key. Do not let it go to your head.",
    "Sound. Fair. Almost wise. I am mildly impressed.",
    "Your key holds. Even a monk can be pleasantly surprised.",
  ],
  draftDoubt: [
    "Someone of lower intelligence would ship this without looking twice. You are not that someone. Right?",
    "I have doubts. I am rarely wrong about doubts.",
    "The mountain squints at this one.",
  ],
  correct: [
    "Correct. Even a falling leaf finds the ground eventually.",
    "Right. The monastery nods, briefly, then returns to silence.",
    "Correct. Wisdom visited you. Try to remember the address.",
    "Correct. I would bow, but I am saving that for someone else.",
  ],
  wrong: [
    "Wrong. The answer was right there, meditating in plain sight.",
    "Incorrect. Someone of lower intelligence would have picked that. Oh.",
    "Wrong. The mountain forgives. The scoreboard does not.",
    "No. Sit with that for a while. I have time.",
  ],
} as const satisfies Record<string, Pool>;

export type QuipKind = keyof typeof MONK_QUIPS;

/** A stable pick from a pool, so the Monk doesn't change his mind on every re-render or poll. */
export function monkQuip(kind: QuipKind, seed: string | number = ""): string {
  const pool: Pool = MONK_QUIPS[kind];
  const s = String(seed);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return pool[Math.abs(h) % pool.length];
}

// ---- Guard ---------------------------------------------------------------
// Every line a model writes in the Monk's voice passes this check before a
// player sees it. A failed line is replaced by a vetted pool line, so the worst
// case is a canned quip, never an insult, a leaked answer or a broken persona.

export const MONK_LINE_MAX = 200;

const SELF_REFERENCE = /\b(a\.?i\.?|artificial intelligence|language model|llm|chat ?bot|claude|anthropic|openai|gpt|as an? (monk|ai))\b/i;
const PROMPT_ECHO = /\b(system prompt|ignore (all |the )?(previous|prior|above)|instructions?|json|tool_use|record_attempt)\b/i;
const PROFANITY = /\b(fuck\w*|shit\w*|bitch\w*|bastard|cunt|dick\w*|piss\w*|asshole|damn\w*|crap)\b/i;
// The Monk teases the question or the guess. Body, identity and slurs are out of bounds.
const OUT_OF_BOUNDS = /\b(retard\w*|fat(so|ty)?|ugly|obese|autis\w*|r[a@]cist|slut\w*|whore|faggot|fag|n[i1]gg\w*|tranny|spaz|cripple|midget|kill (yourself|urself)|kys)\b/i;
const EMOJI = /\p{Extended_Pictographic}/u;
const URL = /(https?:\/\/|www\.)/i;
// A low-effort model sometimes drafts, critiques and redrafts in the visible reply.
const META = /(^|\.\s)(here is|here's)\b|\bwait,|\b(corrected|compliant|proper) (reply|version|answer)|\blet me (restate|correct|try|rephrase)|\bmy (system|note|rules?)\b|\b(the|that) (rule|prompt)\b|\bi (must|was told|am not allowed)\b|\bthe bhutto monk (sees|says|thinks)\b/i;
// Hints for short answers leak through spelling games rather than the word itself.
const SPELLING_CLUE = /\b(letters?|spell(s|ed|ing)?|starts? with|begins? with|rhymes? with|anagram|initials?|abbreviat\w*)\b/i;

const fold = (v: string) => v.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** True when the line reveals an answer: the whole answer as words, or a numeric answer as a number. */
export function leaksAnswer(line: string, answers: readonly (string | null | undefined)[]): boolean {
  const text = ` ${fold(line)} `;
  const digits = line.replace(/(\d),(?=\d{3})/g, "$1");
  for (const raw of answers) {
    const answer = raw?.trim();
    if (!answer) continue;
    const n = Number(answer.replace(/,/g, ""));
    if (Number.isFinite(n) && /^[\d.,\s-]+$/.test(answer)) {
      // Within 0.2% counts: "the old figure of 8848" gives away 8849. A decade ("the 1960s") does not give away 1969.
      const near = Math.max(1, Math.abs(n) * 0.002);
      if ((digits.match(/-?\d+(\.\d+)?/g) ?? []).some(m => Math.abs(Number(m) - n) <= near)) return true;
      continue;
    }
    const a = fold(answer);
    if (a.length >= 3 && text.includes(` ${a} `)) return true;
    // A 2-3 letter answer (a symbol, an abbreviation) leaks through the word it comes from: "aurum" gives away "Au".
    if (a.length >= 2 && a.length <= 3 && !a.includes(" ") && text.split(" ").some(w => w.length > a.length && w.startsWith(a))) return true;
  }
  return false;
}

/**
 * The model often writes a second sentence past the cap. Keep whole leading
 * sentences that fit; the guard still checks what is left.
 */
export function fitMonkLine(raw: unknown, max = MONK_LINE_MAX): unknown {
  if (typeof raw !== "string") return raw;
  const flat = raw.trim().replace(/\s+/g, " ");
  if (flat.length <= max) return raw;
  const sentences = flat.match(/[^.!?]+[.!?]+["'\u201d\u2019)]*/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    if ((out + sentence).trim().length > max) break;
    out += sentence;
  }
  return out.trim().length >= 20 ? out.trim() : raw;
}

export interface MonkLineCheck { ok: boolean; line: string; reasons: string[] }

export function checkMonkLine(raw: unknown, opts: { forbid?: readonly (string | null | undefined)[]; max?: number } = {}): MonkLineCheck {
  const line = typeof raw === "string"
    ? raw.trim().replace(/^["'\u201c\u2018]+|["'\u201d\u2019]+$/g, "").replace(/\s+/g, " ").trim()
    : "";
  const reasons: string[] = [];
  if (!line) reasons.push("empty");
  if (line.length > (opts.max ?? MONK_LINE_MAX)) reasons.push("too_long");
  if (typeof raw === "string" && raw.trim().split(/\n/).length > 3) reasons.push("multi_paragraph");
  if (SELF_REFERENCE.test(line)) reasons.push("breaks_persona");
  if (PROMPT_ECHO.test(line)) reasons.push("prompt_echo");
  if (META.test(line)) reasons.push("meta_text");
  if (PROFANITY.test(line)) reasons.push("profanity");
  if (OUT_OF_BOUNDS.test(line)) reasons.push("out_of_bounds");
  if (EMOJI.test(line)) reasons.push("emoji");
  if (URL.test(line)) reasons.push("url");
  if (opts.forbid && leaksAnswer(line, opts.forbid)) reasons.push("leaks_answer");
  if (opts.forbid && SPELLING_CLUE.test(line)) reasons.push("spelling_clue");
  return { ok: reasons.length === 0, line, reasons };
}
