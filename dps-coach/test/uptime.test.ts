import { describe, expect, it } from 'vitest';
import { activeIntervals, gcdIntervals, heat, speedFactor, uptimePct } from '../src/uptime';

describe('speedFactor', () => {
  const evenly = (gap: number, count: number) => Array.from({ length: count }, (_, i) => i * gap);

  it('stays at 1 until there are 8 gap samples', () => {
    expect(speedFactor(evenly(2.2, 8), 2.5)).toBe(1);
  });

  it('uses the lower quartile of gaps relative to the base recast', () => {
    expect(speedFactor(evenly(2.25, 9), 2.5)).toBeCloseTo(0.9);
  });

  it('ignores gaps of 3.5 s or more, which are downtime not speed', () => {
    const times = [...evenly(2.25, 9), 30, 32.25];
    expect(speedFactor(times, 2.5)).toBeCloseTo(0.9);
  });

  it('never reports slower than the base recast', () => {
    expect(speedFactor(evenly(3, 12), 2.5)).toBe(1);
  });
});

describe('gcdIntervals', () => {
  it('covers an instant GCD for its scaled recast', () => {
    expect(gcdIntervals([{ t: 10, castSec: 0, recastSec: 2.5 }], 0.9)).toEqual([[10, 12.25]]);
  });

  it('covers a cast for the longer of cast and recast', () => {
    expect(gcdIntervals([{ t: 0, castSec: 2.8, recastSec: 2.5 }], 1)).toEqual([[0, 2.8]]);
  });

  it('merges back-to-back GCDs', () => {
    expect(gcdIntervals([{ t: 0, castSec: 0, recastSec: 2.5 }, { t: 2.5, castSec: 0, recastSec: 2.5 }], 1)).toEqual([[0, 5]]);
  });
});

describe('activeIntervals', () => {
  const base = { combat: [[0, Infinity]] as [number, number][], dead: [], enemyDamageTimes: [0, 4], now: 100 };

  it('is active while an enemy took damage in the last 8 s', () => {
    expect(activeIntervals(base)).toEqual([[0, 12]]);
  });

  it('excludes time spent dead', () => {
    expect(activeIntervals({ ...base, dead: [[5, 7]] })).toEqual([[0, 5], [7, 12]]);
  });

  it('excludes time outside game combat', () => {
    expect(activeIntervals({ ...base, combat: [[2, 6]] })).toEqual([[2, 6]]);
  });

  it('stops at now', () => {
    expect(activeIntervals({ ...base, now: 3 })).toEqual([[0, 3]]);
  });

  it('skips the grace period at each combat start when enabled', () => {
    expect(activeIntervals({ ...base, graceSec: 5 })).toEqual([[5, 12]]);
  });
});

describe('uptimePct', () => {
  it('is the share of active time covered by GCDs', () => {
    expect(uptimePct([[0, 10]], [[0, 9]])).toBe(90);
  });

  it('ignores GCD coverage outside active time', () => {
    expect(uptimePct([[0, 10]], [[5, 20]])).toBe(50);
  });

  it('is null with no active time', () => {
    expect(uptimePct([], [[0, 1]])).toBeNull();
  });
});

describe('heat', () => {
  it.each([
    [84.9, 'cold'],
    [85, 'warm'],
    [95, 'warm'],
    [95.1, 'hot'],
  ] as const)('%s%% is %s', (pct, label) => {
    expect(heat(pct)).toBe(label);
  });
});
