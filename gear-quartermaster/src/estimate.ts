import { bestSet, firstLevel } from './best';
import { baseStats } from './formulas';
import { type Piece, statsOf } from './items';
import { addStats, type GearStats } from './stats';
import type { GearSnapshot } from './tracker';

const between = (low: GearStats, high: GearStats, share: number): GearStats => {
  const mixed = { ...low };
  for (const key of Object.keys(low) as (keyof GearStats)[]) mixed[key] += (high[key] - low[key]) * share;
  return mixed;
};

// The log rarely names what you wear, but your totals show how far behind it is:
// find the level whose best set adds up to the same main stat across the unseen slots.
export function estimateWorn({ jobId, level, stats }: GearSnapshot, seen: (Piece | undefined)[]): GearStats[] | null {
  const first = firstLevel(jobId);
  if (level <= first) return null;

  const seenStats = seen.reduce((sum, piece) => (piece ? addStats(sum, statsOf(piece)) : sum), baseStats(level, jobId));
  const unseenMain = stats.main - seenStats.main;
  const mainAt = (at: number) => bestSet(at, jobId).pieces.reduce((sum, piece, i) => (seen[i] ? sum : sum + statsOf(piece).main), 0);

  let low = level;
  while (low > first && mainAt(low) > unseenMain) low--;
  const high = Math.min(low + 1, level);
  const gap = mainAt(high) - mainAt(low);
  const share = gap > 0 ? Math.max(0, (unseenMain - mainAt(low)) / gap) : 0;
  return bestSet(low, jobId).pieces.map((piece, i) => between(statsOf(piece), statsOf(bestSet(high, jobId).pieces[i]!), share));
}
