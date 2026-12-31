import { describe, expect, it } from 'vitest';
import { bestSet, firstLevel, meldsFor } from '../src/best';
import { baseStats, damageMultiplier } from '../src/formulas';
import { itemsFor, statsOf } from '../src/items';
import { addStats, SUBSTATS } from '../src/stats';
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

  it('says which materia make up the difference', () => {
    expect(best.melds).toHaveLength(best.pieces.length);
    for (const stat of SUBSTATS) {
      const added = best.melds.flat().filter((meld) => meld.stat === stat).reduce((sum, meld) => sum + meld.gain, 0);
      expect(added).toBe(best.meldedStats[stat] - best.stats[stat]);
    }
  });
});

describe('meldsFor', () => {
  const context = { ...baseStats(56, MNK), weaponDamage: 65 };

  it('puts the best materia the item level allows in each slot', () => {
    expect(meldsFor(jamadhars, context, 56, MNK).map(({ grade, gain }) => ({ grade, gain }))).toEqual([{ grade: 4, gain: 4 }, { grade: 4, gain: 4 }]);
  });

  it('never raises a stat past the highest substat on the item', () => {
    expect(meldsFor(jamadhars, context, 56, MNK).some(({ stat }) => stat === 'speed')).toBe(false);
  });

  it('asks for no higher a grade than the item has room for', () => {
    const { item } = jamadhars;
    const nearlyFull = { hq: false, item: { ...item, itemLevel: 700, melds: 1, stats: { main: 100, criticalHit: 100, determination: 90, directHit: 90, speed: 100, tenacity: 100, piety: 100 } } };
    expect(meldsFor(nearlyFull, context, 56, MNK)).toEqual([{ stat: expect.stringMatching(/^(determination|directHit)$/), grade: 9, gain: 10 }]);
  });

  it('leaves slots empty when nothing fits', () => {
    const full = { hq: false, item: { ...jamadhars.item, stats: { criticalHit: 10, determination: 10, directHit: 10, speed: 10, tenacity: 10, piety: 10 } } };
    expect(meldsFor(full, context, 56, MNK)).toEqual([]);
  });

  it('adds nothing to gear without slots', () => {
    expect(meldsFor(piece('pair of dreadwyrm claws'), context, 56, MNK)).toEqual([]);
  });
});
