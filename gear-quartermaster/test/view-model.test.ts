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

  it('says how much melds can add', () => {
    expect(gearView(snapshot()).detail).toBe('of level 56 BiS · melds add up to 1.1%');
  });

  it('says when melds are not worth it', () => {
    expect(gearView(snapshot({ level: 57 })).detail).toBe('of level 57 BiS · skip melds (+0.5%)');
  });

  it('leaves melds out when the best set has no slots for them', () => {
    expect(gearView(snapshot({ level: 50 })).detail).toBe('of level 50 BiS');
  });

  it('says the weapon is assumed until it has been seen', () => {
    expect(gearView(snapshot()).note).toBe('assumes the best weapon: its damage is not in your stats');
    expect(gearView(snapshot({ slots: { weapon: jamadhars } })).note).toBe('');
  });

  it('mentions sync', () => {
    expect(gearView(snapshot({ synced: true, slots: { weapon: jamadhars } })).note).toBe('synced: showing your level 56 gear');
  });

  it('puts your stats next to the best set', () => {
    const { stats } = gearView(snapshot());
    const best = bestSet(56).stats;
    expect(stats.map((row) => row.name)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed']);
    expect(stats[0]).toEqual({ name: 'Strength', yours: 616, best: best.main });
    expect(stats[4]).toEqual({ name: 'Skill speed', yours: 534, best: best.skillSpeed });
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
    const best = bestSet(56).pieces;
    expect(rowFor('ring', { slots: { ring1: best[9]! } }).count).toBe(2);
  });

  it('hides upgrades under 1% and says what they add together', () => {
    const { pieces, hidden } = gearView(snapshot({ slots: { weapon: jamadhars } }));
    expect(pieces.map((row) => row.slot)).toEqual(['weapon', 'head', 'body', 'hands', 'wrists']);
    expect(hidden).toMatch(/^6 upgrades under 1% hidden \(~\+\d\.\d% together\)$/);
  });

  it('never hides a weapon upgrade before seeing your weapon', () => {
    const { pieces, hidden } = gearView(snapshot());
    expect(pieces[0]!.slot).toBe('weapon');
    expect(hidden).toMatch(/^6 upgrades under 1% hidden \(~\+\d\.\d% together\)$/);
  });

  it('says nothing is hidden when nothing is', () => {
    expect(gearView(snapshot({ level: 50 })).hidden).toBe('');
  });

  it('puts the biggest upgrade first and pieces you wear last', () => {
    const { pieces } = gearView(snapshot({ level: 57, slots: { head: bestSet(57).pieces[1]! } }));
    const gains = pieces.map((row) => parseFloat(row.gain.replace('~', ''))).filter((gain) => !Number.isNaN(gain));
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(gains.every((gain) => gain >= 1)).toBe(true);
    expect(pieces.at(-1)).toMatchObject({ slot: 'head', worn: true });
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
