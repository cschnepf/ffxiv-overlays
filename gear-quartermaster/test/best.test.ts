import { describe, expect, it } from 'vitest';
import { bestSet, meldBonus } from '../src/best';
import { baseStats, damageMultiplier } from '../src/formulas';
import { itemsFor, statsOf } from '../src/items';
import { addStats } from '../src/stats';
import { jamadhars, piece } from './gear';

describe('bestSet', () => {
  const best = bestSet(56);

  it('fills all eleven pieces', () => {
    expect(best.pieces).toHaveLength(11);
    expect(best.pieces.filter((p) => p.item.slot === 'ring')).toHaveLength(2);
  });

  it('cannot be improved by changing any one piece', () => {
    const score = damageMultiplier(best.stats, 56);
    for (const current of best.pieces.filter((p) => p.item.slot !== 'ring')) {
      for (const item of itemsFor(current.item.slot, 56)) {
        const swapped = addStats(best.stats, statsOf({ item, hq: true }), statsOf(current));
        expect(damageMultiplier(swapped, 56)).toBeLessThanOrEqual(score);
      }
    }
  });

  it('never wears the same unique ring twice', () => {
    for (const level of [50, 55, 60, 100]) {
      const [a, b] = bestSet(level).pieces.filter((p) => p.item.slot === 'ring');
      expect(a!.item.unique && a!.item === b!.item).toBeFalsy();
    }
  });

  it('is stronger with melds than without', () => {
    expect(damageMultiplier(best.meldedStats, 56)).toBeGreaterThan(damageMultiplier(best.stats, 56));
  });
});

describe('meldBonus', () => {
  const context = { ...baseStats(56), weaponDamage: 65 };

  it('adds the best materia the item level allows to each slot', () => {
    const added = meldBonus(jamadhars, context, 56);
    expect(added.directHit + added.criticalHit + added.determination + added.skillSpeed).toBe(8);
  });

  it('never raises a stat past the highest substat on the item', () => {
    expect(meldBonus(jamadhars, context, 56).skillSpeed).toBe(0);
  });

  it('adds nothing to gear without slots', () => {
    const added = meldBonus(piece('pair of dreadwyrm claws'), context, 56);
    expect(Object.values(added).every((v) => v === 0)).toBe(true);
  });
});
