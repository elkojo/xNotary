import { describe, expect, it } from 'vitest';

import { tally, type Tallied } from './tally';

const signature = (matches: Tallied['matches']): Tallied => ({ isTimestamp: false, matches });
const timestamp = (matches: Tallied['matches']): Tallied => ({ isTimestamp: true, matches });

describe('tally', () => {
  it('says how many are here and how many still match', () => {
    expect(tally([signature('no')])).toBe('1 digital signature found, 0 still match this file.');
    expect(tally([signature('yes')])).toBe('1 digital signature found, 1 still matches this file.');
    expect(tally([signature('yes'), signature('yes'), signature('no')])).toBe('3 digital signatures found, 2 still match this file.');
  });

  it('counts timestamps apart from signatures', () => {
    expect(tally([signature('yes'), timestamp('yes')])).toBe(
      '1 digital signature found, 1 still matches this file. 1 timestamp found, 1 still matches this file.',
    );
  });

  it('does not count what it could not check as not matching', () => {
    expect(tally([signature('unknown')])).toBe('1 digital signature found, 1 could not be checked.');
    expect(tally([signature('no'), signature('unknown')])).toBe('2 digital signatures found, 0 still match this file, 1 could not be checked.');
  });

  it('says nothing when there is nothing', () => {
    expect(tally([])).toBe('');
  });
});
