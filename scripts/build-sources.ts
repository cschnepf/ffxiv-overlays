// Builds gear-quartermaster/data/sources.json from Garland Tools: where to get each best-in-slot piece.
import { writeFileSync } from 'node:fs';
import { bestSet } from '../gear-quartermaster/src/best';

const PARALLEL = 4;
const CRAFTERS: Record<number, string> = { 8: 'CRP', 9: 'BSM', 10: 'ARM', 11: 'GSM', 12: 'LTW', 13: 'WVR', 14: 'ALC', 15: 'CUL' };

type Partial = { type: string; id: string | number; obj: { n: string; min_lvl?: number } };

async function sourcesOf(id: number) {
  const res = await fetch(`https://www.garlandtools.org/db/doc/item/en/3/${id}.json`);
  if (!res.ok) throw new Error(`item ${id}: HTTP ${res.status}`);
  const { item, partials = [] } = (await res.json()) as { item: any; partials?: Partial[] };
  const find = (type: string, wanted: unknown) => partials.find((p) => p.type === type && String(p.id) === String(wanted))?.obj;
  const crafters = [...new Set((item.craft ?? []).map((c: any) => CRAFTERS[c.job]))];
  const duties = (item.instances ?? []).flatMap((duty: number) => {
    const found = find('instance', duty);
    return found ? [{ name: found.n, level: found.min_lvl ?? 0 }] : [];
  });
  const currencies = [...new Set((item.tradeShops ?? []).flatMap((shop: any) => shop.listings.flatMap((l: any) =>
    l.currency.map((c: any) => find('item', c.id)?.n)))
    .filter(Boolean))];
  return {
    ...(crafters.length && { crafters }), ...(duties.length && { duties }),
    ...(currencies.length && { currencies }), ...(item.vendors?.length && { vendor: true }),
  };
}

const ids = new Set<number>();
for (let level = 50; level <= 100; level++) for (const { item } of bestSet(level).pieces) ids.add(item.id);

const queue = [...ids];
const sources: Record<number, object> = {};
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let id = queue.pop(); id !== undefined; id = queue.pop()) sources[id] = await sourcesOf(id);
}));
writeFileSync('gear-quartermaster/data/sources.json', `${JSON.stringify(sources)}\n`);
console.log(`wrote sources for ${ids.size} items, ${Object.values(sources).filter((s) => !Object.keys(s).length).length} unknown`);
