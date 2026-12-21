import type { Item } from './items';
import type { Status } from './loader';
import { getJson } from './web';

export interface Source {
  crafters?: string[];
  duties?: { name: string; level: number }[];
  currencies?: string[];
  vendor?: boolean;
}

interface GarlandDoc {
  item: { craft?: { job: number }[]; instances?: number[]; tradeShops?: { listings: { currency: { id: string | number }[] }[] }[]; vendors?: unknown[] };
  partials?: { type: string; id: string | number; obj: { n: string; min_lvl?: number } }[];
}

const CRAFTERS: Record<number, string> = { 8: 'CRP', 9: 'BSM', 10: 'ARM', 11: 'GSM', 12: 'LTW', 13: 'WVR', 14: 'ALC', 15: 'CUL' };
const MAX_CURRENCIES = 2;

export function parseSource({ item, partials = [] }: GarlandDoc): Source {
  const find = (type: string, wanted: unknown) => partials.find((p) => p.type === type && String(p.id) === String(wanted))?.obj;
  const crafters = [...new Set((item.craft ?? []).flatMap(({ job }) => CRAFTERS[job] ?? []))];
  const duties = (item.instances ?? []).flatMap((id) => {
    const duty = find('instance', id);
    return duty ? [{ name: duty.n, level: duty.min_lvl ?? 0 }] : [];
  });
  const paidWith = (item.tradeShops ?? []).flatMap((shop) => shop.listings.flatMap((listing) => listing.currency));
  const currencies = [...new Set(paidWith.flatMap(({ id }) => find('item', id)?.n ?? []))];
  return {
    ...(crafters.length > 0 && { crafters }), ...(duties.length > 0 && { duties }),
    ...(currencies.length > 0 && { currencies }), ...(item.vendors?.length && { vendor: true }),
  };
}

export const fetchSource = async (itemId: string, signal: AbortSignal): Promise<Source> =>
  parseSource(await getJson(`https://www.garlandtools.org/db/doc/item/en/3/${itemId}.json`, signal));

export function sourceText(item: Item, status: Status<Source>): string {
  if (status.state === 'loading') return 'finding where to get it…';
  const { crafters, duties, currencies, vendor } = status.state === 'ready' ? status.value : {};
  const ways = [
    crafters && `craft ${crafters.join('/')}`,
    duties && duties.map(({ name, level }) => `${name} (${level})`).join(' / '),
    item.tradable && 'market',
  ].filter(Boolean);
  if (ways.length) return ways.join(' / ');
  if (currencies) return `exchange ${currencies.slice(0, MAX_CURRENCIES).join(' / ')}`;
  if (vendor) return 'NPC shop';
  return status.state === 'failed' ? "couldn't look up where to get it" : 'source unknown';
}
