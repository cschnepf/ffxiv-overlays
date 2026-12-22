import type { LogEvent, PlayerStats } from '@ffxiv/core';
import { type GearSets, hasKnownSet, type Swaps, wornFromSets } from './gear-sets';
import { findItem, itemsFor, type Piece, type Slot, statsOf } from './items';
import { isMagic, jobIdOf, jobOf } from './jobs';
import { type GearStats, SUBSTATS } from './stats';

export type WornSlot = Exclude<Slot, 'ring'> | 'ring1' | 'ring2';
export type Slots = Partial<Record<WornSlot, Piece>>;
export type CharacterStats = Omit<GearStats, 'weaponDamage'>;

export interface Swap {
  from: Piece;
  to: Piece;
  inferred: boolean;
}

export interface GearSnapshot {
  jobId: number;
  level: number;
  synced: boolean;
  stats: CharacterStats;
  slots: Slots;
  lastSwap: Swap | null;
  gearSet: 'none' | 'matched' | 'outdated';
  unlisted: WornSlot[];
}

interface JobGear {
  level: number | null;
  stats: CharacterStats | null;
  slots: Slots;
}

export type SavedGear = Record<string, { level: number | null; stats: CharacterStats | null; slots: Record<string, { name: string; hq: boolean }> }>;

// Item names in chat carry a link glyph in front and, for high quality, a second glyph behind.
const ITEM_LINE = /^\uE0BB(.+?)\s*(\uE03C)?\s*(equipped|unequipped)\.$/;
const WHOLE_SET_LINE = /^[^\uE0BB].* equipped(\.|, but )/;
const SETTLE_SEC = 3;
const ROUNDING = 2;
const WEAKNESS_RATIO = 0.85;

export const slotOf = (worn: WornSlot): Slot => (worn === 'ring1' || worn === 'ring2' ? 'ring' : worn);

function toStats(s: PlayerStats, jobId: number): CharacterStats {
  const job = jobOf(jobId);
  return {
    main: s[job?.main ?? 'strength'], directHit: s.directHit, criticalHit: s.criticalHit, determination: s.determination,
    speed: isMagic(job) ? s.spellSpeed : s.skillSpeed, tenacity: s.tenacity, piety: s.piety,
  };
}
const sameGear = (a: CharacterStats, b: CharacterStats) => SUBSTATS.every((stat) => Math.abs(a[stat] - b[stat]) <= ROUNDING);

// A party raises main stat and Weakness lowers it; the gear is the lowest value seen that is not a Weakness-sized drop.
function withoutBuffs(next: CharacterStats, previous: CharacterStats | null, buffedMain: number | null): CharacterStats {
  if (!previous) return next;
  // New gear in a duty comes with the party's bonus, which the last stats with the old gear show.
  if (!sameGear(next, previous)) return buffedMain === null ? next : { ...next, main: Math.round((next.main * previous.main) / buffedMain) };
  const isGear = next.main < previous.main && next.main >= previous.main * WEAKNESS_RATIO;
  return { ...next, main: isGear ? next.main : previous.main };
}

const qualities = (slot: Slot, level: number, jobId: number): Piece[] =>
  itemsFor(slot, level, jobId).flatMap((item) => (item.hq ? [{ item, hq: true }, { item, hq: false }] : [{ item, hq: false }]));

const explains = (from: Piece, to: Piece, before: CharacterStats, after: CharacterStats) => {
  const [off, on] = [statsOf(from), statsOf(to)];
  return (['main', ...SUBSTATS] as const).every((stat) => on[stat] - off[stat] === after[stat] - before[stat]);
};

const onlyOne = <T>(matches: T[]): T | null => (matches.length === 1 ? matches[0]! : null);

export class GearTracker {
  private jobs = new Map<number, JobGear>();
  private jobId: number | null = null;
  private inDuty = false;
  // Only gear stats unchanged since before the duty show that it does not sync.
  private dutyIsUnsynced = false;
  private mainInDuty: number | null = null;
  private belowLevel = false;
  private pending: CharacterStats | null = null;
  private lastSwap: GearSnapshot['lastSwap'] = null;
  private named: { worn: WornSlot; from: Piece | undefined; to: Piece }[] = [];
  private removed: Piece | null = null;
  private settledStats: CharacterStats | null = null;
  private changedAt = -Infinity;
  private wholeSetChanged = false;

