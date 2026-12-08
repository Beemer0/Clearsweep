/**
 * Search key normalization (docs/SCHEMA.md §8.2): lowercase, strip accents and every
 * non-alphanumeric character, so "F-150", "f 150" and "f150" all become "f150".
 */
export function compact(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]/g, "");
}
