import { type GearStats, NO_STATS } from './stats';

export type Slot = 'weapon' | 'shield' | 'head' | 'body' | 'hands' | 'legs' | 'feet' | 'ears' | 'neck' | 'wrists' | 'ring';

export const SLOTS: Slot[] = ['weapon', 'shield', 'head', 'body', 'hands', 'legs', 'feet', 'ears', 'neck', 'wrists', 'ring', 'ring'];

export interface Item {
  id: number;
  name: string;
  logName: string;
  slot: Slot;
  level: number;
  itemLevel: number;
  melds: number;
  unique?: boolean;
  tradable?: boolean;
  stats: Partial<GearStats>;
  hq?: Partial<GearStats>;
}

export interface Piece {
  item: Item;
  hq: boolean;
}

const gear = new Map<number, { items: Item[]; byLogName: Map<string, Item>; byId: Map<number, Item> }>();

export const hasGear = (jobId: number) => gear.has(jobId);
// Set once per job: worn pieces and best sets hold on to these items.
export const setGear = (jobId: number, items: Item[]) =>
  void gear.set(jobId, {
    items, byLogName: new Map(items.map((item) => [item.logName, item])), byId: new Map(items.map((item) => [item.id, item])),
  });

export const findItem = (logName: string, jobId: number) => gear.get(jobId)?.byLogName.get(logName.toLowerCase());
export const findItemById = (id: number, jobId: number) => gear.get(jobId)?.byId.get(id);
export const itemsFor = (slot: Slot, level: number, jobId: number) =>
  (gear.get(jobId)?.items ?? []).filter((item) => item.slot === slot && item.level <= level);
export const statsOf = ({ item, hq }: Piece): GearStats => ({ ...NO_STATS, ...((hq && item.hq) || item.stats) });
export const bestQuality = (item: Item): Piece => ({ item, hq: item.hq !== undefined });
export const labelOf = ({ item, hq }: Piece) => (hq ? `${item.name} HQ` : item.name);
