import { bestSet } from './best';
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
}

const MONK = 20;
const STAT_NAMES = [
  ['main', 'Strength'], ['directHit', 'Direct hit'], ['criticalHit', 'Critical hit'],
  ['determination', 'Determination'], ['skillSpeed', 'Skill speed'],
] as const;
const WORTH_SHOWING_PCT = 0.05;

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [] });

function gainText(from: Piece, to: Piece, stats: GearStats, level: number): string {
  const upgraded = addStats(stats, statsOf(to), statsOf(from));
  const pct = (damageMultiplier(upgraded, level) / damageMultiplier(stats, level) - 1) * 100;
  return pct >= WORTH_SHOWING_PCT ? `+${pct.toFixed(1)}%` : '';
}

function pieceRow(best: Piece, index: number, { slots, level }: GearSnapshot, stats: GearStats): PieceRow {
  const { slot } = best.item;
  const isNew = best.item.level === level && supportsLevel(level - 1);
  const row = { slot, count: 1, name: labelOf(best), source: sourceText(best.item), isNew };
  const isBest = (piece?: Piece) => piece?.item === best.item && piece.hq === best.hq;
  if (slot === 'ring' ? isBest(slots.ring1) || isBest(slots.ring2) : isBest(slots[slot])) return { ...row, worn: true, gain: '' };

  const current = slot === 'ring' ? undefined : slots[slot];
  if (current) return { ...row, worn: false, gain: gainText(current, best, stats, level) };
  const estimate = isNew && gainText(bestSet(level - 1).pieces[index]!, best, stats, level);
  return { ...row, worn: null, gain: estimate ? `~${estimate}` : '' };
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
  const pctOf = (target: GearStats) => Math.round((damageMultiplier(stats, level) / damageMultiplier(target, level)) * 100);
  return {
    value: `${pctOf(best.stats)}%`,
    detail: `of level ${level} BiS · ${pctOf(best.meldedStats)}% of melded BiS`,
    note: noteText(snapshot),
    stats: STAT_NAMES.map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: mergeSame(best.pieces.map((piece, i) => pieceRow(piece, i, snapshot, stats))).sort((a, b) => Number(b.isNew) - Number(a.isNew)),
  };
}
