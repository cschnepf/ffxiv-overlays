import { describe, expect, it } from 'vitest';
import { bestSet, firstLevel, meldBonus } from '../src/best';
import { baseStats, damageMultiplier } from '../src/formulas';
import { itemsFor, statsOf } from '../src/items';
import { addStats } from '../src/stats';
import { JOBS, jamadhars, piece } from './gear';

const { MNK, PLD, WAR, BLM, RPR } = JOBS;

describe('firstLevel', () => {
  it('is where the job starts, or the lowest level covered', () => {
    expect([MNK, RPR].map(firstLevel)).toEqual([50, 70]);
  });
});

describe('bestSet', () => {
  const best = bestSet(56, MNK);

  it('fills all eleven pieces', () => {
    expect(best.pieces).toHaveLength(11);
    expect(best.pieces.filter((p) => p.item.slot === 'ring')).toHaveLength(2);
  });

  it('cannot be improved by changing any one piece', () => {
    const score = damageMultiplier(best.stats, 56, MNK);
    for (const current of best.pieces.filter((p) => p.item.slot !== 'ring')) {
      for (const item of itemsFor(current.item.slot, 56, MNK)) {
        const swapped = addStats(best.stats, statsOf({ item, hq: true }), statsOf(current));
        expect(damageMultiplier(swapped, 56, MNK)).toBeLessThanOrEqual(score);
      }
    }
  });

  it('never wears the same unique ring twice', () => {
    for (const level of [50, 55, 60, 100]) {
      const [a, b] = bestSet(level, MNK).pieces.filter((p) => p.item.slot === 'ring');
      expect(a!.item.unique && a!.item === b!.item).toBeFalsy();
    }
  });

  it('gives a paladin a shield and nobody else', () => {
    const slotsOf = (jobId: number) => bestSet(100, jobId).pieces.map((p) => p.item.slot);
    expect(slotsOf(PLD).filter((slot) => slot === 'shield')).toHaveLength(1);
    expect(slotsOf(WAR)).not.toContain('shield');
  });

  it('picks gear by magic damage and intelligence for a caster', () => {
    const { stats } = bestSet(100, BLM);
    expect(stats.weaponDamage).toBeGreaterThan(100);
    expect(stats.main).toBeGreaterThan(baseStats(100, BLM).main * 5);
  });

  it('is stronger with melds than without', () => {
    expect(damageMultiplier(best.meldedStats, 56, MNK)).toBeGreaterThan(damageMultiplier(best.stats, 56, MNK));
  });
});

describe('meldBonus', () => {
  const context = { ...baseStats(56, MNK), weaponDamage: 65 };

  it('adds the best materia the item level allows to each slot', () => {
    const added = meldBonus(jamadhars, context, 56, MNK);
    expect(added.directHit + added.criticalHit + added.determination + added.speed).toBe(8);
  });

  it('never raises a stat past the highest substat on the item', () => {
    expect(meldBonus(jamadhars, context, 56, MNK).speed).toBe(0);
  });

  it('adds nothing to gear without slots', () => {
    const added = meldBonus(piece('pair of dreadwyrm claws'), context, 56, MNK);
    expect(Object.values(added).every((v) => v === 0)).toBe(true);
  });
});
