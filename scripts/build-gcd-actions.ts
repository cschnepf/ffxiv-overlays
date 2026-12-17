// Builds dps-coach/data/gcd-actions.json from xivapi: player actions in the shared GCD cooldown group (58).
import { writeFileSync } from 'node:fs';

const API = 'https://v2.xivapi.com/api/search';
const GCD_COOLDOWN_GROUP = 58;

interface Row { row_id: number; fields: { Name: string; Recast100ms: number } }

async function fetchAll(): Promise<Row[]> {
  const rows: Row[] = [];
  let url = `${API}?${new URLSearchParams({
    sheets: 'Action',
    query: `+CooldownGroup=${GCD_COOLDOWN_GROUP} +IsPlayerAction=true`,
    fields: 'Name,Recast100ms',
    limit: '500',
  })}`;
  for (;;) {
    const page = (await (await fetch(url)).json()) as { results: Row[]; next?: string };
    rows.push(...page.results);
    if (!page.next || page.results.length === 0) return rows;
    url = `${API}?${new URLSearchParams({ cursor: page.next, limit: '500', fields: 'Name,Recast100ms' })}`;
  }
}

const rows = await fetchAll();
const recastById = Object.fromEntries(
  rows.filter((r) => r.fields.Recast100ms > 0).sort((a, b) => a.row_id - b.row_id).map((r) => [r.row_id, r.fields.Recast100ms / 10]),
);
writeFileSync(new URL('../dps-coach/data/gcd-actions.json', import.meta.url), `${JSON.stringify(recastById)}\n`);
console.log(`wrote ${Object.keys(recastById).length} GCD actions`);
