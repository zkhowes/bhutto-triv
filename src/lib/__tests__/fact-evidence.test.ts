import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFunFact } from "../ai";
import { coversClaim, encyclopediaEvidence } from "../fact-sources";

const { create, post } = vi.hoisted(() => ({ create: vi.fn(), post: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { messages = { create }; post = post; },
}));

const quote = "An octave doubles the frequency of a musical note.";
const text = "Two notes one octave apart have a two-to-one frequency ratio.";
const source = "https://en.wikipedia.org/w/index.php?oldid=9234";
const page = { ns: 0, title: "Octave", revisions: [{ revid: 9234 }], extract: quote };
const apiFetch = vi.fn();
const corroboratingSource = "https://www.britannica.com/music/octave";
const passage = "The frequency ratio between two notes an octave apart is always two to one.";
const choice = { index: 0, quote, publisher: 0, passage, text };

function modelChoices(choices: unknown[], approved: number) {
  const responses: Record<string, object> = {
    select_public_topics: { titles: ["Octave"] }, draft_fact_choices: { choices }, passage_verdict: { supported: true }, approve_fact_choice: { index: approved, publisher: 0, passage },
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
  post.mockResolvedValue({ content: [{ type: "web_search_tool_result", content: [{ type: "web_search_result", url: corroboratingSource }] }] });
  apiFetch.mockImplementation(async url => String(url).startsWith("https://en.wikipedia.org/") ?
    new Response(JSON.stringify({ query: { pages: [page] } })) :
    new Response("<p>" + passage + "</p>", { headers: { "Content-Type": "text/html" } }));
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("credits the revision, binds each paraphrase to a literal passage and withholds the key from the writer", async () => {
  modelChoices([choice], 0);
  expect(await generateFunFact("Secret question", "Private key", "Music")).toEqual({ text, source, corroboratingSource });
  const query = new URL(apiFetch.mock.calls[0][0]);
  expect(query.searchParams.get("titles")).toBe("Octave");
  expect(query.href).not.toMatch(/secret|private/i);
  const writer = create.mock.calls.find(([r]) => r.tool_choice.name === "draft_fact_choices")?.[0];
  expect(writer.messages[0].content).not.toMatch(/Secret question|Private key/);
  expect(JSON.parse(writer.messages[0].content).candidates[0].publishers[0].excerpt).toBe(passage);
  const reviewer = create.mock.calls.find(([r]) => r.tool_choice.name === "approve_fact_choice")?.[0];
  expect(JSON.parse(reviewer.messages[0].content)).toEqual({
    question: "Secret question", answer: "Private key", choices: [{ text, source, quote, corroboratingSource, passage }],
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
  expect(await generateFunFact("Q", "A", "Music")).toEqual({ text, source, corroboratingSource });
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

it("withholds a card when independent publisher evidence is unavailable", async () => {
  modelChoices([choice], 0);
  post.mockResolvedValue({ content: [{ type: "web_search_tool_result", content: [{ type: "web_search_result", url: source }] }] });
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
  expect(create).toHaveBeenCalledTimes(1);
});

it("rejects the pilots versus aircrew discrepancy even if both model checks overlook it", async () => {
  const claimed = "Under the Commonwealth training plan, Canada trained 130,000 Allied pilots.";
  const wrongQuote = "130,000 Allied pilots were trained in Canada by the Commonwealth training plan.";
  const publisherQuote = "The Commonwealth air training plan in Canada produced 130,000 Allied aircrew, of whom 50,000 were pilots.";
  apiFetch.mockImplementation(async url => String(url).startsWith("https://en.wikipedia.org/") ?
    new Response(JSON.stringify({ query: { pages: [{ ...page, extract: wrongQuote }] } })) :
    new Response("<p>" + publisherQuote + "</p>", { headers: { "Content-Type": "text/html" } }));
  modelChoices([{ index: 0, text: claimed, quote: wrongQuote, publisher: 0, passage: publisherQuote }], 0);
  const base = create.getMockImplementation()!;
  create.mockImplementation(async req => req.tool_choice.name === "approve_fact_choice" ?
    { content: [{ type: "tool_use", name: "approve_fact_choice", input: { index: 0, publisher: 0, passage: publisherQuote } }] } : base(req));
  expect(await generateFunFact("Which country?", "Canada", "History")).toBeNull();
  expect(create).toHaveBeenCalledTimes(2);
});

it("rejects a true passage about the same spacecraft that does not corroborate the claim", () => {
  expect(coversClaim("Sputnik means travelling companion in Russian and can refer to a spouse.",
    "Sputnik 1 was a 184 pound sphere with four antennas connected to battery powered transmitters.")).toBe(false);
});

it("independently rejects a composite claim missing one city from the second passage", async () => {
  const composite = "Augusta is Maine's capital and Portland is its largest city.";
  const both = "The capital of Maine is Augusta, and the largest city in Maine is Portland.";
  const partial = "Portland is the largest city of Maine measured by population.";
  apiFetch.mockImplementation(async url => String(url).startsWith("https://en.wikipedia.org/") ?
    new Response(JSON.stringify({ query: { pages: [{ ...page, extract: both }] } })) :
    new Response("<p>" + partial + "</p>", { headers: { "Content-Type": "text/html" } }));
  modelChoices([{ index: 0, text: composite, quote: both, publisher: 0, passage: partial }], 0);
  const base = create.getMockImplementation()!;
  const received: unknown[] = [];
  create.mockImplementation(async req => {
    if (req.tool_choice.name !== "passage_verdict") return base(req);
    const payload = JSON.parse(req.messages[0].content);
    received.push(payload);
    return { content: [{ type: "tool_use", name: "passage_verdict", input: { supported: payload.passage === both } }] };
  });
  expect(await generateFunFact("Private question", "Private key", "Geography")).toBeNull();
  expect(received).toEqual([{ sentence: composite, passage: both }, { sentence: composite, passage: partial }]);
});
