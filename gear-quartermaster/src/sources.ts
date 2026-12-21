import data from '../data/sources.json';
import type { Item } from './items';

interface Source {
  crafters?: string[];
  duties?: { name: string; level: number }[];
  currencies?: string[];
  vendor?: boolean;
}

const MAX_CURRENCIES = 2;
const sources = data as Record<string, Source>;

export function sourceText(item: Item): string {
  const { crafters, duties, currencies, vendor } = sources[item.id] ?? {};
  const ways = [
    crafters && `craft (${crafters.join('/')})`,
    duties && duties.map(({ name, level }) => `${name} (${level})`).join(' / '),
    item.tradable && 'market board',
  ].filter(Boolean);
  if (ways.length) return ways.join(' or ');
  if (currencies) return `exchange ${currencies.slice(0, MAX_CURRENCIES).join(' / ')}`;
  return vendor ? 'NPC shop' : '';
}
