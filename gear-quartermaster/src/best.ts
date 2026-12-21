import materiaGrades from '../data/materia.json';
import { baseStats, damageMultiplier, MIN_LEVEL } from './formulas';
import { jobOf } from './jobs';
import { bestQuality, itemsFor, type Piece, type Slot, statsOf } from './items';
import { addStats, type GearStats, NO_STATS, SUBSTATS } from './stats';

const SLOTS: Slot[] = ['weapon', 'shield', 'head', 'body', 'hands', 'legs', 'feet', 'ears', 'neck', 'wrists', 'ring', 'ring'];

export const firstLevel = (jobId: number) => Math.max(MIN_LEVEL, jobOf(jobId)!.start);

export interface BestSet {
  pieces: Piece[];
  stats: GearStats;
  meldedStats: GearStats;
}

export function bestFor(slot: Slot, level: number, jobId: number, othersStats: GearStats, taken?: Piece): Piece {
  let best: Piece | undefined;
  let bestScore = -Infinity;
  for (const item of itemsFor(slot, level, jobId)) {
    if (item.unique && item === taken?.item) continue;
    const piece = bestQuality(item);
    const score = damageMultiplier(addStats(othersStats, statsOf(piece)), level, jobId);
    if (score > bestScore) [best, bestScore] = [piece, score];
  }
  return best!;
}

// Approximate: guaranteed slots only, and each stat capped at the item's own highest substat.
export function meldBonus(piece: Piece, context: GearStats, level: number, jobId: number): GearStats {
  const own = statsOf(piece);
  const cap = Math.max(...SUBSTATS.map((stat) => own[stat]));
  const grade = Math.max(0, ...materiaGrades.filter((m) => m.minItemLevel <= piece.item.itemLevel).map((m) => m.value));
  let bonus = NO_STATS;
  for (let i = 0; i < piece.item.melds; i++) {
    const options = SUBSTATS.map((stat) => {
      const room = Math.max(0, cap - own[stat] - bonus[stat]);
      return { ...bonus, [stat]: bonus[stat] + Math.min(grade, room) };
    });
    const score = (option: GearStats) => damageMultiplier(addStats(context, option), level, jobId);
    bonus = options.reduce((a, b) => (score(b) > score(a) ? b : a));
  }
  return bonus;
}

const cache = new Map<string, BestSet>();

export function bestSet(level: number, jobId: number): BestSet {
  const key = `${jobId}/${level}`;
  const known = cache.get(key);
  if (known) return known;

  const total = (set: Piece[]) => set.reduce((sum, piece) => addStats(sum, statsOf(piece)), baseStats(level, jobId));
  const worn = SLOTS.filter((slot) => itemsFor(slot, level, jobId).length > 0);
  const pieces: Piece[] = [];
  for (const slot of worn) pieces.push(bestFor(slot, level, jobId, total(pieces), slot === 'ring' ? pieces[worn.indexOf('ring')] : undefined));

  // The value of each stat depends on the rest of the set, so revisit every slot until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    worn.forEach((slot, i) => {
      const others = pieces.filter((_, j) => j !== i);
      const othersStats = total(others);
      const next = bestFor(slot, level, jobId, othersStats, others.find((p) => slot === 'ring' && p.item.slot === 'ring'));
      const score = (piece: Piece) => damageMultiplier(addStats(othersStats, statsOf(piece)), level, jobId);
      if (score(next) > score(pieces[i]!)) {
        pieces[i] = next;
        changed = true;
      }
    });
  }

  const stats = total(pieces);
  const meldedStats = pieces.reduce((sum, piece) => addStats(sum, meldBonus(piece, sum, level, jobId)), stats);
  const best = { pieces, stats, meldedStats };
  cache.set(key, best);
  return best;
}
