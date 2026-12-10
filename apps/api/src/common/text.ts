/** Canonical form for matching Hebrew place names: no quotes/gershayim, hyphens as spaces, single spaces. */
export function normName(s: string): string {
  return s
    .replace(/["'״׳`]/g, '')
    .replace(/[-–־]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
