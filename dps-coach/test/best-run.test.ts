import type { LogEvent } from '@ffxiv/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { type BestRun, BestRunTracker } from '../src/best-run';

const ME = '10AAAAAA';
const BOSS = '40000001';
const ADD = '40000002';
const KEY = '1A4|20|Demon Tome|1000';

const combat = (t: number, on: boolean): LogEvent => ({ type: 'inCombat', t, inActCombat: on, inGameCombat: on });
const hit = (t: number, over: Partial<Extract<LogEvent, { type: 'ability' }>> = {}): LogEvent => ({
  type: 'ability', t, sourceId: ME, actionId: 0x35, actionName: '', targetId: BOSS, targetName: 'Demon Tome', damage: 100, bonusPct: 0,
  targetCurrentHp: 1000, targetMaxHp: 1000, targetIndex: 0, targetCount: 1, ...over,
});
const lastHit = (t: number) => hit(t, { targetCurrentHp: 101 });
const signal = (t: number, kind: 'music' | 'victory' = 'music'): LogEvent => ({ type: 'dutySignal', t, signal: kind });

let runs: Map<string, BestRun>;
let pct: (t: number) => number | null;

function tracker() {
  return new BestRunTracker(ME, { runs, pctAt: (t) => pct(t), where: () => '1A4|20' });
}
function fight(events: LogEvent[], on = tracker()) {
  events.forEach((e) => on.handle(e));
  return on;
}
const kill = [combat(0, true), hit(1), lastHit(59), signal(60), combat(60, false)];

beforeEach(() => {
  runs = new Map();
  pct = () => 90;
});

describe('saving a best run', () => {
  it('saves the first kill of a boss, sampled every 5 seconds', () => {
    pct = (t) => 60 + t / 2;
    fight(kill);
    expect(runs.get(KEY)!.pct).toBe(90);
    expect(runs.get(KEY)!.curve).toHaveLength(12);
    expect(runs.get(KEY)!.curve.slice(0, 2)).toEqual([62.5, 65]);
  });

  it('replaces it when a later kill does better', () => {
    runs.set(KEY, { pct: 85, curve: [85] });
    expect(fight(kill).snapshot(70)).toMatchObject({ result: 'beaten', bestPct: 90, previousPct: 85 });
    expect(runs.get(KEY)!.pct).toBe(90);
  });

  it('keeps it when a later kill does worse', () => {
    runs.set(KEY, { pct: 95, curve: [95] });
    expect(fight(kill).snapshot(70)).toMatchObject({ result: 'missed', bestPct: 95, gap: -5 });
    expect(runs.get(KEY)!.pct).toBe(95);
  });

  it('compares a kill with the whole best run, not the moment the boss died', () => {
    runs.set(KEY, { pct: 95, curve: Array(30).fill(50) });
    expect(fight(kill).snapshot(70)!.gap).toBe(-5);
  });

  it('waits for a kill signal that arrives just after combat ends', () => {
    const t = fight([combat(0, true), hit(1), lastHit(59), combat(60, false)]);
    expect(runs.size).toBe(0);
    t.handle(signal(64, 'victory'));
    expect(runs.size).toBe(1);
  });

  it('saves a kill once even if more signals follow', () => {
    const t = fight(kill);
    t.handle(signal(62));
    expect(t.snapshot(70)).toMatchObject({ result: 'first' });
  });

  it.each([
    ['a wipe, which has no signal', [combat(0, true), hit(1), lastHit(59), combat(60, false)]],
    ['a music change long before the end', [combat(0, true), signal(5), hit(6), lastHit(59), combat(60, false)]],
    ['a music change long after the end', [combat(0, true), hit(1), lastHit(59), combat(60, false), signal(75)]],
    ['a phase change with the boss still healthy', [combat(0, true), hit(1), hit(58), signal(59), combat(60, false)]],
    ['a very short fight', [combat(0, true), hit(1), lastHit(19), signal(20), combat(20, false)]],
    ['a kill where I died', [combat(0, true), hit(1), { type: 'death', t: 20, targetId: ME, sourceId: BOSS } as LogEvent, lastHit(59), signal(60), combat(60, false)]],
  ])('does not save %s', (_, events) => {
    fight(events);
    expect(runs.size).toBe(0);
  });

  it('trusts a duty win even when the last hit seen left the boss with health', () => {
    fight([combat(0, true), hit(1), hit(59, { targetCurrentHp: 300 }), signal(60, 'victory'), combat(60, false)]);
    expect(runs.size).toBe(1);
  });

  it('names the run after the enemy with the most health', () => {
    const add = hit(2, { targetId: ADD, targetName: 'Page', targetMaxHp: 50, targetCurrentHp: 50 });
    fight([combat(0, true), add, hit(3), lastHit(59), signal(60), combat(60, false)]);
    expect([...runs.keys()]).toEqual([KEY]);
  });

  it('counts hits from the party but not hits on the party', () => {
    const onPlayer = hit(2, { sourceId: BOSS, targetId: '10BBBBBB', targetName: 'Someone Else', targetMaxHp: 99999 });
    fight([combat(0, true), onPlayer, hit(3, { sourceId: '10BBBBBB' }), lastHit(59), signal(60), combat(60, false)]);
    expect([...runs.keys()]).toEqual([KEY]);
  });

  it('keeps one run for twin bosses, whichever is hit first', () => {
    const twin = (t: number, name: string, id: string) => hit(t, { targetId: id, targetName: name, targetCurrentHp: 101 });
    fight([combat(0, true), twin(1, 'Anther', ADD), twin(59, 'Birch', BOSS), signal(60), combat(60, false)]);
    fight([combat(0, true), twin(1, 'Birch', BOSS), twin(59, 'Anther', ADD), signal(60), combat(60, false)]);
    expect(runs.size).toBe(1);
  });

  it('saves the numbers as they were shown during the fight', () => {
    let shown = 97;
    pct = () => shown;
    const t = fight([combat(0, true), hit(1), hit(6)]);
    shown = 90;
    fight([lastHit(59), signal(60), combat(60, false)], t);
    expect(runs.get(KEY)!.curve.slice(0, 2)).toEqual([97, 90]);
  });

  it('saves nothing until the job and place are known', () => {
    const unknown = new BestRunTracker(ME, { runs, pctAt: () => 90, where: () => null });
    expect(fight(kill, unknown).snapshot(70)).toBeNull();
    expect(runs.size).toBe(0);
  });
});

