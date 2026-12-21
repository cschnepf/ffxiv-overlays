import { describe, expect, it } from 'vitest';
import { baseStats, damageMultiplier, supportsLevel } from '../src/formulas';

const naked = { ...baseStats(56), weaponDamage: 65 };

describe('baseStats', () => {
  it('gives a level 56 monk its gearless stats', () => {
    expect(baseStats(56)).toEqual({ main: 233, directHit: 349, criticalHit: 349, determination: 212, skillSpeed: 349, weaponDamage: 0 });
  });
});

describe('supportsLevel', () => {
  it('covers 50 to 100', () => {
    expect([49, 50, 100, 101].map(supportsLevel)).toEqual([false, true, true, false]);
  });
});

describe('unsupported levels', () => {
  it('are refused', () => {
    expect(() => baseStats(49)).toThrow('level 49 is not supported');
  });
});

describe('damageMultiplier', () => {
  it.each(['main', 'directHit', 'criticalHit', 'determination', 'skillSpeed', 'weaponDamage'] as const)('rises with %s', (stat) => {
    expect(damageMultiplier({ ...naked, [stat]: naked[stat] + 60 }, 56)).toBeGreaterThan(damageMultiplier(naked, 56));
  });

  it('scales with attack power as published for level 80', () => {
    const at = (main: number) => damageMultiplier({ ...baseStats(80), weaponDamage: 100, main }, 80);
    expect(at(680) / at(340)).toBeCloseTo(2.65, 5);
  });

  it.each([[50, 75], [60, 100], [70, 125], [80, 165], [90, 195], [100, 237]])('uses the level %i attack coefficient', (level, coefficient) => {
    const base = baseStats(level);
    const levelMain = base.determination;
    const at = (main: number) => damageMultiplier({ ...base, weaponDamage: 100, main }, level);
    expect(at(levelMain * 2) / at(levelMain)).toBeCloseTo(1 + coefficient / 100, 5);
  });
});
