import { type BestSet, bestSet, firstLevel, type Meld } from './best';
import { estimateWorn } from './estimate';
import { MAX_LEVEL } from './formulas';
import { bestQuality, findItemById, type Item, itemsFor, labelOf, type Piece, type Slot, statsOf } from './items';
import { isMagic, type Job, jobOf, nameOf, type Trade, tradeOf } from './jobs';
import type { Status } from './loader';
import { scoreOf } from './score';
import { SOURCE_UNKNOWN } from './sources';
import { addStats, type GearStats, NO_STATS, type Substat, TRADE_STATS } from './stats';
import type { GearSnapshot } from './tracker';

export interface StatRow {
  name: string;
  yours: number | '?';
  best: number;
}

export interface PieceRow {
  // Two rings can share an id.
  key: string;
  id: number;
  slot: Slot;
  count: number;
  name: string;
  source: string;
  isNew: boolean;
  worn: boolean | null;
  gain: string;
  ignored: boolean;
  hasOthers: boolean;
}

export interface OtherRow {
  piece: Piece;
  name: string;
  gain: string;
  source: string;
}

export interface MeldRow {
  name: string;
  worn: boolean;
  materia: string;
}

export interface GearView {
  value: string;
  detail: string;
  note: string;
  stats: StatRow[];
  pieces: PieceRow[];
  ignored: string;
  others: { insteadOf: string; rows: OtherRow[] } | null;
  melds: MeldRow[];
}

export interface Ignored {
  ids: Set<number>;
  show: boolean;
}

interface RatedRow extends Omit<PieceRow, 'source'> {
  item: Item;
  gainPct: number | null;
  others: Omit<OtherRow, 'source'>[];
}

const MAIN_NAMES = { strength: 'Strength', dexterity: 'Dexterity', intelligence: 'Intelligence', mind: 'Mind' };
const WORTH_IT_PCT = 1;
const SLOW_MS = 5000;
const MAX_OTHERS = 3;
// Each one looks up its source, so don't go through a whole gear list.
const MAX_LOOKUPS = 8;
const SMALLEST_SHOWN_PCT = 0.05;

const statNames = (job: Job): [keyof GearStats, string][] => [
  ['main', MAIN_NAMES[job.main]], ['directHit', 'Direct hit'], ['criticalHit', 'Critical hit'], ['determination', 'Determination'],
  ['speed', isMagic(job) ? 'Spell speed' : 'Skill speed'], ...(job.tank ? [['tenacity', 'Tenacity'] as [keyof GearStats, string]] : []),
];

const message = (detail: string): GearView => ({ value: '—', detail, note: '', stats: [], pieces: [], ignored: '', others: null, melds: [] });

type JobLevel = Pick<GearSnapshot, 'jobId' | 'level'>;

const gainOver = (from: GearStats, to: GearStats, { jobId, level }: JobLevel) =>
  (scoreOf(to, level, jobId) / scoreOf(from, level, jobId) - 1) * 100;
const tradeGainOver = (from: GearStats, to: GearStats, { jobId, level }: JobLevel) =>
  ((scoreOf(to, level, jobId) - scoreOf(from, level, jobId)) / scoreOf(bestSet(level, jobId).stats, level, jobId)) * 100;
const signed = (pct: number) => `${pct < 0 ? '' : '+'}${pct.toFixed(1)}%`;
const statGain = (from: GearStats, to: GearStats, { short }: Trade) =>
  TRADE_STATS.flatMap((stat, i) => {
    const change = to[stat] - from[stat];
    return change === 0 ? [] : [`${change > 0 ? '+' : ''}${change} ${short[i]}`];
  }).join(' ');

const isSame = (a: Piece, b?: Piece) => a.item === b?.item && a.hq === b.hq;

function wornInstead(best: Piece[], { slots, gearSet }: GearSnapshot): (Piece | undefined)[] {
  const rings = [slots.ring1, slots.ring2];
  const bestRings = best.filter((piece) => piece.item.slot === 'ring');
  // The log alone never says that a ring is off, so without a gear set one ring counts for both.
  const isWorn = (ring: Piece) => rings.some((worn, i) => {
    if (!isSame(ring, worn)) return false;
    if (gearSet === 'matched') rings.splice(i, 1);
    return true;
  });
  const wornBest = bestRings.map(isWorn);
  return best.map((piece) => {
    const { slot } = piece.item;
    if (slot !== 'ring') return isSame(piece, slots[slot]) ? piece : slots[slot];
    if (wornBest[bestRings.indexOf(piece)]) return piece;
    return gearSet === 'matched' ? rings.shift() : undefined;
  });
}