describe('racing a best run', () => {
  beforeEach(() => runs.set(KEY, { pct: 92, curve: [80, 85, 90] }));

  it('shows nothing until the boss is hit, or for a boss without a best run', () => {
    expect(tracker().snapshot(0)).toBeNull();
    expect(fight([combat(0, true)]).snapshot(3)).toBeNull();
    expect(fight([combat(0, true), hit(1, { targetName: 'Page' })]).snapshot(20)).toBeNull();
  });

  it('compares with the best run at the same moment of the fight', () => {
    const t = fight([combat(100, true), hit(101)]);
    expect(t.snapshot(111)).toEqual({ result: 'racing', bestPct: 92, previousPct: null, ghostPct: 85, gap: 5 });
  });

  it('has no gap in the first seconds', () => {
    expect(fight([combat(0, true), hit(1)]).snapshot(4)).toMatchObject({ bestPct: 92, ghostPct: null, gap: null });
  });

  it('compares with the final number once the best run is over', () => {
    expect(fight([combat(0, true), hit(1)]).snapshot(40)).toMatchObject({ ghostPct: 92, gap: -2 });
  });

  it('stops the clock when the pull ends', () => {
    expect(fight([combat(0, true), hit(1), combat(11, false)]).snapshot(500)).toMatchObject({ ghostPct: 85, gap: 5 });
  });

  it('starts over on the next pull', () => {
    expect(fight([combat(0, true), hit(1), combat(11, false), combat(20, true)]).snapshot(30)).toBeNull();
  });

  it('does not race an earlier fight when its boss returns with different health', () => {
    expect(fight([combat(0, true), hit(1, { targetMaxHp: 700 })]).snapshot(20)).toBeNull();
  });
});
