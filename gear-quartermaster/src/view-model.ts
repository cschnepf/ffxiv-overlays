import { type BestSet, bestSet } from './best';
import { damageMultiplier, supportsLevel } from './formulas';
import { labelOf, type Piece, type Slot, statsOf } from './items';
import { sourceText } from './sources';
import { addStats, type GearStats } from './stats';
import type { GearSnapshot } from './tracker';

export interface StatRow {
  name: string;
  yours: number;
  best: number;
}

export interface PieceRow {
  slot: Slot;
  count: number;
  name: string;
  source: string;
  isNew: boolean;
  worn: boolean | null;
  gain: string;
}

export interface GearView {
  value: string;
  detail: string;
  note: string;
  stats: StatRow[];
  pieces: PieceRow[];
  hidden: string;
}

interface RatedRow extends PieceRow {
  gainPct: number | null;
}

const MONK = 20;
const STAT_NAMES = [
  ['main', 'Strength'], ['directHit', 'Direct hit'], ['criticalHit', 'Critical hit'],
  ['determination', 'Determination'], ['skillSpeed', 'Skill speed'],
] as const;
const WORTH_IT_PCT = 1;

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [], hidden: '' });

const gainOver = (from: GearStats, to: GearStats, level: number) => (damageMultiplier(to, level) / damageMultiplier(from, level) - 1) * 100;
const signed = (pct: number) => `+${pct.toFixed(1)}%`;

function pieceGain(from: Piece, to: Piece, stats: GearStats, level: number): number {
  return gainOver(stats, addStats(stats, statsOf(to), statsOf(from)), level);
}

function pieceRow(best: Piece, index: number, { slots, level }: GearSnapshot, stats: GearStats): RatedRow {
  const { slot } = best.item;
  const isNew = best.item.level === level && supportsLevel(level - 1);
  const row = { slot, count: 1, name: labelOf(best), source: sourceText(best.item), isNew };
  const isBest = (piece?: Piece) => piece?.item === best.item && piece.hq === best.hq;
  if (slot === 'ring' ? isBest(slots.ring1) || isBest(slots.ring2) : isBest(slots[slot])) {
    return { ...row, worn: true, gain: '', gainPct: null };
  }

  const current = slot === 'ring' ? undefined : slots[slot];
  if (current) {
    const gainPct = pieceGain(current, best, stats, level);
    return { ...row, worn: false, gain: signed(gainPct), gainPct };
  }
  if (!isNew) return { ...row, worn: null, gain: '', gainPct: null };
  const gainPct = pieceGain(bestSet(level - 1).pieces[index]!, best, stats, level);
  return { ...row, worn: null, gain: `~${signed(gainPct)}`, gainPct };
}

// An unseen weapon could be far behind the estimate, so its upgrade is never small.
const isSmall = ({ slot, worn, gainPct }: RatedRow) =>
  gainPct !== null && gainPct < WORTH_IT_PCT && !(slot === 'weapon' && worn === null);

function hiddenText(small: RatedRow[]): string {
  if (small.length === 0) return '';
  const together = small.reduce((sum, row) => sum + Math.max(0, row.gainPct!), 0);
  const estimated = small.some((row) => row.worn === null);
  return `${small.length} upgrade${small.length > 1 ? 's' : ''} under ${WORTH_IT_PCT}% hidden (${estimated ? '~' : ''}${signed(together)} together)`;
}

function meldText(best: BestSet, level: number): string {
  const pct = gainOver(best.stats, best.meldedStats, level);
  if (pct === 0) return '';
  return pct < WORTH_IT_PCT ? ` · skip melds (${signed(pct)})` : ` · melds add up to ${pct.toFixed(1)}%`;
}

function byWorth(a: RatedRow, b: RatedRow): number {
  return Number(a.worn === true) - Number(b.worn === true) || (b.gainPct ?? 0) - (a.gainPct ?? 0);
}

function mergeSame(rows: PieceRow[]): PieceRow[] {
  const merged: PieceRow[] = [];
  for (const row of rows) {
    const last = merged.at(-1);
    if (last?.slot === row.slot && last.name === row.name) merged[merged.length - 1] = { ...last, count: last.count + 1 };
    else merged.push(row);
  }
  return merged;
}

function noteText({ synced, level, slots }: GearSnapshot): string {
  if (synced) return `synced: showing your level ${level} gear`;
  return slots.weapon ? '' : 'assumes the best weapon: its damage is not in your stats';
}

export function gearView(snapshot: GearSnapshot | null): GearView {
  if (!snapshot) return message('swap a piece of gear or your job to start');
  const { jobId, level, slots } = snapshot;
  if (jobId !== MONK) return message('only MNK so far');
  if (!supportsLevel(level)) return message('level 50 and up only');

  const best = bestSet(level);
  const weaponDamage = slots.weapon ? statsOf(slots.weapon).weaponDamage : best.stats.weaponDamage;
  const stats = { ...snapshot.stats, weaponDamage };
  const rated = best.pieces.map((piece, i) => pieceRow(piece, i, snapshot, stats));
  return {
    value: `${Math.round((damageMultiplier(stats, level) / damageMultiplier(best.stats, level)) * 100)}%`,
    detail: `of level ${level} BiS${meldText(best, level)}`,
    note: noteText(snapshot),
    stats: STAT_NAMES.map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: mergeSame(rated.filter((row) => !isSmall(row)).sort(byWorth)),
    hidden: hiddenText(rated.filter(isSmall)),
  };
}
