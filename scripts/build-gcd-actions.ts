// Builds dps-coach/data/gcd-actions.json from xivapi: every job action that uses the shared GCD, with the seconds it takes.
import { writeFileSync } from 'node:fs';

const API = 'https://v2.xivapi.com/api/search';
const GCD_COOLDOWN_GROUP = 58;
const FIELDS = 'Name,Recast100ms,ClassJobCategory.Name,ActionCategory.Name';

// The game data only has the skill's own cooldown for these, not the GCD it takes; 2.5s unless listed.
const DEFAULT_GCD_SEC = 2.5;
const GCD_SEC: Record<string, number> = {
  'Standard Step': 1.5, 'Technical Step': 1.5, Ten: 0.5, Chi: 0.5, Jin: 0.5, Vicewinder: 3, Vicepit: 3,
};

interface Row {
  row_id: number;
  fields: { Name: string; Recast100ms: number; ClassJobCategory: { fields: { Name: string } }; ActionCategory: { fields: { Name: string } } };
}

async function search(query: string): Promise<Row[]> {
  const rows: Row[] = [];
  let params = new URLSearchParams({ sheets: 'Action', query, fields: FIELDS, limit: '500' });
  for (;;) {
    const page = (await (await fetch(`${API}?${params}`)).json()) as { results: Row[]; next?: string };
    rows.push(...page.results);
    if (!page.next || page.results.length === 0) return rows;
    params = new URLSearchParams({ cursor: page.next, limit: '500', fields: FIELDS });
  }
}

// Skills that replace another one are not "player actions" in the game data, so jobs are what tells them from enemy skills.
const jobActions = async (group: string) =>
  (await search(`+${group}=${GCD_COOLDOWN_GROUP} +ClassJobLevel>0 +IsPvP=false`)).filter((r) => r.fields.ClassJobCategory.fields.Name);

const [shared, ownCooldown] = await Promise.all([jobActions('CooldownGroup'), jobActions('AdditionalCooldownGroup')]);
const recasts = [
  ...ownCooldown
    .filter((r) => r.fields.Name in GCD_SEC || r.fields.ActionCategory.fields.Name !== 'Ability')
    .map((r) => [r.row_id, GCD_SEC[r.fields.Name] ?? DEFAULT_GCD_SEC] as const),
  ...shared.filter((r) => r.fields.Recast100ms > 0).map((r) => [r.row_id, r.fields.Recast100ms / 10] as const),
];
writeFileSync(new URL('../dps-coach/data/gcd-actions.json', import.meta.url), `${JSON.stringify(Object.fromEntries(recasts))}\n`);
console.log(`wrote ${new Set(recasts.map(([id]) => id)).size} GCD actions`);
