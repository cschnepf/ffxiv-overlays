import { describe, expect, it } from 'vitest';
import { findItem, itemsFor, statsOf } from '../src/items';
import { claws, JOBS, jamadhars } from './gear';

const { MNK, PLD, WHM, BLM } = JOBS;

describe('findItem', () => {
  it('finds an item by the name the log uses', () => {
    expect(findItem('Pair of titanium jamadhars', MNK)?.name).toBe('Titanium Jamadhars');
  });

  it('does not offer gear the job cannot wear', () => {
    expect(findItem('Pair of titanium jamadhars', PLD)).toBeUndefined();
  });

  it('returns nothing for gear it does not know', () => {
    expect(findItem("Halone's earring", MNK)).toBeUndefined();
  });
});

describe('statsOf', () => {
  it('explains the stat change seen in game when swapping claws for high quality jamadhars', () => {
    const [before, after] = [statsOf(claws), statsOf(jamadhars)];
    expect({
      crit: after.criticalHit - before.criticalHit,
      det: after.determination - before.determination,
      speed: after.speed - before.speed,
      weapon: after.weaponDamage - before.weaponDamage,
    }).toEqual({ crit: -2, det: -54, speed: 52, weapon: -1 });
  });

  it('uses the lower stats for normal quality', () => {
    expect(statsOf({ ...jamadhars, hq: false }).weaponDamage).toBe(58);
  });
});

describe('itemsFor', () => {
  it.each([[BLM, 'weapon'], [WHM, 'weapon'], [PLD, 'shield']] as const)('reads the right stats for job %i %s', (jobId, slot) => {
    const items = itemsFor(slot, 100, jobId);
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => statsOf({ item, hq: false }).main && (slot === 'shield' || statsOf({ item, hq: false }).weaponDamage))).toBe(true);
    expect(items.some((item) => item.stats.speed)).toBe(true);
  });

  it('leaves out gear above the level', () => {
    const names = itemsFor('weapon', 55, MNK).map((i) => i.name);
    expect(names).toContain('Wargfangs');
    expect(names).not.toContain('Titanium Knuckles');
  });
});