  private gearSets: GearSets = { current: 0, sets: [] };
  private swapsSinceSet: Swaps = {};
  private saved: SavedGear;

  constructor(saved: SavedGear = {}) {
    this.saved = saved;
  }

  handle(event: LogEvent) {
    if (event.t > this.changedAt + SETTLE_SEC) this.settle();
    if (event.type === 'contentFinder') {
      this.inDuty = event.inContentFinder;
      this.dutyIsUnsynced = false;
      this.mainInDuty = null;
    } else if (event.type === 'playerStats') this.onStats(event.t, event.jobId, event.stats);
    else if (event.type === 'systemMessage') this.onMessage(event.t, event.text);
  }

  setJob(jobId: number, level: number) {
    const id = jobIdOf(jobId);
    if (id !== this.jobId) this.switchTo(id);
    this.setLevel(id, level);
  }

  setGearSets(gearSets: GearSets) {
    const own = ({ sets }: GearSets) => JSON.stringify(sets.filter((set) => set.jobId === this.jobId));
    if (own(gearSets) !== own(this.gearSets)) this.swapsSinceSet = {};
    this.gearSets = gearSets;
  }

  setLevel(jobId: number, level: number) {
    const id = jobIdOf(jobId);
    if (id !== this.jobId) return;
    const job = this.job(id);
    this.belowLevel = job.level !== null && level < job.level;
    if (this.isSynced) return;
    job.level = level;
    if (this.pending) {
      job.stats = withoutBuffs(this.pending, job.stats, this.mainInDuty);
      if (this.inDuty) this.mainInDuty = this.pending.main;
    }
    this.pending = null;
  }

  snapshot(): GearSnapshot | null {
    if (this.jobId === null) return null;
    const { level, stats, slots } = this.job(this.jobId);
    if (level === null || !stats) return null;
    const { jobId, lastSwap } = this;
    const worn = wornFromSets(this.gearSets, { jobId, level, stats, slots: this.swapsSinceSet });
    return {
      jobId, level, stats, lastSwap, synced: this.isSynced,
      gearSet: worn ? 'matched' : hasKnownSet(this.gearSets, jobId) ? 'outdated' : 'none', slots: worn?.slots ?? { ...slots }, unlisted: worn?.unlisted ?? [],
    };
  }

  save(): SavedGear {
    const seen = Object.fromEntries([...this.jobs].map(([jobId, { level, stats, slots }]) => [
      jobId,
      { level, stats, slots: Object.fromEntries(Object.entries(slots).map(([slot, { item, hq }]) => [slot, { name: item.logName, hq }])) },
    ]));
    return { ...this.saved, ...seen };
  }

  private get isSynced() {
    return (this.inDuty && !this.dutyIsUnsynced) || this.belowLevel;
  }

  private job(jobId: number): JobGear {
    let job = this.jobs.get(jobId);
    if (!job) this.jobs.set(jobId, (job = this.restore(jobId)));
    return job;
  }

  // Waits until the job is played, because its gear list is only loaded then.
  private restore(jobId: number): JobGear {
    const { level, stats, slots } = this.saved[jobId] ?? { level: null, stats: null, slots: {} };
    const known: Slots = {};
    for (const [slot, { name, hq }] of Object.entries(slots)) {
      const item = findItem(name, jobId);
      if (item) known[slot as WornSlot] = { item, hq };
    }
    return { level, stats: stats && 'speed' in stats ? stats : null, slots: known };
  }

  private switchTo(jobId: number) {
    this.jobId = jobId;
    this.dutyIsUnsynced = false;
    this.mainInDuty = null;
    this.swapsSinceSet = {};
    this.lastSwap = null;
    this.named = [];
    this.settledStats = this.job(jobId).stats;
    // Gear may have changed while this job, or the overlay, was away.
    this.wholeSetChanged = true;
  }

  private onStats(t: number, jobId: number, stats: PlayerStats) {
    const id = jobIdOf(jobId);
    if (id !== this.jobId) this.switchTo(id);
    this.changedAt = t;
    const next = toStats(stats, id);
    const known = this.job(id).stats;
    if (this.inDuty && known && sameGear(next, known)) this.dutyIsUnsynced = true;
    this.pending = this.inDuty && !this.dutyIsUnsynced ? null : next;
  }

