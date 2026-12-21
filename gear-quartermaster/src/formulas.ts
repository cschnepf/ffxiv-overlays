import levels from '../data/levels.json';
import type { GearStats } from './stats';

// Formulas: Allagan Studies (akhmorning.com). The determination and level 80+ attack coefficients are the values in use since patch 6.0.
const MONK_STRENGTH_MODIFIER = 110;
const MIN_LEVEL = 50;
const LEVEL_MAIN = [
  202, 204, 205, 207, 209, 210, 212, 214, 215, 217,
  218, 224, 228, 236, 244, 252, 260, 268, 276, 284,
  292, 296, 300, 305, 310, 315, 320, 325, 330, 335,
  340, 345, 350, 355, 360, 365, 370, 375, 380, 385,
  390, 395, 400, 405, 410, 415, 420, 425, 430, 435,
  440,
];

export const supportsLevel = (level: number) => LEVEL_MAIN[level - MIN_LEVEL] !== undefined;

function levelMod(level: number) {
  const main = LEVEL_MAIN[level - MIN_LEVEL];
  if (main === undefined) throw new RangeError(`level ${level} is not supported`);
  return { main, ...(levels as Record<string, { sub: number; div: number }>)[level]! };
}

function attackCoefficient(level: number): number {
  if (level <= 70) return (level - 50) * 2.5 + 75;
  if (level <= 80) return (level - 70) * 4 + 125;
  if (level <= 90) return (level - 80) * 3 + 165;
  return (level - 90) * 4.2 + 195;
}

export function baseStats(level: number): GearStats {
  const { main, sub } = levelMod(level);
  return {
    main: Math.floor((main * MONK_STRENGTH_MODIFIER) / 100),
    directHit: sub, criticalHit: sub, determination: main, skillSpeed: sub, weaponDamage: 0,
  };
}

// Unrounded on purpose: the game floors each term, which would make small upgrades look like nothing.
export function damageMultiplier(stats: GearStats, level: number): number {
  const { main, sub, div } = levelMod(level);
  const weapon = (main * MONK_STRENGTH_MODIFIER) / 1000 + stats.weaponDamage;
  const attack = 1 + (attackCoefficient(level) / 100) * ((stats.main - main) / main);
  const critTier = (200 * (stats.criticalHit - sub)) / div;
  const crit = 1 + ((critTier + 50) / 1000) * ((critTier + 400) / 1000);
  const directHit = 1 + 0.25 * ((0.55 * (stats.directHit - sub)) / div);
  const determination = 1 + (0.14 * (stats.determination - main)) / div;
  const speed = 1 + (0.13 * (stats.skillSpeed - sub)) / div;
  return weapon * attack * crit * directHit * determination * speed;
}
