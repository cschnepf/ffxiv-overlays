import { describe, expect, it } from 'vitest';
import { bestSet } from '../src/best';
import type { GearSnapshot } from '../src/tracker';
import { gearView } from '../src/view-model';
import { claws, jamadhars, piece } from './gear';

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
    expect(view.gaps).toEqual([]);
  });

  it('scores lower against melded gear', () => {
    const view = gearView(snapshot({ slots: { weapon: jamadhars } }));
    const melded = Number(/(\d+)% with melds/.exec(view.detail)![1]);
    expect(melded).toBeLessThan(parseInt(view.value));
  });

  it('says the weapon is assumed until it has been seen', () => {
    expect(gearView(snapshot()).note).toBe('weapon not seen yet, assuming the best: re-equip it by hand');
    expect(gearView(snapshot({ slots: { weapon: jamadhars } })).note).toBe('1 of 11 pieces seen: re-equip others by hand to compare them');
  });

  it('mentions sync', () => {
    expect(gearView(snapshot({ synced: true, slots: { weapon: jamadhars } })).note).toBe('synced: showing your level 56 gear');
  });

  it('warns when a swap is a downgrade', () => {
    const { swap } = gearView(snapshot({ slots: { weapon: jamadhars }, lastSwap: { from: claws, to: jamadhars, inferred: false } }));
    expect(swap).toMatchObject({ worse: true });
    expect(swap!.text).toMatch(/^Titanium Jamadhars HQ: \d\.\d% worse than Dreadwyrm Claws$/);
  });

  it('confirms an upgrade', () => {
    const { swap } = gearView(snapshot({ slots: { weapon: claws }, lastSwap: { from: jamadhars, to: claws, inferred: false } }));
    expect(swap).toMatchObject({ worse: false });
    expect(swap!.text).toMatch(/better than Titanium Jamadhars HQ$/);
  });

  it('calls an even swap even', () => {
    const { swap } = gearView(snapshot({ slots: { weapon: claws }, lastSwap: { from: claws, to: claws, inferred: false } }));
    expect(swap!.text).toBe('Dreadwyrm Claws: same as Dreadwyrm Claws');
  });

  it('says when a swap was worked out from stats', () => {
    const { swap } = gearView(snapshot({ slots: { weapon: claws }, lastSwap: { from: jamadhars, to: claws, inferred: true } }));
    expect(swap!.text).toMatch(/Titanium Jamadhars HQ \(worked out from stats\)$/);
  });

  it('lists the biggest known gaps first, at most three', () => {
    const { gaps } = gearView(snapshot({
      slots: {
        weapon: jamadhars, head: piece("the guardian's helm of striking"), body: piece("Ishgardian monastic's cyclas"),
        ears: piece("pair of Ishgardian monastic's earrings"), ring1: piece("Woad skywarrior's ring"),
      },
    }));
    expect(gaps).toHaveLength(3);
    const gains = gaps.map((g) => Number(/\+(\d+\.\d)%/.exec(g)![1]));
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(gaps[0]).toMatch(/^\w+: .+ \+\d\.\d%$/);
  });
});
