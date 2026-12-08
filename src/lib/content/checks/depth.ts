/** Far deeper than any valid content file (about 6 levels), shallow enough to keep recursion safe. */
export const MAX_JSON_DEPTH = 32;

/** True when `value` nests arrays/objects more than `max` levels deep. Recursion stops at `max`. */
export function exceedsDepth(value: unknown, max: number = MAX_JSON_DEPTH, depth = 0): boolean {
  if (value === null || typeof value !== "object") return false;
  if (depth >= max) return true;
  const children: unknown[] = Array.isArray(value) ? value : Object.values(value);
  return children.some((child) => exceedsDepth(child, max, depth + 1));
}
