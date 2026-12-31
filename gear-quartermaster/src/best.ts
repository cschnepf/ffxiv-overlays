import materiaGrades from '../data/materia.json';
import { MIN_LEVEL } from './formulas';
import { jobOf, tradeOf } from './jobs';
import { bestQuality, itemsFor, type Piece, type Slot, SLOTS, statsOf } from './items';
import { nakedStats, scoreOf } from './score';
import { addStats, type GearStats, NO_STATS, type Substat, SUBSTATS } from './stats';

export const firstLevel = (jobId: number) => (tradeOf(jobId) ? 1 : Math.max(MIN_LEVEL, jobOf(jobId)!.start));

export interface BestSet {
  pieces: Piece[];
  stats: GearStats;
  meldedStats: GearStats;
  // One list per piece.
  melds: Meld[][];
}

const NONE: ReadonlySet<number> = new Set();

export function bestFor(slot: Slot, level: number, jobId: number, othersStats: GearStats, taken?: Piece, ignored = NONE): Piece {
  const items = itemsFor(slot, level, jobId).filter((item) => !(item.unique && item === taken?.item));
  const wanted = items.filter((item) => !ignored.has(item.id));
  let best: Piece | undefined;
  let bestScore = -Infinity;
  for (const item of wanted.length > 0 ? wanted : items) {
    const piece = bestQuality(item);
    const score = scoreOf(addStats(othersStats, statsOf(piece)), level, jobId);
    if (score > bestScore) [best, bestScore] = [piece, score];
  }
  return best!;
}

export interface Meld {
  stat: Substat;
  grade: number;
  gain: number;
}

const GRADES = materiaGrades.map((materia, i) => ({ ...materia, grade: i + 1 }));

// Approximate: guaranteed slots only, and each stat capped at the item's own highest substat.
export function meldsFor(piece: Piece, context: GearStats, level: number, jobId: number): Meld[] {
  const own = statsOf(piece);
  const cap = Math.max(...SUBSTATS.map((stat) => own[stat]));
  const usable = GRADES.filter((materia) => materia.minItemLevel <= piece.item.itemLevel).sort((a, b) => a.value - b.value);
  const strongest = usable.at(-1)?.value ?? 0;
  const melds: Meld[] = [];
  let bonus = NO_STATS;
  for (let i = 0; i < piece.item.melds; i++) {
    const options = SUBSTATS.map((stat) => {
      const gain = Math.min(strongest, Math.max(0, cap - own[stat] - bonus[stat]));
      const added = { ...bonus, [stat]: bonus[stat] + gain };
      return { stat, gain, added, score: scoreOf(addStats(context, added), level, jobId) };
    });
    const { stat, gain, added } = options.reduce((a, b) => (b.score > a.score ? b : a));
    if (gain === 0) break;
    melds.push({ stat, gain, grade: usable.find((materia) => materia.value >= gain)!.grade });
    bonus = added;
  }
  return melds;
}

const cache = new Map<string, BestSet>();

// A slot with nothing but ignored pieces keeps its best one, so every set of a level has the same slots.
export function bestSet(level: number, jobId: number, ignored = NONE): BestSet {
  const key = [jobId, level, ...[...ignored].sort((a, b) => a - b)].join('/');
  const known = cache.get(key);
  if (known) return known;

  const total = (set: Piece[]) => set.reduce((sum, piece) => addStats(sum, statsOf(piece)), nakedStats(level, jobId));
  const worn = SLOTS.filter((slot) => itemsFor(slot, level, jobId).length > 0);
  const pieces: Piece[] = [];
  for (const slot of worn) pieces.push(bestFor(slot, level, jobId, total(pieces), slot === 'ring' ? pieces[worn.indexOf('ring')] : undefined, ignored));

  // The value of each stat depends on the rest of the set, so revisit every slot until nothing changes.
  for (let changed = true; changed; ) {
    changed = false;
    worn.forEach((slot, i) => {
      const others = pieces.filter((_, j) => j !== i);
      const othersStats = total(others);
      const next = bestFor(slot, level, jobId, othersStats, others.find((p) => slot === 'ring' && p.item.slot === 'ring'), ignored);
      const score = (piece: Piece) => scoreOf(addStats(othersStats, statsOf(piece)), level, jobId);
      if (score(next) > score(pieces[i]!)) {
        pieces[i] = next;
        changed = true;
      }
    });
  }

  const stats = total(pieces);
  let meldedStats = stats;
  const melds = pieces.map((piece) => {
    const added = meldsFor(piece, meldedStats, level, jobId);
    for (const { stat, gain } of added) meldedStats = { ...meldedStats, [stat]: meldedStats[stat] + gain };
    return added;
  });
  const best = { pieces, stats, meldedStats, melds };
  cache.set(key, best);
  return best;
}
