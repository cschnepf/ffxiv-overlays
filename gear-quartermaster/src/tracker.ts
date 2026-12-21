import type { LogEvent, PlayerStats } from '@ffxiv/core';
import { findItem, type Piece, type Slot } from './items';
import { type GearStats, SUBSTATS } from './stats';

export type WornSlot = Exclude<Slot, 'ring'> | 'ring1' | 'ring2';
export type Slots = Partial<Record<WornSlot, Piece>>;
export type CharacterStats = Omit<GearStats, 'weaponDamage'>;

export interface GearSnapshot {
  jobId: number;
  level: number;
  synced: boolean;
  stats: CharacterStats;
  slots: Slots;
  lastSwap: { from: Piece; to: Piece } | null;
}

interface JobGear {
  level: number | null;
  stats: CharacterStats | null;
  slots: Slots;
}

export type SavedGear = Record<string, { level: number | null; stats: CharacterStats | null; slots: Record<string, { name: string; hq: boolean }> }>;

const JOB_OF_CLASS: Record<number, number> = { 2: 20 };
// Item names in chat carry a link glyph in front and, for high quality, a second glyph behind.
const ITEM_LINE = /^\uE0BB(.+?)\s*(\uE03C)?\s*(equipped|unequipped)\.$/;
const WHOLE_SET_LINE = /^[^\uE0BB].* equipped(\.|, but )/;
const SETTLE_SEC = 3;
const ROUNDING = 2;
const WEAKNESS_RATIO = 0.85;

const toStats = (s: PlayerStats): CharacterStats => ({
  main: s.strength, directHit: s.directHit, criticalHit: s.criticalHit, determination: s.determination, skillSpeed: s.skillSpeed,
});
const sameGear = (a: CharacterStats, b: CharacterStats) => SUBSTATS.every((stat) => Math.abs(a[stat] - b[stat]) <= ROUNDING);

// A party raises main stat and Weakness lowers it; the gear is the lowest value seen that is not a Weakness-sized drop.
function withoutBuffs(next: CharacterStats, previous: CharacterStats | null): CharacterStats {
  if (!previous || !sameGear(next, previous)) return next;
  const isGear = next.main < previous.main && next.main >= previous.main * WEAKNESS_RATIO;
  return { ...next, main: isGear ? next.main : previous.main };
}

export class GearTracker {
  private jobs = new Map<number, JobGear>();
  private jobId: number | null = null;
  private inDuty = false;
  private belowLevel = false;
  private pending: CharacterStats | null = null;
  private lastSwap: GearSnapshot['lastSwap'] = null;
  private removed: Piece | null = null;
  private settledStats: CharacterStats | null = null;
  private changedAt = -Infinity;
  private wholeSetChanged = false;

  constructor(saved: SavedGear = {}) {
    for (const [jobId, { level, stats, slots }] of Object.entries(saved)) {
      const known: Slots = {};
      for (const [slot, { name, hq }] of Object.entries(slots)) {
        const item = findItem(name);
        if (item) known[slot as WornSlot] = { item, hq };
      }
      this.jobs.set(Number(jobId), { level, stats, slots: known });
    }
  }

  handle(event: LogEvent) {
    if (event.t > this.changedAt + SETTLE_SEC) this.settle();
    if (event.type === 'contentFinder') this.inDuty = event.inContentFinder;
    else if (event.type === 'playerStats') this.onStats(event.t, event.jobId, event.stats);
    else if (event.type === 'systemMessage') this.onMessage(event.t, event.text);
  }

  setLevel(jobId: number, level: number) {
    const id = JOB_OF_CLASS[jobId] ?? jobId;
    if (id !== this.jobId) return;
    const job = this.job(id);
    this.belowLevel = job.level !== null && level < job.level;
    if (this.inDuty || this.belowLevel) return;
    job.level = level;
    if (this.pending) job.stats = withoutBuffs(this.pending, job.stats);
    this.pending = null;
  }

  snapshot(): GearSnapshot | null {
    if (this.jobId === null) return null;
    const { level, stats, slots } = this.job(this.jobId);
    if (level === null || !stats) return null;
    return { jobId: this.jobId, level, stats, slots: { ...slots }, synced: this.inDuty || this.belowLevel, lastSwap: this.lastSwap };
  }

  save(): SavedGear {
    return Object.fromEntries([...this.jobs].map(([jobId, { level, stats, slots }]) => [
      jobId,
      { level, stats, slots: Object.fromEntries(Object.entries(slots).map(([slot, { item, hq }]) => [slot, { name: item.logName, hq }])) },
    ]));
  }

  private job(jobId: number): JobGear {
    let job = this.jobs.get(jobId);
    if (!job) this.jobs.set(jobId, (job = { level: null, stats: null, slots: {} }));
    return job;
  }

  private onStats(t: number, jobId: number, stats: PlayerStats) {
    const id = JOB_OF_CLASS[jobId] ?? jobId;
    if (id !== this.jobId) {
      this.jobId = id;
      this.lastSwap = null;
      this.settledStats = this.job(id).stats;
      // Gear may have changed while this job, or the overlay, was away.
      this.wholeSetChanged = true;
    }
    this.changedAt = t;
    this.pending = this.inDuty ? null : toStats(stats);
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
    }
  }

  // Set changes name no items, and their stats can arrive on either side of the message, so compare once both are in.
  private settle() {
    if (this.jobId === null || this.changedAt === -Infinity) return;
    const job = this.job(this.jobId);
    if (this.wholeSetChanged && job.stats && this.settledStats && !sameGear(job.stats, this.settledStats)) {
      job.slots = {};
      this.lastSwap = null;
    }
    this.settledStats = job.stats;
    this.wholeSetChanged = false;
    this.removed = null;
    this.changedAt = -Infinity;
  }

  private unequip(name: string, hq: boolean) {
    const item = findItem(name);
    this.lastSwap = null;
    this.removed = item ? { item, hq } : null;
    if (this.jobId === null || !item) return;
    const { slots } = this.job(this.jobId);
    if (item.slot !== 'ring') delete slots[item.slot];
    else if (slots.ring2?.item === item) delete slots.ring2;
    else if (slots.ring1?.item === item) delete slots.ring1;
  }

  private equip(name: string, hq: boolean) {
    const item = findItem(name);
    const from = this.removed;
    this.removed = null;
    this.lastSwap = null;
    if (this.jobId === null || !item) return;
    const { slots } = this.job(this.jobId);
    const to = { item, hq };
    if (item.slot !== 'ring') slots[item.slot] = to;
    else if (slots.ring1 && !slots.ring2) slots.ring2 = to;
    else slots.ring1 = to;
    if (from?.item.slot === item.slot) this.lastSwap = { from, to };
  }
}
