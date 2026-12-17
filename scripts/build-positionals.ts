// Builds dps-coach/data/positionals.json from xivapi: actions whose tooltip names a rear or flank bonus.
import { writeFileSync } from 'node:fs';

const API = 'https://v2.xivapi.com/api';
const SIDES = { rear: 'rear', flank: 'flank' } as const;

async function idsWithText(side: keyof typeof SIDES): Promise<number[]> {
  const params = new URLSearchParams({ sheets: 'ActionTransient', query: `Description~"target's ${side}"`, fields: 'Description', limit: '500' });
  const page = (await (await fetch(`${API}/search?${params}`)).json()) as { results: { row_id: number }[] };
  return page.results.map((r) => r.row_id);
}

const sideById = new Map<number, keyof typeof SIDES>();
for (const side of Object.keys(SIDES) as (keyof typeof SIDES)[]) for (const id of await idsWithText(side)) sideById.set(id, side);

const rowsUrl = `${API}/sheet/Action?rows=${[...sideById.keys()].join(',')}&fields=Name,ClassJobLevel,IsPvP`;
const { rows } = (await (await fetch(rowsUrl)).json()) as { rows: { row_id: number; fields: { Name: string; ClassJobLevel: number; IsPvP: boolean } }[] };

// Retired actions keep their old tooltip but drop their job level to 0.
const table = Object.fromEntries(
  rows
    .filter((r) => r.fields.ClassJobLevel > 0 && !r.fields.IsPvP)
    .sort((a, b) => a.row_id - b.row_id)
    .map((r) => [r.row_id, { name: r.fields.Name, side: sideById.get(r.row_id) }]),
);
writeFileSync(new URL('../dps-coach/data/positionals.json', import.meta.url), `${JSON.stringify(table, null, 1)}\n`);
console.log(`wrote ${Object.keys(table).length} positional actions`);
