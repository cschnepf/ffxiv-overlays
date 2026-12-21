import mnkItems from '../data/mnk.json';
import { type GearStats, NO_STATS } from './stats';

export type Slot = 'weapon' | 'head' | 'body' | 'hands' | 'legs' | 'feet' | 'ears' | 'neck' | 'wrists' | 'ring';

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

const items = mnkItems as Item[];
const byLogName = new Map(items.map((item) => [item.logName, item]));

export const findItem = (logName: string) => byLogName.get(logName.toLowerCase());
export const itemsFor = (slot: Slot, level: number) => items.filter((item) => item.slot === slot && item.level <= level);
export const statsOf = ({ item, hq }: Piece): GearStats => ({ ...NO_STATS, ...((hq && item.hq) || item.stats) });
export const bestQuality = (item: Item): Piece => ({ item, hq: item.hq !== undefined });
export const labelOf = ({ item, hq }: Piece) => (hq ? `${item.name} HQ` : item.name);
