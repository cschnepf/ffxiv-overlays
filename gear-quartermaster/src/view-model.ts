import { type BestSet, bestSet, firstLevel } from './best';
import { damageMultiplier, MAX_LEVEL } from './formulas';
import { type Item, labelOf, type Piece, type Slot, statsOf } from './items';
import { isMagic, type Job, jobOf } from './jobs';
import type { Status } from './loader';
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

interface RatedRow extends Omit<PieceRow, 'source'> {
  item: Item;
  gainPct: number | null;
}

const MAIN_NAMES = { strength: 'Strength', dexterity: 'Dexterity', intelligence: 'Intelligence', mind: 'Mind' };
const WORTH_IT_PCT = 1;
const SLOW_MS = 5000;

const statNames = (job: Job): [keyof GearStats, string][] => [
  ['main', MAIN_NAMES[job.main]], ['directHit', 'Direct hit'], ['criticalHit', 'Critical hit'], ['determination', 'Determination'],
  ['speed', isMagic(job) ? 'Spell speed' : 'Skill speed'], ...(job.tank ? [['tenacity', 'Tenacity'] as [keyof GearStats, string]] : []),
];

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [], hidden: '' });

type JobLevel = Pick<GearSnapshot, 'jobId' | 'level'>;

const gainOver = (from: GearStats, to: GearStats, { jobId, level }: JobLevel) =>
  (damageMultiplier(to, level, jobId) / damageMultiplier(from, level, jobId) - 1) * 100;
const signed = (pct: number) => `+${pct.toFixed(1)}%`;

function pieceGain(from: Piece, to: Piece, stats: GearStats, at: JobLevel): number {
  return gainOver(stats, addStats(stats, statsOf(to), statsOf(from)), at);
}

function pieceRow(best: Piece, index: number, snapshot: GearSnapshot, stats: GearStats): RatedRow {
  const { slots, level, jobId } = snapshot;
  const { slot } = best.item;
  const isNew = best.item.level === level && level > firstLevel(jobId);
  const row = { slot, count: 1, name: labelOf(best), item: best.item, isNew };
  const isBest = (piece?: Piece) => piece?.item === best.item && piece.hq === best.hq;
  if (slot === 'ring' ? isBest(slots.ring1) || isBest(slots.ring2) : isBest(slots[slot])) {
    return { ...row, worn: true, gain: '', gainPct: null };
  }

  const current = slot === 'ring' ? undefined : slots[slot];
  if (current) {
    const gainPct = pieceGain(current, best, stats, snapshot);
    return { ...row, worn: false, gain: signed(gainPct), gainPct };
  }
  if (!isNew) return { ...row, worn: null, gain: '', gainPct: null };
  const gainPct = pieceGain(bestSet(level - 1, jobId).pieces[index]!, best, stats, snapshot);
  return { ...row, worn: null, gain: `~${signed(gainPct)}`, gainPct };
}

// An unseen weapon could be far behind the estimate, so its upgrade is never small.
const isSmall = ({ slot, worn, gainPct }: RatedRow) =>
  gainPct !== null && gainPct < WORTH_IT_PCT && !(slot === 'weapon' && worn === null);

function hiddenText(small: RatedRow[]): string {
  if (small.length === 0) return '';
  const together = small.reduce((sum, row) => sum + Math.max(0, row.gainPct!), 0);
  const estimated = small.some((row) => row.worn === null);
  return `${small.length} under ${WORTH_IT_PCT}% hidden (${estimated ? '~' : ''}${signed(together)} total)`;
}

function meldText(best: BestSet, at: JobLevel): string {
  const pct = gainOver(best.stats, best.meldedStats, at);
  if (pct === 0) return '';
  return pct < WORTH_IT_PCT ? ` · skip melds (${signed(pct)})` : ` · melds ${signed(pct)}`;
}

function byWorth(a: RatedRow, b: RatedRow): number {
  return Number(a.worn === true) - Number(b.worn === true) || (b.gainPct ?? 0) - (a.gainPct ?? 0);
}

function mergeSame(rows: RatedRow[]): RatedRow[] {
  const merged: RatedRow[] = [];
  for (const row of rows) {
    const last = merged.at(-1);
    if (last?.slot === row.slot && last.name === row.name) merged[merged.length - 1] = { ...last, count: last.count + 1 };
    else merged.push(row);
  }
  return merged;
}

const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function noteText({ synced, level, slots }: GearSnapshot, outdatedFrom?: number): string {
  if (outdatedFrom !== undefined) return `can't reach xivapi: using gear list from ${dayOf(outdatedFrom)}`;
  if (synced) return `synced: showing your level ${level} gear`;
  return slots.weapon ? '' : 'weapon not seen yet: assuming the best';
}

export function loadingView(jobId: number, status: Exclude<Status<unknown>, { state: 'ready' }>, now: number): GearView {
  const gear = `${jobOf(jobId)!.name} gear`;
  if (status.state === 'failed') {
    const seconds = Math.max(0, Math.ceil((status.retryAt - now) / 1000));
    return message(`can't reach xivapi for ${gear}: retrying in ${seconds}s`);
  }
  return message(now - status.since < SLOW_MS ? `loading ${gear}…` : `still loading ${gear}: xivapi is slow`);
}

export function gearView(snapshot: GearSnapshot | null, sourceOf: (item: Item) => string, outdatedFrom?: number): GearView {
  if (!snapshot) return message('swap a piece of gear or your job to start');
  const { jobId, level, slots } = snapshot;
  const job = jobOf(jobId);
  if (!job) return message('combat jobs only');
  if (level < firstLevel(jobId)) return message(`level ${firstLevel(jobId)} and up only`);
  if (level > MAX_LEVEL) return message(`no data past level ${MAX_LEVEL} yet`);

  const best = bestSet(level, jobId);
  const weaponDamage = slots.weapon ? statsOf(slots.weapon).weaponDamage : best.stats.weaponDamage;
  const stats = { ...snapshot.stats, weaponDamage };
  const rated = best.pieces.map((piece, i) => pieceRow(piece, i, snapshot, stats));
  return {
    value: `${Math.round((damageMultiplier(stats, level, jobId) / damageMultiplier(best.stats, level, jobId)) * 100)}%`,
    detail: `of level ${level} BiS${meldText(best, snapshot)}`,
    note: noteText(snapshot, outdatedFrom),
    stats: statNames(job).map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: mergeSame(rated.filter((row) => !isSmall(row)).sort(byWorth))
      .map(({ item, gainPct, ...row }) => ({ ...row, source: row.worn ? '' : sourceOf(item) })),
    hidden: hiddenText(rated.filter(isSmall)),
  };
}
