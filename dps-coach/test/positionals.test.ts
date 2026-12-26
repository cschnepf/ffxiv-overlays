import { describe, expect, it } from 'vitest';
import type { LogEvent } from '@ffxiv/core';
import { PositionalTracker, positionalsView } from '../src/positionals';

const ME = '10AAAAAA';
const TABLE = { 66: { name: 'Demolish', side: 'rear' as const }, 56: { name: 'Snap Punch', side: 'flank' as const } };

const combat = (t: number, on: boolean): LogEvent => ({ type: 'inCombat', t, inActCombat: on, inGameCombat: on });
const hit = (t: number, actionId: number, bonusPct: number, sourceId = ME, targetIndex = 0): LogEvent => ({
  type: 'ability', t, sourceId, actionId, actionName: '', targetId: '40000001', targetName: '', damage: 100, bonusPct,
  targetCurrentHp: 1, targetMaxHp: 2, targetIndex, targetCount: 1,
});

function track(events: LogEvent[]) {
  const tracker = new PositionalTracker(ME, TABLE);
  events.forEach((e) => tracker.handle(e));
  return tracker.snapshot();
}

describe('PositionalTracker', () => {
  it('counts a bonus as a hit and no bonus as a miss', () => {
    expect(track([combat(0, true), hit(1, 66, 17), hit(2, 66, 0), hit(3, 56, 13)])).toEqual([
      { name: 'Demolish', side: 'rear', hits: 1, total: 2 },
      { name: 'Snap Punch', side: 'flank', hits: 1, total: 1 },
    ]);
  });

  it('ignores other players, extra AoE targets and non-positional actions', () => {
    expect(track([combat(0, true), hit(1, 66, 17, '10BBBBBB'), hit(2, 66, 0, ME, 1), hit(3, 53, 0)])).toEqual([]);
  });

  it('ignores a positional that did no damage, such as a miss on an invulnerable target', () => {
    expect(track([combat(0, true), { ...(hit(1, 66, 0) as Extract<LogEvent, { type: 'ability' }>), damage: 0 }])).toEqual([]);
  });

  it('resets when a new pull starts and keeps the last pull after combat', () => {
    expect(track([combat(0, true), hit(1, 66, 0), combat(5, false), combat(10, true), hit(11, 66, 17), combat(15, false)])).toEqual([
      { name: 'Demolish', side: 'rear', hits: 1, total: 1 },
    ]);
  });
});

describe('positionalsView', () => {
  it('formats each positional with rear or side wording and flags misses', () => {
    expect(positionalsView([
      { name: 'Demolish', side: 'rear', hits: 4, total: 5 },
      { name: 'Snap Punch', side: 'flank', hits: 3, total: 3 },
    ])).toEqual([
      { text: 'Demolish rear 4/5', missed: true },
      { text: 'Snap Punch side 3/3', missed: false },
    ]);
  });

  it('is empty when no positionals were used', () => {
    expect(positionalsView([])).toEqual([]);
  });
});
