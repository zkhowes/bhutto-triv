// Ordered contract shared by the manual picker and every batch of Monk ideas.
// Legacy free-text questions can still be replayed but cannot be created.
export const AUTHORING_FORMATS = ["multiple_choice", "multi_select", "price_is_right", "ordering"] as const;
export type AuthoringFormat = typeof AUTHORING_FORMATS[number];
export type Seed = { format: AuthoringFormat; prompt: string; angle: string };

export function isAuthoringFormat(value: unknown): value is AuthoringFormat {
  return AUTHORING_FORMATS.some(format => format === value);
}
