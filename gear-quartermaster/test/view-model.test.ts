import { describe, expect, it } from 'vitest';
import { bestSet } from '../src/best';
import type { GearSnapshot } from '../src/tracker';
import { gearView } from '../src/view-model';
import { jamadhars } from './gear';

const snapshot = (over: Partial<GearSnapshot> = {}): GearSnapshot => ({
  jobId: 20, level: 56, synced: false, slots: {}, lastSwap: null,
  stats: { main: 616, directHit: 587, criticalHit: 500, determination: 303, skillSpeed: 534 }, ...over,
});

describe('gearView', () => {
  it('waits for stats', () => {
    expect(gearView(null)).toMatchObject({ value: '—', detail: 'swap a piece of gear or your job to start' });
  });

  it('says when a job or level is not covered', () => {
    expect(gearView(snapshot({ jobId: 32 })).detail).toBe('only MNK so far');
    expect(gearView(snapshot({ level: 40 })).detail).toBe('level 50 and up only');
  });

  it('scores the best set at 100%', () => {
    const { stats, pieces } = bestSet(56);
    const weapon = pieces.find((p) => p.item.slot === 'weapon')!;
    const view = gearView(snapshot({ stats, slots: { weapon } }));
    expect(view.value).toBe('100%');
  });

  it('scores lower against melded gear', () => {
    const view = gearView(snapshot({ slots: { weapon: jamadhars } }));
    const melded = Number(/(\d+)% of melded BiS/.exec(view.detail)![1]);
    expect(melded).toBeLessThan(parseInt(view.value));
  });

  it('says the weapon is assumed until it has been seen', () => {
    expect(gearView(snapshot()).note).toBe('assumes the best weapon: its damage is not in your stats');
    expect(gearView(snapshot({ slots: { weapon: jamadhars } })).note).toBe('');
  });

  it('mentions sync', () => {
    expect(gearView(snapshot({ synced: true, slots: { weapon: jamadhars } })).note).toBe('synced: showing your level 56 gear');
  });

  it('names the level it compares with', () => {
    expect(gearView(snapshot()).detail).toMatch(/^of level 56 BiS · \d+% of melded BiS$/);
  });

  it('puts your stats next to the best set', () => {
    const { stats } = gearView(snapshot());
    const best = bestSet(56).stats;
    expect(stats.map((row) => row.name)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed']);
    expect(stats[0]).toEqual({ name: 'Strength', yours: 616, best: best.main });
    expect(stats[4]).toEqual({ name: 'Skill speed', yours: 534, best: best.skillSpeed });
  });

  const rowFor = (slot: string, over: Partial<GearSnapshot> = {}) => gearView(snapshot(over)).pieces.find((row) => row.slot === slot)!;

  it('lists the whole best set without any piece having been seen', () => {
    const { pieces } = gearView(snapshot());
    expect(pieces.reduce((count, row) => count + row.count, 0)).toBe(11);
    expect(pieces.every((row) => row.worn === null && row.source !== '')).toBe(true);
  });

  it('puts what just unlocked at your level first, with where to get it', () => {
    const { pieces } = gearView(snapshot());
    expect(pieces.map((row) => row.slot)).toEqual(['weapon', 'legs', 'feet', 'ears', 'neck', 'ring', 'head', 'body', 'hands', 'wrists']);
    expect(pieces.map((row) => row.isNew)).toEqual([...Array(6).fill(true), ...Array(4).fill(false)]);
    expect(rowFor('legs')).toMatchObject({ name: 'Dragonskin Breeches of Striking HQ', source: 'craft LTW / market' });
    expect(rowFor('body')).toMatchObject({ name: 'Orthodox Tunic of Striking', source: 'The Aery (55)', gain: '' });
  });

  it('shows two of the same ring as one row', () => {
    expect(rowFor('ring').count).toBe(2);
    expect(rowFor('legs').count).toBe(1);
  });

  it('estimates what a new piece adds over the best of the level before', () => {
    expect(rowFor('legs').gain).toMatch(/^~\+\d+\.\d%$/);
  });

  it('has no level before the lowest one covered', () => {
    expect(gearView(snapshot({ level: 50 })).pieces.every((row) => row.gain === '')).toBe(true);
  });

  it('ticks a best piece you are known to wear', () => {
    const best = bestSet(56).pieces;
    const slots = { head: best[1]!, ring2: best[9]! };
    expect(rowFor('head', { slots })).toMatchObject({ worn: true, gain: '' });
    expect(rowFor('ring', { slots }).worn).toBe(true);
    expect(rowFor('body', { slots }).worn).toBeNull();
  });

  it('shows what the best piece adds over the one you are known to wear', () => {
    expect(rowFor('weapon', { slots: { weapon: jamadhars } })).toMatchObject({ worn: false, gain: expect.stringMatching(/^\+\d+\.\d%$/) });
  });
});
