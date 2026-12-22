import { baseStats, supportsLevel } from './formulas';
import { bestQuality, findItemById, itemsFor, type Piece, statsOf } from './items';
import { addStats, type GearStats, NO_STATS, SUBSTATS } from './stats';
import { type CharacterStats, slotOf, type Slots, type WornSlot } from './tracker';

export interface GearSets {
  current: number;
  sets: { index: number; jobId: number; items: number[] }[];
}

export interface Worn {
  slots: Slots;
  // Worn, but not in the gear list: its stats are whatever the other pieces leave over.
  unlisted: WornSlot[];
}

interface Character {
  jobId: number;
  level: number;
  stats: CharacterStats;
  slots: Slots;
}

const ORDER: (WornSlot | null)[] = ['weapon', 'shield', 'head', 'body', 'hands', null, 'legs', 'feet', 'ears', 'neck', 'wrists', 'ring1', 'ring2'];
const HQ = 1_000_000;
// Races start with slightly different attributes.
const TOLERANCE = 3;
const PARTY_BONUS = 0.05;

const pieces = (slots: Slots) => Object.values(slots) as Piece[];
const defined = (slots: Slots) => Object.fromEntries(Object.entries(slots).filter(([, piece]) => piece)) as Slots;

export const unexplained = ({ jobId, level, stats }: Omit<Character, 'slots'>, slots: Slots): GearStats =>
  addStats({ ...stats, weaponDamage: 0 }, NO_STATS, pieces(slots).reduce((sum, piece) => addStats(sum, statsOf(piece)), baseStats(level, jobId)));

function read(items: number[], jobId: number): Worn {
  const worn: Worn = { slots: {}, unlisted: [] };
  ORDER.forEach((slot, i) => {
    const id = items[i];
    if (!slot || !id) return;
    const item = findItemById(id % HQ, jobId);
    if (item) worn.slots[slot] = { item, hq: id > HQ };
    else worn.unlisted.push(slot);
  });
  return worn;
}

function withSwaps({ slots, unlisted }: Worn, swaps: Slots): Worn {
  return { slots: { ...slots, ...swaps }, unlisted: unlisted.filter((slot) => !swaps[slot]) };
}

function isPlausible({ slots, unlisted }: Worn, left: GearStats, { jobId, level, stats }: Character): boolean {
  if (!slots.weapon) return false;
  const mostMain = (slot: WornSlot) => Math.max(0, ...itemsFor(slotOf(slot), level, jobId).map((item) => statsOf(bestQuality(item)).main));
  const roomInUnlisted = unlisted.reduce((sum, slot) => sum + mostMain(slot), 0);
  // Melds and food only ever add to the other stats.
  return left.main <= stats.main * PARTY_BONUS + TOLERANCE + roomInUnlisted && (['main', ...SUBSTATS] as const).every((stat) => left[stat] >= -TOLERANCE);
}

// A saved set can be out of date, so it only counts when its pieces add up to the stats the game reports.
export function wornFromSets({ current, sets }: GearSets, character: Character): Worn | null {
  const { jobId, level, slots: swaps } = character;
  if (!supportsLevel(level)) return null;
  const own = sets.filter((set) => set.jobId === jobId);
  const on = own.filter((set) => set.index === current);

  let best: Worn | null = null;
  let leastLeft = Infinity;
  for (const { items } of on.length > 0 ? on : own) {
    const saved = read(items, jobId);
    // The log does not say which finger a ring goes on.
    const otherFinger = { ...swaps, ring1: swaps.ring2 ?? saved.slots.ring1, ring2: swaps.ring1 ?? saved.slots.ring2 };
    for (const worn of [saved, withSwaps(saved, swaps), withSwaps(saved, defined(otherFinger))]) {
      const left = unexplained(character, worn.slots);
      const total = (['main', ...SUBSTATS] as const).reduce((sum, stat) => sum + Math.abs(left[stat]), 0);
      if (total < leastLeft && isPlausible(worn, left, character)) [best, leastLeft] = [worn, total];
    }
  }
  return best;
}
