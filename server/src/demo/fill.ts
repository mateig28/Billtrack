// The demo's first answers are written ahead (AI drafts, reviewed and edited) with {placeholders};
// the live numbers are filled in per request. No AI call, no quota, nothing a visitor can poison.

export type Placeholders = Record<string, string>;

export function fill(text: string, values: Placeholders): string {
  return text.replace(/\{([a-z_]+)\}/g, (all, name) => (Object.prototype.hasOwnProperty.call(values, name) ? values[name] : all));
}
