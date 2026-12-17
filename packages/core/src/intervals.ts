export type Interval = readonly [start: number, end: number];

export function union(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [s, e] of sorted) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

export function intersect(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const left = union(a);
  const right = union(b);
  const result: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const [ls, le] = left[i]!;
    const [rs, re] = right[j]!;
    const s = Math.max(ls, rs);
    const e = Math.min(le, re);
    if (e > s) result.push([s, e]);
    if (le < re) i++;
    else j++;
  }
  return result;
}

export function subtract(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const removed = union(b);
  const result: Interval[] = [];
  for (const [start, end] of union(a)) {
    let cursor = start;
    for (const [rs, re] of removed) {
      if (re <= cursor || rs >= end) continue;
      if (rs > cursor) result.push([cursor, rs]);
      cursor = Math.max(cursor, re);
    }
    if (cursor < end) result.push([cursor, end]);
  }
  return result;
}

export function clip(intervals: readonly Interval[], from: number, to: number): Interval[] {
  return intersect(intervals, [[from, to]]);
}

export function totalLength(intervals: readonly Interval[]): number {
  return union(intervals).reduce((sum, [s, e]) => sum + (e - s), 0);
}
