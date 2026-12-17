import { describe, expect, it } from 'vitest';
import { clip, intersect, subtract, totalLength, union } from '../src/intervals';

describe('union', () => {
  it('merges overlapping and touching intervals, sorted', () => {
    expect(union([[5, 7], [0, 2], [1, 3], [3, 4]])).toEqual([[0, 4], [5, 7]]);
  });

  it('drops empty intervals', () => {
    expect(union([[2, 2], [3, 1]])).toEqual([]);
  });
});

describe('intersect', () => {
  it('keeps only time present in both sets', () => {
    expect(intersect([[0, 10]], [[2, 3], [8, 12]])).toEqual([[2, 3], [8, 10]]);
  });

  it('is empty when nothing overlaps', () => {
    expect(intersect([[0, 1]], [[1, 2]])).toEqual([]);
  });
});

describe('subtract', () => {
  it('removes time present in the second set', () => {
    expect(subtract([[0, 10]], [[2, 3], [8, 12]])).toEqual([[0, 2], [3, 8]]);
  });

  it('returns the first set when nothing overlaps', () => {
    expect(subtract([[0, 1], [4, 5]], [[2, 3]])).toEqual([[0, 1], [4, 5]]);
  });
});

describe('clip', () => {
  it('limits intervals to a window', () => {
    expect(clip([[0, 5], [8, 12]], 2, 10)).toEqual([[2, 5], [8, 10]]);
  });
});

describe('totalLength', () => {
  it('sums the length of merged intervals', () => {
    expect(totalLength([[0, 2], [1, 3], [5, 6]])).toBe(4);
  });
});
