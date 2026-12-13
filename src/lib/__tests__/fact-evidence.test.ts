import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFunFact } from "../ai";

const provider = vi.hoisted(() => ({ search: vi.fn(), verify: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { post = provider.search; messages = { create: provider.verify }; },
}));
const url = "https://www.britannica.com/reference";
const citation = { type: "web_search_result_location", url, cited_text: "The octave doubles frequency." };
function searchResult(text: string, citations: unknown[]) {
  return { content: [
    { type: "text", text: "I'll look it up." },
    { type: "web_search_tool_result" },
    { type: "text", text, citations },
  ] };
}
beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("ANTHROPIC_API_KEY", "test-only"); });
afterEach(() => vi.unstubAllEnvs());

it("publishes only a post-search detail supported by the credited HTTPS source", async () => {
  const sentence = "An octave corresponds to doubling the frequency of a musical note.";
  provider.search.mockResolvedValue(searchResult("A fragment", [citation]));
  provider.verify.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "select_verified_fact", input: { index: 0, fact: sentence } }] })
    .mockResolvedValueOnce({ content: [{ type: "tool_use", name: "verify_paraphrase", input: { supported: true, publishable: true } }] });
  await expect(generateFunFact("Which musical interval?", "Octave", "Music"))
    .resolves.toEqual({ text: sentence, source: url });
  const args = provider.verify.mock.calls[0][0];
  expect(JSON.parse(args.messages[0].content).candidates).toEqual([{
    source: url, excerpt: citation.cited_text,
  }]);
});
it("withholds uncited, skipped, insecurely cited and unsupported text", async () => {
  for (const result of [
    searchResult("unsupported", []), searchResult("SKIP", []),
    searchResult("claim", [{ ...citation, url: "http://example.org" }]),
    searchResult("claim", [{ ...citation, cited_text: "" }]),
    searchResult("claim", [{ ...citation, url: "https://trivia-aggregator.example/" }]),
    searchResult("claim", [{ ...citation, url: "https://britannica.com.tips.example/" }]),
  ]) {
    provider.search.mockResolvedValueOnce(result);
    expect(await generateFunFact("Q", "A", "Music")).toBeNull();
  }
  expect(provider.verify).not.toHaveBeenCalled();
  provider.search.mockResolvedValue(searchResult("The single interruption in the race was in 1945.", [citation]));
  provider.verify.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "select_verified_fact", input: { index: -1 } }] })
    .mockRejectedValueOnce(new Error("Evidence check timed out"));
  expect(await generateFunFact("Q", "A", "History")).toBeNull();
  expect(await generateFunFact("Q", "A", "History")).toBeNull();
});
it.each([{ supported: false, publishable: true }, { supported: true, publishable: false }])("withholds a paraphrase when either independent verdict fails", async decision => {
  provider.search.mockResolvedValue(searchResult("Related trivia", [citation]));
  provider.verify.mockResolvedValueOnce({ content: [{ type: "tool_use", name: "select_verified_fact", input: {
    index: 0, fact: "One octave makes every wavelength exactly twice as long.",
  } }] }).mockResolvedValueOnce({ content: [{ type: "tool_use", name: "verify_paraphrase", input: decision }] });
  expect(await generateFunFact("Q", "A", "Music")).toBeNull();
});
