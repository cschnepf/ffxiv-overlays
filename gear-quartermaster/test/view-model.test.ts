import { describe, expect, it, vi } from 'vitest';
import { bestSet } from '../src/best';
import type { GearSnapshot } from '../src/tracker';
import { gearView as viewWith, loadingView } from '../src/view-model';
import { MAX_LEVEL } from '../src/formulas';
import { JOBS, jamadhars } from './gear';

const { MNK, WAR, BLM, RPR } = JOBS;

const NOTHING = { ids: new Set<number>(), show: false };
const sourceOf = () => 'The Aery (55)';
const gearView = (snap: GearSnapshot | null, outdatedFrom?: number) => viewWith(snap, sourceOf, NOTHING, outdatedFrom);
const ignoring = (snap: GearSnapshot, show: boolean, ...slots: string[]) => {
  const ids = new Set(gearView(snap).pieces.filter((row) => slots.includes(row.slot)).map((row) => row.id));
  return viewWith(snap, sourceOf, { ids, show });
};

const snapshot = (over: Partial<GearSnapshot> = {}): GearSnapshot => ({
  jobId: 20, level: 56, synced: false, slots: {}, lastSwap: null,
  stats: { main: 616, directHit: 587, criticalHit: 500, determination: 303, speed: 534, tenacity: 349, piety: 212 }, ...over,
});

