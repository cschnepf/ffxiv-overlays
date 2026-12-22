import { bestSet, firstLevel } from './best';
import { baseStats } from './formulas';
import { unexplained } from './gear-sets';
import { type Piece, statsOf } from './items';
import { addStats, type GearStats, NO_STATS, SUBSTATS } from './stats';
import { type GearSnapshot, slotOf } from './tracker';

const between = (low: GearStats, high: GearStats, share: number): GearStats => {
  const mixed = { ...low };
  for (const key of Object.keys(low) as (keyof GearStats)[]) mixed[key] += (high[key] - low[key]) * share;
  return mixed;
};

function shareLeftOver(snapshot: GearSnapshot): GearStats[] {
  const { jobId, level, slots, unlisted } = snapshot;
  const { pieces } = bestSet(level, jobId);
  const most = unlisted.reduce((sum, worn) => addStats(sum, statsOf(pieces.find(({ item }) => item.slot === slotOf(worn))!)), NO_STATS);
  const left = unexplained(snapshot, slots);
  const substatsOf = (stats: GearStats) => SUBSTATS.reduce((sum, stat) => sum + Math.max(0, stats[stat]), 0);
  // Melds and food on the other pieces are left over too, so give these slots no more than the best pieces have.
  const kept = Math.min(1, substatsOf(most) / Math.max(1, substatsOf(left)));
  const share = { ...NO_STATS, main: Math.min(most.main, Math.max(0, left.main)) / unlisted.length };
  for (const stat of SUBSTATS) share[stat] = (Math.max(0, left[stat]) * kept) / unlisted.length;
  const isUnlisted = ({ item }: Piece) => unlisted.some((worn) => slotOf(worn) === item.slot);
  return pieces.map((piece) => (isUnlisted(piece) ? share : NO_STATS));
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
