import { type BestSet, bestSet, firstLevel } from './best';
import { estimateWorn } from './estimate';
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
  id: number;
  slot: Slot;
  count: number;
  name: string;
  source: string;
  isNew: boolean;
  worn: boolean | null;
  gain: string;
  ignored: boolean;
}

export interface GearView {
  value: string;
  detail: string;
  note: string;
  stats: StatRow[];
  pieces: PieceRow[];
  ignored: string;
}

export interface Ignored {
  ids: Set<number>;
  show: boolean;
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

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [], ignored: '' });

type JobLevel = Pick<GearSnapshot, 'jobId' | 'level'>;

const gainOver = (from: GearStats, to: GearStats, { jobId, level }: JobLevel) =>
  (damageMultiplier(to, level, jobId) / damageMultiplier(from, level, jobId) - 1) * 100;
const signed = (pct: number) => `${pct < 0 ? '' : '+'}${pct.toFixed(1)}%`;

function wornInstead(best: Piece, slots: GearSnapshot['slots']): Piece | undefined {
  const isBest = (piece?: Piece) => piece?.item === best.item && piece.hq === best.hq;
  if (best.item.slot === 'ring') return isBest(slots.ring1) || isBest(slots.ring2) ? best : undefined;
  const current = slots[best.item.slot];
  return isBest(current) ? best : current;
}

function pieceRow(best: Piece, current: Piece | undefined, estimate: GearStats | undefined, stats: GearStats, at: JobLevel, ids: Set<number>): RatedRow {
  const { id, slot, level } = best.item;
  const isNew = level === at.level && level > firstLevel(at.jobId);
  const row = { id, ignored: ids.has(id), slot, count: 1, name: labelOf(best), item: best.item, isNew };
  if (current === best) return { ...row, ignored: false, worn: true, gain: '', gainPct: null };

  const gainFrom = (from: GearStats) => gainOver(stats, addStats(stats, statsOf(best), from), at);
  if (current) {
    const gainPct = gainFrom(statsOf(current));
    return { ...row, worn: false, gain: signed(gainPct), gainPct };
  }
  if (!estimate) return { ...row, worn: null, gain: '', gainPct: null };
  const gainPct = Math.max(0, gainFrom(estimate));
  return { ...row, worn: null, gain: `~${signed(gainPct)}`, gainPct };
}

function ignoredText(rows: RatedRow[], show: boolean): string {
  if (rows.length === 0) return '';
  if (show) return 'Hide ignored';
  const known = rows.filter((row) => row.gainPct !== null);
  const total = known.reduce((sum, row) => sum + row.gainPct! * row.count, 0);
  const estimated = known.length < rows.length || known.some((row) => row.worn === null);
  return `Show ${rows.length} ignored${known.length ? ` (${estimated ? '~' : ''}${signed(total)})` : ''}`;
}

function meldText(best: BestSet, at: JobLevel): string {
  const pct = gainOver(best.stats, best.meldedStats, at);
  if (pct === 0) return '';
  return pct < WORTH_IT_PCT ? ` · skip melds (${signed(pct)})` : ` · melds ${signed(pct)}`;
}

function byWorth(a: RatedRow, b: RatedRow): number {
  return Number(a.ignored) - Number(b.ignored) || Number(a.worn === true) - Number(b.worn === true) || (b.gainPct ?? 0) - (a.gainPct ?? 0);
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
  return slots.weapon ? '' : 'weapon not seen yet: estimating it';
}

export function loadingView(jobId: number, status: Exclude<Status<unknown>, { state: 'ready' }>, now: number): GearView {
  const gear = `${jobOf(jobId)!.name} gear`;
  if (status.state === 'failed') {
    const seconds = Math.max(0, Math.ceil((status.retryAt - now) / 1000));
    return message(`can't reach xivapi for ${gear}: retrying in ${seconds}s`);
  }
  return message(now - status.since < SLOW_MS ? `loading ${gear}…` : `still loading ${gear}: xivapi is slow`);
}

export function gearView(snapshot: GearSnapshot | null, sourceOf: (item: Item) => string, ignored: Ignored, outdatedFrom?: number): GearView {
  if (!snapshot) return message('swap a piece of gear or your job to start');
  const { jobId, level, slots } = snapshot;
  const job = jobOf(jobId);
  if (!job) return message('combat jobs only');
  if (level < firstLevel(jobId)) return message(`level ${firstLevel(jobId)} and up only`);
  if (level > MAX_LEVEL) return message(`no data past level ${MAX_LEVEL} yet`);

  const best = bestSet(level, jobId);
  const seen = best.pieces.map((piece) => wornInstead(piece, slots));
  const estimates = estimateWorn(snapshot, seen);
  const weapon = slots.weapon ? statsOf(slots.weapon) : estimates?.[0] ?? best.stats;
  const { weaponDamage } = weapon;
  const stats = { ...snapshot.stats, weaponDamage };
  const rated = best.pieces.map((piece, i) => pieceRow(piece, seen[i], estimates?.[i], stats, snapshot, ignored.ids));
  const rows = mergeSame(rated.sort(byWorth));
  return {
    value: `${Math.round((damageMultiplier(stats, level, jobId) / damageMultiplier(best.stats, level, jobId)) * 100)}%`,
    detail: `of level ${level} BiS${meldText(best, snapshot)}`,
    note: noteText(snapshot, outdatedFrom),
    stats: statNames(job).map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: rows.filter((row) => ignored.show || !row.ignored)
      .map(({ item, gainPct, ...row }) => ({ ...row, source: row.worn ? '' : sourceOf(item) })),
    ignored: ignoredText(rows.filter((row) => row.ignored), ignored.show),
  };
}
