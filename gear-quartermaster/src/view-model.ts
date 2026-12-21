import { bestFor, bestSet } from './best';
import { damageMultiplier, supportsLevel } from './formulas';
import { labelOf, type Piece, statsOf } from './items';
import { addStats, type GearStats, NO_STATS } from './stats';
import { type GearSnapshot, slotOf, type Swap, type WornSlot } from './tracker';

export interface GearView {
  value: string;
  detail: string;
  note: string;
  swap: { text: string; worse: boolean } | null;
  gaps: string[];
}

const MONK = 20;
const PIECE_COUNT = 11;
const MAX_GAPS = 3;
const WORTH_SHOWING_PCT = 0.05;

const message = (detail: string): GearView => ({ value: '—', detail, note: '', swap: null, gaps: [] });

function swapText({ from, to, inferred }: Swap, stats: GearStats, level: number) {
  const before = addStats(stats, statsOf(from), statsOf(to));
  const pct = (damageMultiplier(stats, level) / damageMultiplier(before, level) - 1) * 100;
  const worse = pct <= -WORTH_SHOWING_PCT;
  const verdict = Math.abs(pct) < WORTH_SHOWING_PCT ? 'same as' : `${Math.abs(pct).toFixed(1)}% ${worse ? 'worse' : 'better'} than`;
  return { text: `${labelOf(to)}: ${verdict} ${labelOf(from)}${inferred ? ' (worked out from stats)' : ''}`, worse };
}

function gapTexts(snapshot: GearSnapshot, stats: GearStats): string[] {
  const { level, slots } = snapshot;
  return (Object.entries(slots) as [WornSlot, Piece][])
    .map(([worn, piece]) => {
      const slot = slotOf(worn);
      const others = addStats(stats, NO_STATS, statsOf(piece));
      const otherRing = worn === 'ring1' ? slots.ring2 : worn === 'ring2' ? slots.ring1 : undefined;
      const best = bestFor(slot, level, others, otherRing);
      const pct = (damageMultiplier(addStats(others, statsOf(best)), level) / damageMultiplier(stats, level) - 1) * 100;
      return { text: `${slot}: ${labelOf(best)} +${pct.toFixed(1)}%`, pct };
    })
    .filter(({ pct }) => pct >= WORTH_SHOWING_PCT)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, MAX_GAPS)
    .map(({ text }) => text);
}

function noteText({ synced, level, slots }: GearSnapshot): string {
  if (synced) return `synced: showing your level ${level} gear`;
  if (!slots.weapon) return 'weapon not seen yet, assuming the best: re-equip it by hand';
  return `${Object.keys(slots).length} of ${PIECE_COUNT} pieces seen: re-equip others by hand to compare them`;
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
    swap: snapshot.lastSwap && swapText(snapshot.lastSwap, stats, level),
    gaps: gapTexts(snapshot, stats),
  };
}
