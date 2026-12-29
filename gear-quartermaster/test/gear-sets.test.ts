import { describe, expect, it } from 'vitest';
import { baseStats } from '../src/formulas';
import { type GearSets, type Swaps, wornFromSets } from '../src/gear-sets';
import { bestSet } from '../src/best';
import { type Piece, statsOf } from '../src/items';
import { addStats, type GearStats } from '../src/stats';
import type { Slots, WornSlot } from '../src/tracker';
import { claws, jamadhars, JOBS, piece } from './gear';

const { MNK, PLD, WAR } = JOBS;
const BLUE_MAGE = 36;
const LEVEL = 56;
const HQ = 1_000_000;
const ORDER = ['weapon', 'shield', 'head', 'body', 'hands', 'waist', 'legs', 'feet', 'ears', 'neck', 'wrists', 'ring1', 'ring2'];
const UNLISTED_ID = 52439;

const best: Slots = {};
for (const piece of bestSet(LEVEL, MNK).pieces) {
  const { slot } = piece.item;
  best[slot === 'ring' ? (best.ring1 ? 'ring2' : 'ring1') : slot] = piece;
}
const worn: Slots = { ...best, weapon: claws };

const idOf = (piece?: Piece) => (piece ? piece.item.id + (piece.hq ? HQ : 0) : 0);
const saved = (slots: Slots, over: Partial<Record<WornSlot, number>> = {}, jobId = MNK) =>
  ({ jobId, items: ORDER.map((slot) => over[slot as WornSlot] ?? idOf(slots[slot as WornSlot])) });
const sets = (...all: ReturnType<typeof saved>[]): GearSets => ({ current: 0, sets: all.map((set, index) => ({ index, ...set })) });
const totalOf = (slots: Slots): GearStats => Object.values(slots).reduce((sum, piece) => addStats(sum, statsOf(piece)), baseStats(LEVEL, MNK));
const wearing = (stats: GearStats, slots: Swaps = {}) => ({ jobId: MNK, level: LEVEL, stats, slots });

describe('wornFromSets', () => {
  it('names every piece when the saved set adds up to your stats', () => {
    expect(wornFromSets(sets(saved(worn)), wearing(totalOf(worn)))).toEqual({ slots: worn, unlisted: [] });
  });

  it('allows for melds, food and a party bonus', () => {
    const stats = totalOf(worn);
    const buffed = { ...stats, main: Math.floor(stats.main * 1.05), criticalHit: stats.criticalHit + 60 };
    expect(wornFromSets(sets(saved(worn)), wearing(buffed))?.slots).toEqual(worn);
  });

  it('rejects a saved set that is better than your stats', () => {
    expect(wornFromSets(sets(saved(best)), wearing(totalOf(worn)))).toBeNull();
  });

  it('rejects a saved set that one better piece has replaced', () => {
    const { pieces, stats } = bestSet(100, PLD);
    const items = ORDER.map((slot) => idOf(slot === 'ring2' ? pieces.at(-1) : pieces.find(({ item }) => slot.startsWith(item.slot))));
    const wornAt = (main: number) => wornFromSets({ current: 0, sets: [{ index: 0, jobId: PLD, items }] }, { jobId: PLD, level: 100, stats: { ...stats, main }, slots: {} });
    const { main } = stats;
    expect(wornAt(main)).not.toBeNull();
    expect(wornAt(Math.floor(main * 1.03))).not.toBeNull();
    expect(wornAt(main + 20)).toBeNull();
  });

  it('rejects a saved set that is far behind your stats', () => {
    const stats = totalOf(worn);
    expect(wornFromSets(sets(saved(worn)), wearing({ ...stats, main: stats.main * 1.2 }))).toBeNull();
  });

  it('adds pieces swapped by hand since the set was saved', () => {
    const now = { ...worn, weapon: jamadhars };
    expect(wornFromSets(sets(saved(worn)), wearing(totalOf(now), { weapon: jamadhars }))?.slots.weapon).toEqual(jamadhars);
  });

  it('believes a hand swap over the saved piece when melds blur the stats', () => {
    const now = { ...worn, ring1: piece('orthodox ring of slaying') };
    const old = { ...worn, ring1: piece('mormorion ring of slaying', true) };
    const total = totalOf(now);
    const melded = { ...total, main: totalOf(old).main, criticalHit: total.criticalHit + 60, determination: total.determination + 60, directHit: total.directHit + 60, speed: total.speed + 60 };
    const swap = { ring1: now.ring1 };
    expect(wornFromSets(sets(saved(old)), wearing(melded, swap))?.slots).toEqual(now);
  });

  it('does not know the stats of an unlisted piece swapped by hand', () => {
    const { ears: _, ...others } = worn;
    expect(wornFromSets(sets(saved(worn)), wearing(totalOf(worn), { ears: null }))).toEqual({ slots: others, unlisted: ['ears'] });
  });

  it('ignores hand swaps from before the set was put on', () => {
    expect(wornFromSets(sets(saved(worn)), wearing(totalOf(worn), { weapon: jamadhars }))?.slots.weapon).toEqual(claws);
  });

  it('finds which finger a ring swapped by hand went on', () => {
    const [kept, old, added] = [piece('opal ring of slaying', true), piece('mormorion ring of slaying', true), piece('orthodox ring of slaying')];
    const now = { ...worn, ring1: kept, ring2: added };
    const result = wornFromSets(sets(saved({ ...worn, ring1: kept, ring2: old })), wearing(totalOf(now), { ring1: added }));
    expect(result?.slots).toEqual(now);
  });

  it('lists pieces it has no stats for', () => {
    const { ears: _, ...others } = worn;
    expect(wornFromSets(sets(saved(worn, { ears: UNLISTED_ID })), wearing(totalOf(worn)))).toEqual({ slots: others, unlisted: ['ears'] });
  });

  it('rejects a set whose missing stats are too many for the piece it does not know', () => {
    const { ears: _, ...others } = worn;
    const stats = { ...totalOf(worn), main: totalOf(others).main + statsOf(claws).main + 30 };
    expect(wornFromSets(sets(saved(worn, { ears: UNLISTED_ID })), wearing(stats))).toBeNull();
  });

  it('needs to know the weapon, since the stats do not show its damage', () => {
    expect(wornFromSets(sets(saved(worn, { weapon: UNLISTED_ID })), wearing(totalOf(worn)))).toBeNull();
  });

  it('uses the set you have on when a job has several', () => {
    const both = { ...sets(saved(best), saved(worn)), current: 1 };
    expect(wornFromSets(both, wearing(totalOf(worn)))?.slots.weapon).toEqual(claws);
  });

  it('tries the other sets of the job when the one you have on does not fit', () => {
    expect(wornFromSets(sets(saved(best), saved(worn)), wearing(totalOf(worn)))?.slots.weapon).toEqual(claws);
  });

  it('finds nothing for jobs that are not covered', () => {
    expect(wornFromSets(sets(saved({}, {}, BLUE_MAGE)), { ...wearing(totalOf(worn)), jobId: BLUE_MAGE })).toBeNull();
  });

  it('tries every set of the job when the one you have on is for another job', () => {
    const all = sets(saved({}, {}, WAR), saved(best), saved(worn));
    expect(wornFromSets(all, wearing(totalOf(worn)))?.slots.weapon).toEqual(claws);
  });

  it('finds nothing for a job without a saved set', () => {
    expect(wornFromSets(sets(saved({}, {}, WAR)), wearing(totalOf(worn)))).toBeNull();
  });
});
