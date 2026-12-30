import { describe, expect, it } from 'vitest';
import type { Interval, LogEvent } from '@ffxiv/core';
import { type JobRotation, RotationTracker, rotationView } from '../src/rotation';

const ME = '10AAAAAA';
const BOSS = '40000001';
const WAR = 21;
const RUSH = 7386;
const RELEASE = 7389;
const BERSERK = 38;
const TEMPEST = 2677;
const BLEED = 1871;

const TABLE: Record<number, JobRotation> = {
  [WAR]: {
    upkeep: [
      { name: "Storm's Eye buff", statusIds: [TEMPEST], level: 50 },
      { name: 'Bleed', statusIds: [BLEED], level: 60, onEnemy: true },
    ],
    cooldowns: [
      { stages: [{ level: 6, name: 'Berserk', recastSec: 60 }, { level: 70, name: 'Inner Release', recastSec: 60 }], actionIds: [BERSERK, RELEASE] },
      { stages: [{ level: 62, name: 'Onslaught', recastSec: 30, charges: 2 }, { level: 88, name: 'Onslaught', recastSec: 30, charges: 3 }], actionIds: [RUSH] },
    ],
  },
};

const combat = (t: number, on: boolean): LogEvent => ({ type: 'inCombat', t, inActCombat: on, inGameCombat: on });
const level = (n: number, jobId = WAR, id = ME): LogEvent => ({ type: 'combatant', t: 0, id, jobId, level: n });
const use = (t: number, actionId: number, more: Partial<Extract<LogEvent, { type: 'ability' }>> = {}): LogEvent => ({
  type: 'ability', t, sourceId: ME, actionId, actionName: '', targetId: BOSS, targetName: '', damage: 100, bonusPct: 0,
  targetCurrentHp: 1, targetMaxHp: 2, targetIndex: 0, targetCount: 1, ...more,
});
const gain = (t: number, statusId: number, durationSec: number, targetId = ME, sourceId = ME): LogEvent =>
  ({ type: 'statusGain', t, statusId, durationSec, sourceId, targetId });
const lose = (t: number, statusId: number, targetId = ME, sourceId = ME): LogEvent => ({ type: 'statusLose', t, statusId, sourceId, targetId });

function at(now: number, events: LogEvent[], active: Interval[] = [[0, now]]) {
  const tracker = new RotationTracker(ME, TABLE, () => active);
  events.forEach((e) => tracker.handle(e));
  return tracker.snapshot(now);
}
const upkeep = (now: number, events: LogEvent[], active?: Interval[]) => at(now, events, active)?.upkeep;
const cooldown = (name: string, now: number, events: LogEvent[], active?: Interval[]) => at(now, events, active)?.cooldowns.find((c) => c.name === name);

describe('buffs and damage over time', () => {
  it('reads 0% when the buff was never up', () => {
    expect(upkeep(100, [level(50), combat(0, true)])).toEqual([{ name: "Storm's Eye buff", pct: 0 }]);
  });

  it('measures how long it was up, through refreshes', () => {
    expect(upkeep(100, [level(50), combat(0, true), gain(10, TEMPEST, 30), gain(30, TEMPEST, 60)])).toEqual([{ name: "Storm's Eye buff", pct: 80 }]);
  });

  it('stops when the buff is lost early', () => {
    expect(upkeep(100, [level(50), combat(0, true), gain(0, TEMPEST, 60), lose(25, TEMPEST)])![0]!.pct).toBe(25);
  });

  it('counts a buff that was already up when the pull started', () => {
    expect(upkeep(40, [level(50), gain(-10, TEMPEST, 30), combat(0, true)])![0]!.pct).toBe(50);
  });

  it('ignores the same buff from another player', () => {
    expect(upkeep(40, [level(50), combat(0, true), gain(0, TEMPEST, 40, '10BBBBBB', '10BBBBBB')])![0]!.pct).toBe(0);
  });

  it('only counts time the boss could be hit', () => {
    expect(upkeep(100, [level(50), combat(0, true), gain(0, TEMPEST, 50)], [[0, 50], [90, 100]])![0]!.pct).toBeCloseTo(83.3, 1);
  });

  it('counts damage over time on any enemy, and one enemy losing it does not end the other', () => {
    const events = [level(60), combat(0, true), gain(0, BLEED, 30, BOSS), gain(0, BLEED, 60, '40000002'), lose(20, BLEED, BOSS)];
    expect(upkeep(100, events)![1]).toEqual({ name: 'Bleed', pct: 60 });
  });

  it('does not ask for damage over time while hitting packs', () => {
    const events = [level(60), combat(0, true), use(1, 1, { targetCount: 5 }), use(3, 1, { targetCount: 5 }), use(5, 1)];
    expect(upkeep(100, events)!.map((u) => u.name)).toEqual(["Storm's Eye buff"]);
  });

  it('leaves out what you have not learned at this level', () => {
    expect(upkeep(100, [level(49), combat(0, true)])).toEqual([]);
  });
});

