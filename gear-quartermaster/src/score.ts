import { baseStats, damageMultiplier } from './formulas';
import { bestQuality, itemsFor, SLOTS, statsOf } from './items';
import { tradeOf } from './jobs';
import { type GearStats, NO_STATS, TRADE_STATS } from './stats';

type Most = Record<(typeof TRADE_STATS)[number], number>;
const cache = new Map<string, Most>();

function mostOfEach(level: number, jobId: number): Most {
  const key = `${jobId}/${level}`;
  const known = cache.get(key);
  if (known) return known;
  const most: Most = { output: 0, finesse: 0, points: 0 };
  for (const slot of SLOTS) {
    const options = itemsFor(slot, level, jobId).map((item) => statsOf(bestQuality(item)));
    for (const stat of TRADE_STATS) most[stat] += Math.max(0, ...options.map((stats) => stats[stat]));
  }
  cache.set(key, most);
  return most;
}

// What a crafter needs depends on the recipe, so each stat counts the same: by how much of it the level has to offer.
function tradeScore(stats: GearStats, level: number, jobId: number): number {
  const most = mostOfEach(level, jobId);
  return TRADE_STATS.reduce((sum, stat) => sum + (most[stat] > 0 ? stats[stat] / most[stat] : 0), 0);
}

export const scoreOf = (stats: GearStats, level: number, jobId: number) =>
  (tradeOf(jobId) ? tradeScore : damageMultiplier)(stats, level, jobId);

// Crafters and gatherers get the same naked stats whatever they wear, so only their gear is compared.
export const nakedStats = (level: number, jobId: number) => (tradeOf(jobId) ? NO_STATS : baseStats(level, jobId));