  private onMessage(t: number, text: string) {
    const [, name, hqGlyph, verb] = ITEM_LINE.exec(text) ?? [];
    if (name) {
      this.changedAt = t;
      if (verb === 'equipped') this.equip(name, hqGlyph !== undefined);
      else this.unequip(name, hqGlyph !== undefined);
    } else if (WHOLE_SET_LINE.test(text)) {
      this.changedAt = t;
      this.wholeSetChanged = true;
      this.swapsSinceSet = {};
    }
  }

  // Set changes name no items, and their stats can arrive on either side of the message, so compare once both are in.
  private settle() {
    if (this.jobId === null || this.changedAt === -Infinity) return;
    const job = this.job(this.jobId);
    this.removed = null;
    this.changedAt = -Infinity;
    // Synced stats say nothing about the gear, so keep the question open until the duty ends.
    if (this.isSynced) return;
    if (job.stats && job.level !== null && this.settledStats && !sameGear(job.stats, this.settledStats)) {
      this.explain(this.jobId, job.slots, job.level, this.settledStats, job.stats);
    }
    this.settledStats = job.stats;
    this.wholeSetChanged = false;
    this.named = [];
  }

  private explain(jobId: number, slots: Slots, level: number, before: CharacterStats, after: CharacterStats) {
    const [swap] = this.named;
    if (!swap) {
      if (this.wholeSetChanged) this.explainSetChange(jobId, slots, level, before, after);
      return;
    }
    const candidates = swap.from ? [swap.from] : qualities(swap.to.item.slot, level, jobId);
    const from = this.named.length === 1 ? onlyOne(candidates.filter((piece) => explains(piece, swap.to, before, after))) : null;
    if (from) this.lastSwap = { from, to: swap.to, inferred: !swap.from };
    else if (this.wholeSetChanged) {
      const seen = new Set(this.named.map(({ worn }) => worn));
      for (const worn of Object.keys(slots) as WornSlot[]) if (!seen.has(worn)) delete slots[worn];
    }
  }

  private explainSetChange(jobId: number, slots: Slots, level: number, before: CharacterStats, after: CharacterStats) {
    const change = onlyOne((Object.entries(slots) as [WornSlot, Piece][]).flatMap(([worn, from]) =>
      qualities(slotOf(worn), level, jobId).filter((to) => explains(from, to, before, after)).map((to) => ({ worn, from, to }))));
    this.lastSwap = change && { from: change.from, to: change.to, inferred: true };
    if (change) slots[change.worn] = change.to;
    else for (const worn of Object.keys(slots) as WornSlot[]) delete slots[worn];
  }

  private find(name: string) {
    return this.jobId === null ? undefined : findItem(name, this.jobId);
  }

  private unequip(name: string, hq: boolean) {
    const item = this.find(name);
    this.lastSwap = null;
    this.removed = item ? { item, hq } : null;
    if (this.jobId === null || !item) return;
    const { slots } = this.job(this.jobId);
    if (item.slot !== 'ring') delete slots[item.slot];
    else if (slots.ring2?.item === item) delete slots.ring2;
    else if (slots.ring1?.item === item) delete slots.ring1;
  }

  private slotWearing({ item }: Piece): WornSlot {
    if (item.slot !== 'ring') return item.slot;
    return this.snapshot()?.slots.ring2?.item === item ? 'ring2' : 'ring1';
  }

  private equip(name: string, hq: boolean) {
    const item = this.find(name);
    const removed = this.removed;
    this.removed = null;
    this.lastSwap = null;
    if (!item && removed) this.swapsSinceSet[this.slotWearing(removed)] = null;
    if (this.jobId === null || !item) return;
    const { slots } = this.job(this.jobId);
    const to = { item, hq };
    const from = removed?.item.slot === item.slot ? removed : item.slot === 'ring' ? undefined : slots[item.slot];
    const worn: WornSlot = item.slot !== 'ring' ? item.slot : slots.ring1 && !slots.ring2 ? 'ring2' : 'ring1';
    slots[worn] = to;
    this.swapsSinceSet[worn] = to;
    this.named.push({ worn, from, to });
    if (from) this.lastSwap = { from, to, inferred: false };
  }
}
