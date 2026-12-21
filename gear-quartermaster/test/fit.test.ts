import { describe, expect, it } from 'vitest';
import { fitScale } from '../src/fit';

describe('fitScale', () => {
  it.each([
    ['fits already', { width: 400, height: 300 }, { width: 500, height: 400 }, 1],
    ['too tall', { width: 400, height: 300 }, { width: 500, height: 150 }, 0.5],
    ['too wide', { width: 400, height: 300 }, { width: 300, height: 400 }, 0.75],
    ['not laid out yet', { width: 0, height: 0 }, { width: 300, height: 200 }, 1],
  ])('%s', (_, content, space, expected) => {
    expect(fitScale(content, space)).toBe(expected);
  });
});
