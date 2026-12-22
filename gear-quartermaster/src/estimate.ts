import { bestSet, firstLevel } from './best';
import { baseStats } from './formulas';
import { unexplained } from './gear-sets';
import { type Piece, statsOf } from './items';
import { addStats, type GearStats, NO_STATS } from './stats';
import { type GearSnapshot, slotOf } from './tracker';

const between = (low: GearStats, high: GearStats, share: number): GearStats => {
  const mixed = { ...low };
  for (const key of Object.keys(low) as (keyof GearStats)[]) mixed[key] += (high[key] - low[key]) * share;
  return mixed;
};

function shareLeftOver(snapshot: GearSnapshot): GearStats[] {
  const { jobId, level, slots, unlisted } = snapshot;
  const left = unexplained(snapshot, slots);
  const share = { ...NO_STATS };
  for (const key of Object.keys(share) as (keyof GearStats)[]) share[key] = Math.max(0, left[key]) / unlisted.length;
  const isUnlisted = ({ item }: Piece) => unlisted.some((worn) => slotOf(worn) === item.slot);
  return bestSet(level, jobId).pieces.map((piece) => (isUnlisted(piece) ? share : NO_STATS));
}

// The log rarely names what you wear, but your totals show how far behind it is:
// find the level whose best set adds up to the same main stat across the unseen slots.
export function estimateWorn(snapshot: GearSnapshot, seen: (Piece | undefined)[]): GearStats[] | null {
  if (snapshot.gearSet === 'matched') return shareLeftOver(snapshot);
  const { jobId, level, stats } = snapshot;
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
