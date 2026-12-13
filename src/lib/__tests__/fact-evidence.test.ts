import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { generateFunFact } from "../ai";

const provider = vi.hoisted(() => ({ search: vi.fn(), verify: vi.fn() }));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class { post = provider.search; messages = { create: provider.verify }; },
}));
const url = "https://example.org/reference";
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
  provider.search.mockResolvedValue(searchResult(sentence, [citation]));
  provider.verify.mockResolvedValue({ content: [{ type: "tool_use", name: "select_verified_fact", input: { index: 0 } }] });
  await expect(generateFunFact("Which musical interval?", "Octave", "Music"))
    .resolves.toEqual({ text: sentence, source: url });
  const args = provider.verify.mock.calls[0][0];
  expect(JSON.parse(args.messages[0].content).candidates).toEqual([{
    text: sentence, source: url, excerpts: [citation.cited_text],
  }]);
});
it("withholds uncited, skipped, insecurely cited and unsupported text", async () => {
  for (const result of [
    searchResult("unsupported", []), searchResult("SKIP", [citation]),
    searchResult("claim", [{ ...citation, url: "http://example.org" }]),
    searchResult("claim", [{ ...citation, cited_text: "" }]),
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
