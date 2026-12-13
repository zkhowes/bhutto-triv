import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFunFact } from "../ai";
import { encyclopediaEvidence } from "../fact-sources";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; },
}));

const quote = "An octave doubles the frequency of a musical note.";
const text = "Two notes one octave apart have a two-to-one frequency ratio.";
const source = "https://en.wikipedia.org/w/index.php?oldid=9234";
const page = { ns: 0, title: "Octave", revisions: [{ revid: 9234 }], extract: quote };
const choice = { index: 0, quote, text };
const apiFetch = vi.fn();

function modelChoices(choices: unknown[], approved: number) {
  const responses: Record<string, object> = {
    select_public_topics: { titles: ["Octave"] }, draft_fact_choices: { choices }, approve_fact_choice: { index: approved },
  };
  create.mockImplementation(async req => {
    const name = req.tool_choice.name;
    return { content: [{ type: "tool_use", name, input: responses[name] }] };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", apiFetch);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
  apiFetch.mockResolvedValue(new Response(JSON.stringify({ query: { pages: [page] } })));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("credits the revision, binds each paraphrase to a literal passage and withholds the key from the writer", async () => {
  modelChoices([choice], 0);
  expect(await generateFunFact("Secret question", "Private key", "Music")).toEqual({ text, source });
  const query = new URL(apiFetch.mock.calls[0][0]);
  expect(query.searchParams.get("titles")).toBe("Octave");
  expect(query.href).not.toMatch(/secret|private/i);
  const writer = create.mock.calls.find(([r]) => r.tool_choice.name === "draft_fact_choices")?.[0];
  expect(writer.messages[0].content).not.toMatch(/Secret question|Private key/);
  const reviewer = create.mock.calls.find(([r]) => r.tool_choice.name === "approve_fact_choice")?.[0];
  expect(JSON.parse(reviewer.messages[0].content)).toEqual({
    question: "Secret question", answer: "Private key", choices: [{ text, source, quote }],
  });
});

it.each([
  { ...choice, quote: "A fabricated sentence allegedly found in the source." },
  { ...choice, text: quote },
  { ...choice, text: "The scaling rule was discovered back in 1925." },
  { ...choice, index: 2 },
  { ...choice, text: "An octave doubles the frequency of a musical note when measured." },
])("discards unbound, copied, or numerically embellished choices", async invalid => {
  modelChoices([invalid], 0);
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
  expect(create).toHaveBeenCalledTimes(2);
});

it("allows a second alternative when the first lacks support", async () => {
  modelChoices([{ ...choice, quote: "Missing material from the cited article" }, choice], 0);
  expect(await generateFunFact("Q", "A", "Music")).toEqual({ text, source });
});

it("skips missing or disambiguation entries and an unavailable encyclopedia", async () => {
  modelChoices([choice], 0);
  apiFetch.mockResolvedValueOnce(new Response(JSON.stringify({ query: { pages: [
    { ...page, pageprops: { disambiguation: "" } }, { ns: 0, title: "Frequency", missing: true },
  ] } }))).mockRejectedValueOnce(new Error("timeout"));
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
  expect(create).toHaveBeenCalledTimes(2);
});

it.each([-1, 22])("withholds all cards if reviewer selects %i", async index => {
  modelChoices([choice], index);
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
});

it("uses no encyclopedia request for empty or invalid title selections", async () => {
  await expect(encyclopediaEvidence(["Some|Other", "http://example.net"])).resolves.toEqual([]);
  expect(apiFetch).not.toHaveBeenCalled();
});
