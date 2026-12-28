/**
 * How many signatures a file carries, and how many still match it, in one sentence.
 *
 * Said first, because a page can show two names while only one of them, or neither, is a digital
 * signature that still describes the file.
 */
export interface Tallied {
  readonly isTimestamp: boolean;
  /** `unknown` when the check could not be finished, which is not the same as not matching. */
  readonly matches: 'yes' | 'no' | 'unknown';
}

export function tally(results: readonly Tallied[]): string {
  return [
    sentence(results.filter((result) => !result.isTimestamp), 'digital signature'),
    sentence(results.filter((result) => result.isTimestamp), 'timestamp'),
  ]
    .filter(Boolean)
    .join(' ');
}

function sentence(results: readonly Tallied[], noun: string): string {
  if (results.length === 0) return '';
  const matching = results.filter((result) => result.matches === 'yes').length;
  const unknown = results.filter((result) => result.matches === 'unknown').length;
  const parts = [`${results.length} ${noun}${results.length === 1 ? '' : 's'} found`];
  if (matching > 0 || unknown < results.length) parts.push(`${matching} still ${matching === 1 ? 'matches' : 'match'} this file`);
  if (unknown > 0) parts.push(`${unknown} could not be checked`);
  return `${parts.join(', ')}.`;
}
