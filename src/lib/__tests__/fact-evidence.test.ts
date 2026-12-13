import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFunFact } from "../ai";
import { encyclopediaEvidence } from "../fact-sources";

const provider = vi.hoisted(() => ({ search: vi.fn(), create: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { post = provider.search; messages = { create: provider.create }; },
}));
const source = "https://www.britannica.com/reference";
const citation = { type: "web_search_result_location", url: source, cited_text: "The octave doubles frequency." };
const sentence = "An octave corresponds to doubling the frequency of a musical note.";
const apiFetch = vi.fn();

function searchResult(citations: unknown[]) {
  return { content: [{ type: "text", citations: [citation] }, { type: "web_search_tool_result" }, { type: "text", citations }] };
}

function modelChoices(titles: string[], choices: unknown[], approved: number) {
  const responses: Record<string, object> = {
    select_public_topics: { titles }, draft_fact_choices: { choices }, approve_fact_choice: { index: approved },
  };
  provider.create.mockImplementation(async req => {
    const name = req.tool_choice.name;
    return { content: [{ type: "tool_use", name, input: responses[name] }] };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", apiFetch);
  vi.stubEnv("ANTHROPIC_API_KEY", "test-only");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("publishes a reviewed post-search claim with its credited HTTPS source", async () => {
  provider.search.mockResolvedValue(searchResult([citation]));
  modelChoices([], [{ index: 0, text: sentence }], 0);
  await expect(generateFunFact("Which musical interval?", "Octave", "Music")).resolves.toEqual({ text: sentence, source });
  const request = provider.create.mock.calls.find(([r]) => r.tool_choice.name === "approve_fact_choice")?.[0];
  expect(JSON.parse(request.messages[0].content).choices).toEqual([{ text: sentence, source, excerpt: citation.cited_text }]);
});

it("skips missing, disambiguation and untrusted evidence", async () => {
  modelChoices(["Frequency"], [{ index: 0, text: sentence }], 0);
  apiFetch.mockResolvedValue(new Response(JSON.stringify({ query: { pages: [
    { ns: 0, title: "Frequency", pageprops: { disambiguation: "" }, revisions: [{ revid: 42 }], extract: "Ambiguous" },
    { ns: 0, title: "Frequency", missing: true },
  ] } })));
  provider.search.mockResolvedValue(searchResult([
    { ...citation, url: "https://britannica.com.tips.example/" }, { ...citation, cited_text: "" }, { ...citation, url: "http://example.net/" },
  ]));
  expect(await generateFunFact("Which interval?", "Octave", "Music")).toBeNull();
  expect(provider.create).toHaveBeenCalledTimes(1);
});

it("uses a retrieved stable encyclopedia revision if curated web search fails", async () => {
  provider.search.mockRejectedValue(new Error("unavailable"));
  apiFetch.mockResolvedValue(new Response(JSON.stringify({ query: { pages: [
    { ns: 0, title: "Octave", revisions: [{ revid: 9234 }], extract: citation.cited_text },
  ] } })));
  modelChoices(["Octave"], [{ index: 0, text: sentence }], 0);
  expect(await generateFunFact("Which interval?", "Octave", "Music")).toEqual({
    text: sentence, source: "https://en.wikipedia.org/w/index.php?oldid=9234",
  });
  const query = new URL(apiFetch.mock.calls[0][0]);
  expect(query.searchParams.get("titles")).toBe("Octave");
  expect(query.href).not.toContain("interval");
});

it("validates each alternative against its own excerpt", async () => {
  const other = { ...citation, url: "https://www.rsc.org/other", cited_text: "Evidence for the other choice." };
  provider.search.mockResolvedValue(searchResult([citation, other]));
  apiFetch.mockRejectedValue(new Error("timeout"));
  const choice = "A reviewed alternative supported by its own evidence.";
  modelChoices(["Octave"], [{ index: 0, text: sentence }, { index: 1, text: choice }], 1);
  expect(await generateFunFact("Q", "A", "Music")).toEqual({ text: choice, source: other.url });
});

it.each([-1, 22])("withholds all cards if reviewer selects %i", async index => {
  provider.search.mockResolvedValue(searchResult([citation]));
  modelChoices([], [{ index: 0, text: sentence }], index);
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
});

it("uses no encyclopedia request for empty or invalid title selections", async () => {
  await expect(encyclopediaEvidence(["Some|Other", "http://example.net"])).resolves.toEqual([]);
  expect(apiFetch).not.toHaveBeenCalled();
});