function pieceRow(best: Piece, current: Piece | undefined, estimate: GearStats | undefined, stats: GearStats, at: GearSnapshot, taken: Set<string>, ids: Set<number>): Omit<RatedRow, 'key'> {
  const { id, slot, level } = best.item;
  const isNew = level === at.level && level > firstLevel(at.jobId);
  const row = { id, ignored: ids.has(id), slot, count: 1, name: labelOf(best), item: best.item, isNew, others: [], hasOthers: false };
  if (current === best) return { ...row, ignored: false, worn: true, gain: '', gainPct: null };

  const from = current ? statsOf(current) : estimate;
  if (!from) return { ...row, worn: null, gain: '', gainPct: null };
  const trade = tradeOf(at.jobId);
  const gainOf = (piece: Piece) => (trade ? tradeGainOver : gainOver)(stats, addStats(stats, statsOf(piece), from), at);
  const gainText = (piece: Piece, pct: number) => (trade ? statGain(from, statsOf(piece), trade) : `${current ? '' : '~'}${signed(pct)}`);
  const gainPct = current ? gainOf(best) : Math.max(0, gainOf(best));
  const others = itemsFor(slot, at.level, at.jobId).map(bestQuality).filter((piece) => !taken.has(labelOf(piece)))
    .map((piece) => ({ piece, pct: gainOf(piece) })).filter(({ pct }) => pct >= SMALLEST_SHOWN_PCT).sort((a, b) => b.pct - a.pct)
    .map(({ piece, pct }) => ({ piece, name: labelOf(piece), gain: gainText(piece, pct) }));
  return { ...row, worn: current ? false : null, gain: gainText(best, gainPct), gainPct, others, hasOthers: others.length > 0 };
}

// A piece you wear after all is no longer ignored.
function withoutWorn(ids: Set<number>, { slots }: GearSnapshot): Set<number> {
  const left = new Set(ids);
  for (const worn of Object.values(slots)) if (isSame(worn, bestQuality(worn.item))) left.delete(worn.item.id);
  return left;
}

function ratedRows(pieces: Piece[], seen: (Piece | undefined)[], estimates: GearStats[] | null, stats: GearStats, at: GearSnapshot, ids: Set<number>): RatedRow[] {
  const shown = new Set(pieces.map((piece) => piece.item.id));
  const ignored = [...ids].filter((id) => !shown.has(id)).map((id) => findItemById(id, at.jobId)).filter((item) => item !== undefined);
  const taken = new Set([...pieces, ...Object.values(at.slots), ...[...ids].flatMap((id) => findItemById(id, at.jobId) ?? []).map(bestQuality)].map(labelOf));
  const rowAt = (piece: Piece, i: number) => pieceRow(piece, seen[i], estimates?.[i], stats, at, taken, ids);

  const rows = pieces.map((piece, i) => {
    const row = rowAt(piece, i);
    const worn = seen[i];
    // With the better pieces ignored, what you wear can be the best that is left.
    const isBeaten = worn && row.gainPct !== null && row.gainPct <= 0 && ignored.some((item) => item.slot === piece.item.slot);
    return { ...(isBeaten ? rowAt(worn, i) : row), key: `${piece.item.id}/${i}` };
  });
  const ignoredRows = ignored.map((item) => {
    const inSlot = pieces.flatMap((piece, i) => (piece.item.slot === item.slot ? [rowAt(bestQuality(item), i)] : []));
    return { ...inSlot.sort(byWorth)[0]!, key: `${item.id}/ignored`, others: [], hasOthers: false };
  });
  return mergeSame([...rows, ...ignoredRows].sort(byWorth));
}

function ignoredText(rows: RatedRow[], show: boolean, lostPct?: number): string {
  const count = rows.filter((row) => row.ignored).length;
  if (count === 0) return '';
  if (show) return 'Hide ignored';
  return `Show ${count} ignored${lostPct === undefined ? '' : ` (${signed(lostPct)})`}`;
}

