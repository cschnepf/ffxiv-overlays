import { baseStats, supportsLevel } from './formulas';
import { bestQuality, findItemById, itemsFor, type Piece, statsOf } from './items';
import { jobOf, tradeOf } from './jobs';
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

// Null: something that is not in the gear list went on.
export type Swaps = Partial<Record<WornSlot, Piece | null>>;

interface Character {
  jobId: number;
  level: number;
  stats: CharacterStats;
  slots: Swaps;
}

const ORDER: (WornSlot | null)[] = ['weapon', 'shield', 'head', 'body', 'hands', null, 'legs', 'feet', 'ears', 'neck', 'wrists', 'ring1', 'ring2'];
const HQ = 1_000_000;
// Races start with slightly different attributes.
const TOLERANCE = 3;
const PARTY_BONUSES = [0, 0.01, 0.02, 0.03, 0.04, 0.05];

const pieces = (slots: Slots) => Object.values(slots) as Piece[];
const defined = <T extends object>(slots: T) => Object.fromEntries(Object.entries(slots).filter(([, piece]) => piece)) as Slots;

export const unexplained = ({ jobId, level, stats }: Omit<Character, 'slots'>, slots: Slots): GearStats =>
  addStats({ ...NO_STATS, ...stats }, NO_STATS, pieces(slots).reduce((sum, piece) => addStats(sum, statsOf(piece)), baseStats(level, jobId)));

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

function withSwaps({ slots, unlisted }: Worn, swaps: Swaps): Worn {
  const replaced = (Object.keys(swaps) as WornSlot[]).filter((slot) => swaps[slot] === null);
  return { slots: defined({ ...slots, ...swaps }), unlisted: [...unlisted.filter((slot) => !(slot in swaps)), ...replaced] };
}

function isPlausible({ slots, unlisted }: Worn, left: GearStats, { jobId, level, stats }: Character): boolean {
  if (!slots.weapon) return false;
  const mostMain = (slot: WornSlot) => Math.max(0, ...itemsFor(slotOf(slot), level, jobId).map((item) => statsOf(bestQuality(item)).main));
  const roomInUnlisted = unlisted.reduce((sum, slot) => sum + mostMain(slot), 0);
  const gearMain = stats.main - left.main;
  // Melds and food never add main stat, so what is left has to be a party bonus or an unlisted piece.
  const fitsMain = PARTY_BONUSES.some((bonus) => {
    const extra = left.main - gearMain * bonus;
    return extra >= -TOLERANCE && extra <= roomInUnlisted + TOLERANCE;
  });
  return fitsMain && SUBSTATS.every((stat) => left[stat] >= -TOLERANCE);
}

function bestFit(options: Worn[], character: Character): Worn | undefined {
  const left = (worn: Worn) => unexplained(character, worn.slots);
  const total = (worn: Worn) => (['main', ...SUBSTATS] as const).reduce((sum, stat) => sum + Math.abs(left(worn)[stat]), 0);
  return options.filter((worn) => isPlausible(worn, left(worn), character)).sort((a, b) => total(a) - total(b))[0];
}

// The game never logs crafting or gathering stats, so there is nothing to check these sets against.
function wornOnTrade(own: GearSets['sets'], current: number, { jobId, slots }: Character): Worn | null {
  const set = own.find(({ index }) => index === current) ?? own[0];
  return set ? withSwaps(read(set.items, jobId), slots) : null;
}

// A saved set can be out of date, so it only counts when its pieces add up to the stats the game reports.
export function wornFromSets({ current, sets }: GearSets, character: Character): Worn | null {
  const { jobId, level, slots: swaps } = character;
  const own = sets.filter((set) => set.jobId === jobId);
  if (tradeOf(jobId)) return wornOnTrade(own, current, character);
  if (!jobOf(jobId) || !supportsLevel(level)) return null;
  const { ring1, ring2, ...others } = swaps;
  // The log does not say which finger a ring goes on.
  const otherFinger = ring1 === null || ring2 === null ? swaps : { ...others, ...(ring2 && { ring1: ring2 }), ...(ring1 && { ring2: ring1 }) };
  const fit = (candidates: typeof own) => {
    const saved = candidates.map(({ items }) => read(items, jobId));
    return bestFit(saved.flatMap((worn) => [withSwaps(worn, swaps), withSwaps(worn, otherFinger)]), character) ?? bestFit(saved, character);
  };
  return fit(own.filter((set) => set.index === current)) ?? fit(own) ?? null;
}

export const hasKnownSet = ({ sets }: GearSets, jobId: number) =>
  sets.some((set) => set.jobId === jobId && read(set.items, jobId).slots.weapon !== undefined);
