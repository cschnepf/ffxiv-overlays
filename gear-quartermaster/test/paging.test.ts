import { describe, expect, it } from 'vitest';
import { nextPageStart } from '../src/paging';

describe('nextPageStart', () => {
  it.each([
    ['moves on by what was shown', 0, 3, 10, 3],
    ['starts over after the last page', 9, 1, 10, 0],
    ['stays put when everything fits', 0, 10, 10, 0],
    ['starts over when the list got shorter', 8, 3, 5, 0],
  ])('%s', (_, start, shown, total, expected) => {
    expect(nextPageStart(start, shown, total)).toBe(expected);
  });
});