function meldText(best: BestSet, at: JobLevel): string {
  const pct = gainOver(best.stats, best.meldedStats, at);
  if (pct === 0) return '';
  return pct < WORTH_IT_PCT ? ` · skip melds (${signed(pct)})` : ` · melds ${signed(pct)}`;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI'];

function materiaName({ stat, grade }: Meld, job: Job): string {
  const names: Record<Substat, [materia: string, stat: string]> = {
    criticalHit: ['Savage Aim', 'crit'], determination: ['Savage Might', 'det'], directHit: ["Heavens' Eye", 'direct hit'],
    speed: isMagic(job) ? ['Quicktongue', 'spell speed'] : ['Quickarm', 'skill speed'], tenacity: ['Battledance', 'tenacity'], piety: ['Piety', 'piety'],
  };
  const [materia, short] = names[stat];
  return `${materia} ${ROMAN[grade - 1]} (${short})`;
}

function meldRows({ pieces, melds }: BestSet, seen: (Piece | undefined)[], job: Job): MeldRow[] {
  const rows = pieces.flatMap((piece, i) => {
    const counts = new Map<string, number>();
    for (const meld of melds[i]!) counts.set(materiaName(meld, job), (counts.get(materiaName(meld, job)) ?? 0) + 1);
    const materia = [...counts].map(([name, count]) => `${count}× ${name}`).join(' + ');
    return materia ? [{ name: labelOf(piece), worn: isSame(piece, seen[i]), materia }] : [];
  });
  return rows.sort((a, b) => Number(b.worn) - Number(a.worn));
}

type Worth = Pick<RatedRow, 'ignored' | 'worn' | 'gainPct'>;

function byWorth(a: Worth, b: Worth): number {
  return Number(a.ignored) - Number(b.ignored) || Number(a.worn === true) - Number(b.worn === true) || (b.gainPct ?? 0) - (a.gainPct ?? 0);
}

function mergeSame(rows: RatedRow[]): RatedRow[] {
  const merged: RatedRow[] = [];
  for (const row of rows) {
    const last = merged.at(-1);
    const isRepeat = last?.slot === row.slot && last.name === row.name && last.worn === row.worn && last.gain === row.gain;
    if (isRepeat) merged[merged.length - 1] = { ...last, count: last.count + 1 };
    else merged.push(row);
  }
  return merged;
}

function othersOf(row: RatedRow | undefined, sourceOf: (item: Item) => string): GearView['others'] {
  if (!row || row.worn) return null;
  const rows: OtherRow[] = [];
  for (const other of row.others.slice(0, MAX_LOOKUPS)) {
    const source = sourceOf(other.piece.item);
    if (source !== SOURCE_UNKNOWN) rows.push({ ...other, source });
    if (rows.length === MAX_OTHERS) break;
  }
  return { insteadOf: row.name, rows };
}

const dayOf = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const outdatedText = (from: number) => `can't reach xivapi: using gear list from ${dayOf(from)}`;

function noteText({ synced, level, gearSet }: GearSnapshot, rows: RatedRow[], outdatedFrom?: number): string {
  if (outdatedFrom !== undefined) return outdatedText(outdatedFrom);
  if (synced) return `synced: showing your level ${level} gear`;
  if (gearSet === 'outdated') return 'save your gear set in game to see exact gains';
  return gearSet === 'none' && rows.some((row) => row.worn === null && row.gain) ? 'you may already wear the ~ pieces' : '';
}

export function loadingView(jobId: number, status: Exclude<Status<unknown>, { state: 'ready' }>, now: number): GearView {
  const gear = `${nameOf(jobId)} gear`;
  if (status.state === 'failed') {
    const seconds = Math.max(0, Math.ceil((status.retryAt - now) / 1000));
    return message(`can't reach xivapi for ${gear}: retrying in ${seconds}s`);
  }
  return message(now - status.since < SLOW_MS ? `loading ${gear}…` : `still loading ${gear}: xivapi is slow`);
}

const listed = (rows: RatedRow[], sourceOf: (item: Item) => string, show: boolean): PieceRow[] =>
  rows.filter((row) => show || !row.ignored).map(({ item, gainPct, others, ...row }) => ({ ...row, source: row.worn ? '' : sourceOf(item) }));

// Gear with the same stats as the best is the best already.
function preferWorn(best: Piece[], { slots, level, jobId }: GearSnapshot): Piece[] {
  const spare = Object.values(slots);
  const take = (isMatch: (worn: Piece) => boolean) => {
    const i = spare.findIndex(isMatch);
    return i < 0 ? undefined : spare.splice(i, 1)[0];
  };
  const score = (piece: Piece) => scoreOf(statsOf(piece), level, jobId);
  const same = best.map((piece) => take((worn) => isSame(piece, worn)));
  return best.map((piece, i) => same[i] ?? take((worn) => worn.item.slot === piece.item.slot && score(worn) >= score(piece)) ?? piece);
}

function tradeView(snapshot: GearSnapshot, trade: Trade, sourceOf: (item: Item) => string, ignored: Ignored, outdatedFrom?: number, openKey?: string): GearView {
  const { jobId, level, slots, gearSet } = snapshot;
  const best = bestSet(level, jobId);
  const ids = withoutWorn(ignored.ids, snapshot);
  const pieces = preferWorn(bestSet(level, jobId, ids).pieces, snapshot);
  const seen = wornInstead(pieces, snapshot);
  const isKnown = gearSet === 'matched';
  const stats = Object.values(slots).reduce((sum, piece) => addStats(sum, statsOf(piece)), NO_STATS);
  // Whatever a saved set has that is not in the gear list has no useful stats.
  const rows = ratedRows(pieces, seen, isKnown ? pieces.map(() => NO_STATS) : null, stats, snapshot, ids);
  const share = Math.round((scoreOf(stats, level, jobId) / scoreOf(best.stats, level, jobId)) * 100);
  const note = isKnown ? 'melds not counted' : 'to see gains, save a gear set and use the Gear Sets plugin';
  return {
    value: isKnown ? `${share}%` : '—',
    detail: `${isKnown ? 'of ' : ''}level ${level} BiS`,
    note: outdatedFrom === undefined ? note : outdatedText(outdatedFrom),
    stats: TRADE_STATS.map((stat, i) => ({ name: trade.stats[i]!, yours: isKnown ? stats[stat] : '?', best: best.stats[stat] })),
    pieces: listed(rows, sourceOf, ignored.show),
    ignored: ignoredText(rows, ignored.show),
    others: othersOf(rows.find((row) => row.key === openKey), sourceOf),
    melds: [],
  };
}

export function gearView(snapshot: GearSnapshot | null, sourceOf: (item: Item) => string, ignored: Ignored, outdatedFrom?: number, openKey?: string): GearView {
  if (!snapshot) return message('swap a piece of gear or your job to start');
  const { jobId, level, slots } = snapshot;
  const trade = tradeOf(jobId);
  if (trade) return tradeView(snapshot, trade, sourceOf, ignored, outdatedFrom, openKey);
  const job = jobOf(jobId);
  if (!job) return message('limited jobs are not covered');
  if (level < firstLevel(jobId)) return message(`level ${firstLevel(jobId)} and up only`);
  if (level > MAX_LEVEL) return message(`no data past level ${MAX_LEVEL} yet`);

  const best = bestSet(level, jobId);
  const ids = withoutWorn(ignored.ids, snapshot);
  const goal = bestSet(level, jobId, ids);
  const seen = wornInstead(goal.pieces, snapshot);
  const estimates = estimateWorn(snapshot, seen);
  const weapon = slots.weapon ? statsOf(slots.weapon) : estimates?.[0] ?? best.stats;
  const { weaponDamage } = weapon;
  const stats = { ...NO_STATS, ...snapshot.stats, weaponDamage };
  const rows = ratedRows(goal.pieces, seen, estimates, stats, snapshot, ids);
  // The search settles for a set that is all but the best, so a set without ignored pieces can come out a hair ahead.
  const hasIgnoredGoal = goal.pieces.some((piece) => ids.has(piece.item.id));
  return {
    value: `${Math.round((scoreOf(stats, level, jobId) / scoreOf(best.stats, level, jobId)) * 100)}%`,
    detail: `of level ${level} BiS${meldText(goal, snapshot)}`,
    note: noteText(snapshot, rows, outdatedFrom),
    stats: statNames(job).map(([key, name]) => ({ name, yours: stats[key], best: best.stats[key] })),
    pieces: listed(rows, sourceOf, ignored.show),
    ignored: ignoredText(rows, ignored.show, hasIgnoredGoal ? undefined : Math.max(0, gainOver(goal.stats, best.stats, snapshot))),
    others: othersOf(rows.find((row) => row.key === openKey), sourceOf),
    melds: meldRows(goal, seen, job),
  };
}