describe('cooldowns', () => {
  it('counts uses against how many were possible', () => {
    const events = [level(60), combat(0, true), use(0, BERSERK), use(100, BERSERK)];
    expect(cooldown('Berserk', 200, events)).toMatchObject({ used: 2, possible: 4 });
  });

  it('starts with all charges and adds one each recharge', () => {
    expect(cooldown('Onslaught', 100, [level(90), combat(0, true)])).toMatchObject({ used: 0, possible: 6 });
    expect(cooldown('Onslaught', 100, [level(80), combat(0, true)])).toMatchObject({ possible: 5 });
  });

  it('takes charges spent before the pull into account', () => {
    expect(cooldown('Onslaught', 20, [level(90), use(-3, RUSH), use(-2, RUSH), use(-1, RUSH), combat(0, true)])).toMatchObject({ used: 0, possible: 0 });
  });

  it('does not expect uses while the boss is away', () => {
    expect(cooldown('Inner Release', 200, [level(90), combat(0, true)], [[0, 50], [190, 200]])).toMatchObject({ possible: 2 });
  });

  it('allows a few seconds before counting a use as possible', () => {
    expect(cooldown('Inner Release', 62, [level(90), combat(0, true)])).toMatchObject({ possible: 1 });
  });

  it('never shows more used than possible', () => {
    expect(cooldown('Inner Release', 20, [level(90), combat(0, true), use(1, RELEASE), use(10, RELEASE)])).toMatchObject({ used: 2, possible: 2 });
  });

  it('counts an attack that hits several enemies once, and ignores other players', () => {
    const events = [level(90), combat(0, true), use(1, RUSH, { targetIndex: 0 }), use(1, RUSH, { targetIndex: 1 }), use(2, RUSH, { sourceId: '10BBBBBB' })];
    expect(cooldown('Onslaught', 20, events)).toMatchObject({ used: 1 });
  });

  it('uses the name and level of the skill you have', () => {
    expect(at(100, [level(69), combat(0, true)])!.cooldowns.map((c) => c.name)).toEqual(['Berserk', 'Onslaught']);
    expect(at(100, [level(50), combat(0, true)])!.cooldowns.map((c) => c.name)).toEqual(['Berserk']);
  });
});

describe('RotationTracker', () => {
  it('has nothing to say before a pull, without a level, or for a job it does not know', () => {
    expect(at(10, [level(90)])).toBeNull();
    expect(at(10, [combat(0, true)])).toBeNull();
    expect(at(10, [level(90, 36), combat(0, true)])).toBeNull();
  });

  it('ignores the level of other players', () => {
    expect(at(10, [level(90, WAR, '10BBBBBB'), combat(0, true)])).toBeNull();
  });

  it('treats a base class as its job', () => {
    expect(at(100, [level(20, 3), combat(0, true)])!.cooldowns.map((c) => c.name)).toEqual(['Berserk']);
  });

  it('starts over on a new pull and freezes the last one when it ends', () => {
    const events = [level(90), combat(0, true), use(1, RELEASE), combat(50, false), combat(100, true), use(105, RUSH), combat(120, false), use(130, RUSH)];
    expect(cooldown('Onslaught', 200, events, [[100, 120]])).toMatchObject({ used: 1 });
    expect(cooldown('Inner Release', 200, events, [[100, 120]])).toMatchObject({ used: 0 });
  });

  it('keeps the job and level of the pull after you change job or leave the duty', () => {
    const tracker = new RotationTracker(ME, TABLE, () => [[0, 100]]);
    [level(50), combat(0, true), combat(100, false), level(97)].forEach((e) => tracker.handle(e));
    expect(tracker.snapshot(200)!.cooldowns.map((c) => c.name)).toEqual(['Berserk']);
  });

  it('can be told your level when the overlay loads mid-duty', () => {
    const tracker = new RotationTracker(ME, TABLE, () => [[0, 100]]);
    tracker.setJob(WAR, 90);
    tracker.handle(combat(0, true));
    expect(tracker.snapshot(100)!.cooldowns).toHaveLength(2);
  });
});

describe('rotationView', () => {
  const none = { activeSec: 300, upkeep: [], cooldowns: [], pause: null };
  const cd = (name: string, used: number, possible: number, recastSec = 30) => ({ name, used, possible, recastSec });

  it('is empty without a pull', () => {
    expect(rotationView(null)).toEqual([]);
  });

  it('shows a buff that dropped and leaves out one that was kept up', () => {
    expect(rotationView({ ...none, upkeep: [{ name: "Storm's Eye buff", pct: 12.4 }, { name: 'Dia', pct: 92 }] })).toEqual(["Storm's Eye buff up 12%"]);
  });

  it('shows cooldowns with two or more missed uses, biggest loss first', () => {
    const cooldowns = [cd('Upheaval', 8, 10), cd('Infuriate', 5, 6, 60), cd('Onslaught', 3, 12), cd('Empyreal Arrow', 18, 20, 15)];
    expect(rotationView({ ...none, cooldowns })).toEqual(['Onslaught 3 of 12', 'Upheaval 8 of 10']);
  });

  it('shows a skill you never pressed in a long fight, but not in a short one', () => {
    const cooldowns = [cd('Brotherhood', 0, 1, 120)];
    expect(rotationView({ ...none, activeSec: 100, cooldowns })).toEqual(['Brotherhood 0 of 1']);
    expect(rotationView({ ...none, activeSec: 60, cooldowns })).toEqual([]);
  });

  it('shows at most three cooldowns', () => {
    expect(rotationView({ ...none, cooldowns: ['A', 'B', 'C', 'D'].map((n) => cd(n, 0, 5)) })).toHaveLength(3);
  });

  it('shows a long pause and when it happened', () => {
    expect(rotationView({ ...none, pause: { atSec: 271, sec: 8.7 } })).toEqual(['9s pause at 4:31']);
    expect(rotationView({ ...none, pause: { atSec: 271, sec: 3 } })).toEqual([]);
  });

  it('waits until there is enough of a pull to judge', () => {
    expect(rotationView({ ...none, activeSec: 20, upkeep: [{ name: 'Dia', pct: 0 }] })).toEqual([]);
  });
});
