export interface GearStats {
  main: number;
  directHit: number;
  criticalHit: number;
  determination: number;
  speed: number;
  tenacity: number;
  piety: number;
  weaponDamage: number;
}

export const SUBSTATS = ['directHit', 'criticalHit', 'determination', 'speed', 'tenacity', 'piety'] as const;
export type Substat = (typeof SUBSTATS)[number];

export const NO_STATS: GearStats = {
  main: 0, directHit: 0, criticalHit: 0, determination: 0, speed: 0, tenacity: 0, piety: 0, weaponDamage: 0,
};
const KEYS = Object.keys(NO_STATS) as (keyof GearStats)[];

export function addStats(base: GearStats, added: GearStats, removed: GearStats = NO_STATS): GearStats {
  const sum = { ...base };
  for (const key of KEYS) sum[key] += added[key] - removed[key];
  return sum;
}
