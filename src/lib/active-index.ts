/**
 * Arrow-key movement through a list of results: from nothing highlighted, Down starts at the first
 * item and Up at the last; otherwise one step, wrapping at both ends. Null for an empty list.
 */
export function stepIndex(current: number | null, count: number, step: 1 | -1): number | null {
  if (count === 0) return null;
  if (current === null) return step === 1 ? 0 : count - 1;
  return (((current + step) % count) + count) % count;
}
