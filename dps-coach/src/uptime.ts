import { type Interval, intersect, subtract, totalLength, union } from '@ffxiv/core';

export interface GcdUse {
  t: number;
  castSec: number;
  recastSec: number;
}

export type Heat = 'cold' | 'warm' | 'hot';

const MIN_SPEED_SAMPLES = 8;
const MAX_SPEED_GAP_SEC = 3.5;
export const IDLE_WINDOW_SEC = 8;

export function speedFactor(instantGcdTimes: readonly number[], baseRecastSec: number): number {
  const gaps: number[] = [];
  for (let i = 1; i < instantGcdTimes.length; i++) {
    const gap = instantGcdTimes[i]! - instantGcdTimes[i - 1]!;
    if (gap > 0 && gap < MAX_SPEED_GAP_SEC) gaps.push(gap);
  }
  if (gaps.length < MIN_SPEED_SAMPLES) return 1;
  gaps.sort((a, b) => a - b);
  // Lower quartile: weaving and movement only ever stretch gaps, so the short end shows true GCD speed.
  const lowerQuartile = gaps[Math.floor((gaps.length - 1) * 0.25)]!;
  return Math.min(1, lowerQuartile / baseRecastSec);
}

export function gcdIntervals(uses: readonly GcdUse[], factor: number): Interval[] {
  return union(uses.map(({ t, castSec, recastSec }) => [t, t + Math.max(castSec, recastSec * factor)] as const));
}

export interface ActivityInput {
  combat: readonly Interval[];
  dead: readonly Interval[];
  enemyDamageTimes: readonly number[];
  now: number;
  graceSec?: number;
}

export function activeIntervals({ combat, dead, enemyDamageTimes, now, graceSec = 0 }: ActivityInput): Interval[] {
  const engaged = enemyDamageTimes.map((t) => [t, t + IDLE_WINDOW_SEC] as const);
  const grace = graceSec > 0 ? combat.map(([start]) => [start, start + graceSec] as const) : [];
  const fighting = intersect(intersect(combat, engaged), [[-Infinity, now]]);
  return subtract(fighting, [...dead, ...grace]);
}

export function uptimePct(active: readonly Interval[], gcd: readonly Interval[]): number | null {
  const activeSec = totalLength(active);
  if (activeSec === 0) return null;
  return (totalLength(intersect(gcd, active)) / activeSec) * 100;
}

export function heat(pct: number): Heat {
  if (pct < 85) return 'cold';
  if (pct <= 95) return 'warm';
  return 'hot';
}
