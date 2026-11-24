import { describe, expect, it } from "vitest";
import { parseLeagueSettingsUpdate } from "../league-settings";

describe("parseLeagueSettingsUpdate", () => {
  it("accepts commissioner settings within their supported ranges", () => {
    expect(parseLeagueSettingsUpdate({ gamesPerSeason: 12, answerTimerSeconds: 90 }, false)).toEqual({
      data: { gamesPerSeason: 12, answerTimerSeconds: 90 },
    });
  });

  it("permits disabling the answer timer", () => {
    expect(parseLeagueSettingsUpdate({ answerTimerSeconds: 0 }, false)).toEqual({
      data: { answerTimerSeconds: 0 },
    });
  });

  it.each([
    [{ gamesPerSeason: 0 }, "Invalid value for gamesPerSeason"],
    [{ gamesPerSeason: 51 }, "Invalid value for gamesPerSeason"],
    [{ gamesPerSeason: 2.5 }, "Invalid value for gamesPerSeason"],
    [{ answerTimerSeconds: -1 }, "Invalid value for answerTimerSeconds"],
    [{ answerTimerSeconds: 601 }, "Invalid value for answerTimerSeconds"],
    [{ answerTimerSeconds: 1.5 }, "Invalid value for answerTimerSeconds"],
  ])("rejects an invalid setting %#", (body, error) => {
    expect(parseLeagueSettingsUpdate(body, false)).toEqual({ data: {}, error });
  });

  it("blocks season-scoped settings while a season is active", () => {
    expect(parseLeagueSettingsUpdate({ gamesPerSeason: 8 }, true)).toEqual({
      data: {},
      error: "Settings can only be changed between seasons",
    });
  });

  it("still allows operational settings while a season is active", () => {
    expect(parseLeagueSettingsUpdate({ autoSkipEnabled: false }, true)).toEqual({
      data: { autoSkipEnabled: false },
    });
  });

  it("rejects empty and unknown-only payloads", () => {
    expect(parseLeagueSettingsUpdate({}, false).error).toBe("No recognized settings provided");
    expect(parseLeagueSettingsUpdate({ mystery: true }, false).error).toBe("No recognized settings provided");
  });
});