describe('gearView', () => {
  it('waits for stats', () => {
    expect(gearView(null)).toMatchObject({ value: '—', detail: 'swap a piece of gear or your job to start' });
  });

  it('says when a job or level is not covered', () => {
    expect(gearView(snapshot({ jobId: 8 })).detail).toBe('combat jobs only');
    expect(gearView(snapshot({ level: MAX_LEVEL + 1 })).detail).toBe(`no data past level ${MAX_LEVEL} yet`);
    expect(gearView(snapshot({ level: 40 })).detail).toBe('level 50 and up only');
    expect(gearView(snapshot({ jobId: RPR, level: 69 })).detail).toBe('level 70 and up only');
  });

  it('scores the best set at 100%', () => {
    const { stats, pieces } = bestSet(56, MNK);
    const weapon = pieces.find((p) => p.item.slot === 'weapon')!;
    const view = gearView(snapshot({ stats, slots: { weapon } }));
    expect(view.value).toBe('100%');
  });

  it('says how much melds can add', () => {
    expect(gearView(snapshot()).detail).toBe('of level 56 BiS · melds +1.1%');
  });

  it('says when melds are not worth it', () => {
    expect(gearView(snapshot({ level: 57 })).detail).toBe('of level 57 BiS · skip melds (+0.5%)');
  });

  it('leaves melds out when the best set has no slots for them', () => {
    expect(gearView(snapshot({ level: 50 })).detail).toBe('of level 50 BiS');
  });

  it('scores every kind of job', () => {
    for (const jobId of [WAR, BLM]) {
      const { stats } = bestSet(90, jobId);
      expect(gearView(snapshot({ jobId, level: 90, stats })).value).toBe('100%');
    }
  });

  it('names the stats each job uses', () => {
    const names = (jobId: number) => gearView(snapshot({ jobId })).stats.map((row) => row.name);
    expect(names(WAR)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed', 'Tenacity']);
    expect(names(BLM)).toEqual(['Intelligence', 'Direct hit', 'Critical hit', 'Determination', 'Spell speed']);
  });

  it('says the weapon is assumed until it has been seen', () => {
    expect(gearView(snapshot()).note).toBe('weapon not seen yet: assuming the best');
    expect(gearView(snapshot({ slots: { weapon: jamadhars } })).note).toBe('');
  });

  it('says how old the gear list is when it could not be refreshed', () => {
    const saved = new Date(2026, 11, 19).getTime();
    expect(gearView(snapshot(), saved).note).toBe("can't reach xivapi: using gear list from Dec 19");
  });

  it('looks up sources only for the pieces it shows and you lack', () => {
    const lookUp = vi.fn(() => 'somewhere');
    const view = viewWith(snapshot({ slots: { head: bestSet(56, MNK).pieces[1]! } }), lookUp, NOTHING);
    expect(lookUp).toHaveBeenCalledTimes(view.pieces.filter((row) => !row.worn).length);
  });

  it('mentions sync', () => {
    expect(gearView(snapshot({ synced: true, slots: { weapon: jamadhars } })).note).toBe('synced: showing your level 56 gear');
  });

  it('puts your stats next to the best set', () => {
    const { stats } = gearView(snapshot());
    const best = bestSet(56, MNK).stats;
    expect(stats.map((row) => row.name)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed']);
    expect(stats[0]).toEqual({ name: 'Strength', yours: 616, best: best.main });
    expect(stats[4]).toEqual({ name: 'Skill speed', yours: 534, best: best.speed });
  });

  const rowFor = (slot: string, over: Partial<GearSnapshot> = {}) => gearView(snapshot(over)).pieces.find((row) => row.slot === slot)!;

  it('keeps the pieces it cannot judge, with where to get them', () => {
    const { pieces } = gearView(snapshot({ level: 50 }));
    expect(pieces.reduce((count, row) => count + row.count, 0)).toBe(11);
    expect(pieces.every((row) => row.worn === null && row.source !== '')).toBe(true);
    expect(rowFor('body')).toMatchObject({ name: 'Orthodox Tunic of Striking', source: 'The Aery (55)', gain: '' });
  });

  it('shows two of the same ring as one row', () => {
    expect(rowFor('ring', { level: 50, slots: {} }).count).toBeGreaterThan(0);
    const best = bestSet(56, MNK).pieces;
    expect(rowFor('ring', { slots: { ring1: best[9]! } }).count).toBe(2);
  });

  it('lists every upgrade, however small', () => {
    const { pieces, ignored } = gearView(snapshot({ slots: { weapon: jamadhars } }));
    expect(pieces.reduce((count, row) => count + row.count, 0)).toBe(11);
    expect(pieces.some((row) => row.gain !== '' && Math.abs(parseFloat(row.gain.replace('~', ''))) < 1)).toBe(true);
    expect(ignored).toBe('');
  });

  it('hides ignored upgrades and says what they add together', () => {
    const { pieces, ignored } = ignoring(snapshot(), false, 'legs', 'feet');
    expect(pieces.some((row) => row.slot === 'legs' || row.slot === 'feet')).toBe(false);
    expect(ignored).toMatch(/^Show 2 ignored \(~\+\d\.\d%\)$/);
  });

  it('gives no total for ignored pieces it cannot judge', () => {
    expect(ignoring(snapshot({ level: 50 }), false, 'legs').ignored).toBe('Show 1 ignored');
  });

  it('can show ignored upgrades last', () => {
    const { pieces, ignored } = ignoring(snapshot({ slots: { head: bestSet(56, MNK).pieces[1]! } }), true, 'weapon');
    expect(pieces.at(-1)).toMatchObject({ slot: 'weapon', ignored: true });
    expect(pieces.filter((row) => row.ignored)).toHaveLength(1);
    expect(ignored).toBe('Hide ignored');
  });

  it('keeps the score the same when pieces are ignored', () => {
    expect(ignoring(snapshot(), false, 'legs', 'feet').value).toBe(gearView(snapshot()).value);
  });

  it('ticks an ignored piece once you wear it', () => {
    const head = bestSet(56, MNK).pieces[1]!;
    const view = viewWith(snapshot({ slots: { head } }), sourceOf, { ids: new Set([head.item.id]), show: false });
    expect(view.pieces.find((row) => row.slot === 'head')).toMatchObject({ worn: true, ignored: false });
    expect(view.ignored).toBe('');
  });

  it('puts the biggest upgrade first and pieces you wear last', () => {
    const { pieces } = gearView(snapshot({ level: 57, slots: { head: bestSet(57, MNK).pieces[1]! } }));
    const gains = pieces.map((row) => parseFloat(row.gain.replace('~', ''))).filter((gain) => !Number.isNaN(gain));
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(pieces.at(-1)).toMatchObject({ slot: 'head', worn: true });
  });

  it('compares nothing with the level before a job starts', () => {
    const { pieces } = gearView(snapshot({ jobId: RPR, level: 70 }));
    expect(pieces.every((row) => row.gain === '')).toBe(true);
  });

  it('has no level before the lowest one covered', () => {
    expect(gearView(snapshot({ level: 50 })).pieces.every((row) => row.gain === '')).toBe(true);
  });

  it('ticks a best piece you are known to wear', () => {
    const best = bestSet(56, MNK).pieces;
    const slots = { head: best[1]!, ring2: best[9]! };
    expect(rowFor('head', { slots })).toMatchObject({ worn: true, gain: '' });
    expect(rowFor('ring', { slots }).worn).toBe(true);
    expect(rowFor('body', { slots }).worn).toBeNull();
  });

  it('shows what the best piece adds over the one you are known to wear', () => {
    expect(rowFor('weapon', { slots: { weapon: jamadhars } })).toMatchObject({ worn: false, gain: expect.stringMatching(/^\+\d+\.\d%$/) });
  });
});

describe('loadingView', () => {
  const detail = (status: Parameters<typeof loadingView>[1]) => loadingView(MNK, status, 100_000).detail;

  it('says what it is loading, and when that is slow', () => {
    expect(detail({ state: 'loading', since: 99_000 })).toBe('loading MNK gear…');
    expect(detail({ state: 'loading', since: 94_000 })).toBe('still loading MNK gear: xivapi is slow');
  });

  it('counts down to the next try when the site is down', () => {
    expect(detail({ state: 'failed', retryAt: 119_500 })).toBe("can't reach xivapi for MNK gear: retrying in 20s");
    expect(detail({ state: 'failed', retryAt: 99_000 })).toBe("can't reach xivapi for MNK gear: retrying in 0s");
  });
});
