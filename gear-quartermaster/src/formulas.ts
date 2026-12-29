import levels from '../data/levels.json';
import { type Job, jobOf } from './jobs';
import { type GearStats, NO_STATS } from './stats';

// Formulas: Allagan Studies (akhmorning.com). The determination and level 80+ attack coefficients are the values in use since patch 6.0,
// tenacity since 7.0. A level cap increase needs new entries in LEVEL_MAIN and both coefficient tables.
export const MIN_LEVEL = 50;
const LEVEL_MAIN = [
  202, 204, 205, 207, 209, 210, 212, 214, 215, 217,
  218, 224, 228, 236, 244, 252, 260, 268, 276, 284,
  292, 296, 300, 305, 310, 315, 320, 325, 330, 335,
  340, 345, 350, 355, 360, 365, 370, 375, 380, 385,
  390, 395, 400, 405, 410, 415, 420, 425, 430, 435,
  440,
];

const COEFFICIENT_STEP = 10;
const ATTACK_COEFFICIENTS = [75, 100, 125, 165, 195, 237];
const TANK_ATTACK_COEFFICIENTS = [56, 91, 105, 115, 156, 190];

export const MAX_LEVEL = Math.min(MIN_LEVEL + LEVEL_MAIN.length - 1, Math.max(...Object.keys(levels).map(Number)));
export const supportsLevel = (level: number) => level >= MIN_LEVEL && level <= MAX_LEVEL;

function levelMod(level: number) {
  if (!supportsLevel(level)) throw new RangeError(`level ${level} is not supported`);
  return { main: LEVEL_MAIN[level - MIN_LEVEL]!, ...(levels as Record<string, { sub: number; div: number }>)[level]! };
}

function attackCoefficient(level: number, { tank }: Job): number {
  const table = tank ? TANK_ATTACK_COEFFICIENTS : ATTACK_COEFFICIENTS;
  const step = Math.floor((level - MIN_LEVEL) / COEFFICIENT_STEP);
  const from = table[step]!;
  const to = table[step + 1] ?? from;
  return from + ((to - from) * ((level - MIN_LEVEL) % COEFFICIENT_STEP)) / COEFFICIENT_STEP;
}

export function baseStats(level: number, jobId: number): GearStats {
  const { main, sub } = levelMod(level);
  return {
    ...NO_STATS,
    main: Math.floor((main * jobOf(jobId)!.modifier) / 100),
    directHit: sub, criticalHit: sub, determination: main, speed: sub, tenacity: sub, piety: main,
  };
}

// Unrounded on purpose: the game floors each term, which would make small upgrades look like nothing.
export function damageMultiplier(stats: GearStats, level: number, jobId: number): number {
  const job = jobOf(jobId)!;
  const { main, sub, div } = levelMod(level);
  const weapon = (main * job.modifier) / 1000 + stats.weaponDamage;
  const attack = 1 + (attackCoefficient(level, job) / 100) * ((stats.main - main) / main);
  const critTier = (200 * (stats.criticalHit - sub)) / div;
  const crit = 1 + ((critTier + 50) / 1000) * ((critTier + 400) / 1000);
  const directHit = 1 + 0.25 * ((0.55 * (stats.directHit - sub)) / div);
  const determination = 1 + (0.14 * (stats.determination - main)) / div;
  const speed = 1 + (0.13 * (stats.speed - sub)) / div;
  const tenacity = job.tank ? 1 + (0.112 * (stats.tenacity - sub)) / div : 1;
  return weapon * attack * crit * directHit * determination * speed * tenacity;
}
