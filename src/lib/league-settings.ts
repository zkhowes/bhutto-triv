export const ALWAYS_EDITABLE_LEAGUE_SETTINGS = [
  "maxPlayers",
  "autoSkipEnabled",
  "quietHoursEnabled",
  "quietHoursStart",
  "quietHoursEnd",
] as const;

export const SEASON_LOCKED_LEAGUE_SETTINGS = [
  "gamesPerSeason",
  "answerTimerSeconds",
] as const;

type LeagueSetting =
  | (typeof ALWAYS_EDITABLE_LEAGUE_SETTINGS)[number]
  | (typeof SEASON_LOCKED_LEAGUE_SETTINGS)[number];

const validators: Record<LeagueSetting, (value: unknown) => boolean> = {
  maxPlayers: (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 2 && value <= 10,
  gamesPerSeason: (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 50,
  answerTimerSeconds: (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 600,
  autoSkipEnabled: (value) => typeof value === "boolean",
  quietHoursEnabled: (value) => typeof value === "boolean",
  quietHoursStart: (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 23,
  quietHoursEnd: (value) =>
    typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 23,
};

export function parseLeagueSettingsUpdate(
  body: unknown,
  hasActiveSeason: boolean
): { data: Record<string, unknown>; error?: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { data: {}, error: "Invalid settings payload" };
  }

  const input = body as Record<string, unknown>;
  const allowed = [
    ...ALWAYS_EDITABLE_LEAGUE_SETTINGS,
    ...SEASON_LOCKED_LEAGUE_SETTINGS,
  ] as LeagueSetting[];
  const data: Record<string, unknown> = {};

  for (const field of allowed) {
    if (input[field] === undefined) continue;
    if (hasActiveSeason && SEASON_LOCKED_LEAGUE_SETTINGS.includes(
      field as (typeof SEASON_LOCKED_LEAGUE_SETTINGS)[number]
    )) {
      return { data: {}, error: "Settings can only be changed between seasons" };
    }
    if (!validators[field](input[field])) {
      return { data: {}, error: `Invalid value for ${field}` };
    }
    data[field] = input[field];
  }

  if (Object.keys(data).length === 0) {
    return { data: {}, error: "No recognized settings provided" };
  }

  return { data };
}
