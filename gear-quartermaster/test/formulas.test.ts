import { describe, expect, it } from 'vitest';
import { baseStats, damageMultiplier, MAX_LEVEL, MIN_LEVEL, supportsLevel } from '../src/formulas';
import { JOBS } from './gear';

const { MNK, WAR, WHM } = JOBS;

const naked = { ...baseStats(56, MNK), weaponDamage: 65 };

describe('baseStats', () => {
  it('gives a level 56 monk its gearless stats', () => {
    expect(baseStats(56, MNK)).toMatchObject({
      main: 233, directHit: 349, criticalHit: 349, determination: 212, speed: 349, tenacity: 349, piety: 212, weaponDamage: 0,
    });
  });
});

describe('supportsLevel', () => {
  it('covers level 50 up to the last level there is data for', () => {
    expect([MIN_LEVEL - 1, MIN_LEVEL, MAX_LEVEL, MAX_LEVEL + 1].map(supportsLevel)).toEqual([false, true, true, false]);
  });
});

describe('unsupported levels', () => {
  it('are refused', () => {
    expect(() => baseStats(49, MNK)).toThrow('level 49 is not supported');
  });
});

describe('damageMultiplier', () => {
  it.each(['main', 'directHit', 'criticalHit', 'determination', 'speed', 'weaponDamage'] as const)('rises with %s', (stat) => {
    expect(damageMultiplier({ ...naked, [stat]: naked[stat] + 60 }, 56, MNK)).toBeGreaterThan(damageMultiplier(naked, 56, MNK));
  });

  it('scales with attack power as published for level 80', () => {
    const at = (main: number) => damageMultiplier({ ...baseStats(80, MNK), weaponDamage: 100, main }, 80, MNK);
    expect(at(680) / at(340)).toBeCloseTo(2.65, 5);
  });

  it.each([
    [50, MNK, 75], [60, MNK, 100], [70, MNK, 125], [80, MNK, 165], [90, MNK, 195], [100, MNK, 237], [100, WHM, 237],
    [50, WAR, 56], [70, WAR, 105], [80, WAR, 115], [90, WAR, 156], [93, WAR, 166.2], [100, WAR, 190],
  ])('at level %i job %i uses attack coefficient %d', (level, jobId, coefficient) => {
    const base = baseStats(level, jobId);
    const levelMain = base.determination;
    const at = (main: number) => damageMultiplier({ ...base, weaponDamage: 100, main }, level, jobId);
    expect(at(levelMain * 2) / at(levelMain)).toBeCloseTo(1 + coefficient / 100, 5);
  });

  it('counts tenacity for tanks only', () => {
    const gain = (jobId: number) => {
      const base = { ...baseStats(100, jobId), weaponDamage: 100 };
      return damageMultiplier({ ...base, tenacity: base.tenacity + 2780 }, 100, jobId) / damageMultiplier(base, 100, jobId);
    };
    expect(gain(WAR)).toBeCloseTo(1.112, 5);
    expect(gain(MNK)).toBe(1);
  });

  it('does not count piety', () => {
    const base = { ...baseStats(100, WHM), weaponDamage: 100 };
    expect(damageMultiplier({ ...base, piety: 3000 }, 100, WHM)).toBe(damageMultiplier(base, 100, WHM));
  });
});
