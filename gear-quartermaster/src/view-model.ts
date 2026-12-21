import { bestSet } from './best';
import { damageMultiplier, supportsLevel } from './formulas';
import { labelOf, type Piece, type Slot, statsOf } from './items';
import { addStats, type GearStats } from './stats';
import type { GearSnapshot } from './tracker';

export interface StatRow {
  name: string;
  yours: number;
  best: number;
}

export interface PieceRow {
  slot: Slot;
  name: string;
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
const WORTH_SHOWING_PCT = 0.05;
const STAT_NAMES = [
  ['main', 'Strength'], ['directHit', 'Direct hit'], ['criticalHit', 'Critical hit'],
  ['determination', 'Determination'], ['skillSpeed', 'Skill speed'],
] as const;

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [] });

function pieceRow(best: Piece, { slots, level }: GearSnapshot, stats: GearStats): PieceRow {
  const { slot } = best.item;
  const row = { slot, name: labelOf(best), gain: '' };
  if (slot === 'ring') {
    const matches = [slots.ring1, slots.ring2].some((ring) => ring?.item === best.item);
    return { ...row, worn: matches || null };
  }
  const current = slots[slot];
  if (!current) return { ...row, worn: null };
  if (current.item === best.item && current.hq === best.hq) return { ...row, worn: true };
  const upgraded = addStats(stats, statsOf(best), statsOf(current));
  const pct = (damageMultiplier(upgraded, level) / damageMultiplier(stats, level) - 1) * 100;
  return { ...row, worn: false, gain: pct >= WORTH_SHOWING_PCT ? `+${pct.toFixed(1)}%` : '' };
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
    detail: `of the best level ${level} gear · ${pctOf(best.meldedStats)}% with melds`,
    note: noteText(snapshot),
    stats: STAT_NAMES.map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: best.pieces.map((piece) => pieceRow(piece, snapshot, stats)),
  };
}
