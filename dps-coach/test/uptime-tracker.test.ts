import { describe, expect, it } from 'vitest';
import type { LogEvent } from '@ffxiv/core';
import { UptimeTracker } from '../src/uptime-tracker';

const ME = '10AAAAAA';
const MOB = '40000001';
const GCDS: Record<number, number> = { 0x35: 2.5, 0xdf0: 2.5 };
const lookup = (id: number) => GCDS[id];

const combat = (t: number, on: boolean, game = on): LogEvent => ({ type: 'inCombat', t, inActCombat: on, inGameCombat: game });
const hit = (t: number, actionId: number, sourceId = ME, targetIndex = 0): LogEvent => ({
  type: 'ability', t, sourceId, actionId, actionName: '', targetId: MOB, targetName: '', damage: 100, bonusPct: 0,
  targetCurrentHp: 1, targetMaxHp: 2, targetIndex, targetCount: 1,
});

function track(events: LogEvent[], graceSec = 0) {
  const tracker = new UptimeTracker(ME, lookup, { graceSec });
  events.forEach((e) => tracker.handle(e));
  return tracker;
}

describe('UptimeTracker', () => {
  it('reports full uptime for back-to-back instant GCDs', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(2.5, 0x35), hit(5, 0x35), hit(7.5, 0x35)]);
    expect(tracker.snapshot(10)).toMatchObject({ pct: 100, heat: 'hot', gcdCount: 4 });
  });

  it('counts a gap between GCDs as lost uptime', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(5, 0x35)]);
    expect(tracker.snapshot(7.5)!.pct).toBeCloseTo((5 / 7.5) * 100);
  });

  it('ignores oGCDs, auto-attacks and extra targets of an AoE', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(1, 0x07), hit(1.5, 0x35, ME, 1), hit(2.5, 0x35)]);
    expect(tracker.snapshot(5)!.gcdCount).toBe(2);
  });

  it('ignores other players but counts their damage as the enemy being engaged', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(6, 0x35, '10BBBBBB')]);
    expect(tracker.snapshot(14)!.activeSec).toBe(14);
    expect(tracker.snapshot(14)!.gcdCount).toBe(1);
  });

  it('covers a hard cast from its start and counts cancels', () => {
    const tracker = track([
      combat(0, true),
      hit(0, 0x07, '10BBBBBB'),
      { type: 'castStart', t: 0, sourceId: ME, actionId: 0xdf0, castSec: 2.5 },
      hit(2.5, 0xdf0),
      { type: 'castStart', t: 2.5, sourceId: ME, actionId: 0xdf0, castSec: 2.5 },
      { type: 'cancel', t: 4, sourceId: ME, actionId: 0xdf0, reason: 'Cancelled' },
    ]);
    expect(tracker.snapshot(5)).toMatchObject({ pct: 50, cancels: 1 });
  });

  it('excludes time spent dead until the next own action', () => {
    const tracker = track([
      combat(0, true), hit(0, 0x35),
      { type: 'death', t: 2.5, targetId: ME, sourceId: MOB },
      hit(5, 0x35, '10BBBBBB'),
      hit(10, 0x35), hit(12.5, 0x35),
    ]);
    expect(tracker.snapshot(15)).toMatchObject({ pct: 100, activeSec: 7.5 });
  });

  it('starts a new pull when combat starts again', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), combat(2, false), combat(100, true), hit(100, 0x35), hit(102.5, 0x35)]);
    expect(tracker.snapshot(105)).toMatchObject({ pct: 100, gcdCount: 2 });
  });

  it('freezes the last pull once combat ends', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(2.5, 0x35), combat(5, false)]);
    expect(tracker.snapshot(60)).toMatchObject({ pct: 100, activeSec: 5 });
  });

  it('ends the pull when ACT ends the encounter even if the game still shows combat', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(2.5, 0x35), combat(5, false, true), combat(50, true), hit(50, 0x35)]);
    expect(tracker.snapshot(52.5)).toMatchObject({ pct: 100, gcdCount: 1, activeSec: 2.5 });
  });

  it('does not start a pull from game combat alone', () => {
    expect(track([combat(0, false, true), hit(0, 0x35)]).snapshot(5)).toBeNull();
  });

  it('applies the optional grace period', () => {
    const tracker = track([combat(0, true), hit(3, 0x35), hit(5.5, 0x35)], 3);
    expect(tracker.snapshot(8)).toMatchObject({ pct: 100, activeSec: 5 });
  });

  it('has no reading before any combat', () => {
    expect(track([]).snapshot(10)).toBeNull();
  });

  it('finds the longest pause and when it started', () => {
    const tracker = track([combat(0, true), ...[0, 2.5, 5].map((t) => hit(t, 0x35)), ...[8, 12, 15].map((t) => hit(t, 0x35, '10BBBBBB')), hit(16, 0x35), hit(18.5, 0x35), combat(25, false)]);
    expect(tracker.longestPause(30)).toEqual({ atSec: 7.5, sec: 8.5 });
  });

  it('does not call it a pause when nobody could hit the boss', () => {
    const tracker = track([combat(0, true), hit(0, 0x35), hit(20, 0x35), combat(22, false)]);
    expect(tracker.longestPause(30)).toBeNull();
  });

  it('has no pause before any combat', () => {
    expect(track([]).longestPause(10)).toBeNull();
  });
});
