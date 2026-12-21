// Builds gear-quartermaster/data/{jobs,levels,materia}.json from xivapi.
import { writeFileSync } from 'node:fs';

const API = 'https://v2.xivapi.com/api';
const MIN_LEVEL = 50;
const MAIN_STATS: Record<number, string> = { 1: 'strength', 2: 'dexterity', 4: 'intelligence', 5: 'mind' };
type Fields = Record<string, any>;

async function getJson(path: string, params: Record<string, string>): Promise<any> {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

const sheet = async (name: string, params: Record<string, string>): Promise<{ row_id: number; fields: Fields }[]> =>
  (await getJson(`sheet/${name}`, { limit: '500', ...params })).rows;

const write = (file: string, data: unknown) =>
  writeFileSync(new URL(`../gear-quartermaster/data/${file}`, import.meta.url), `${JSON.stringify(data)}\n`);

const classJobs = await sheet('ClassJob', {
  fields: 'Abbreviation,StartingLevel,JobIndex,IsLimitedJob,Role,PrimaryStat,ClassJobParent@as(raw),ModifierStrength,ModifierDexterity,ModifierIntelligence,ModifierMind',
});
const jobRows = classJobs.filter(({ fields }) => fields.JobIndex > 0 && !fields.IsLimitedJob);
const TANK_ROLE = 1;
const jobs = Object.fromEntries(jobRows.map(({ row_id, fields: f }) => {
  const main = MAIN_STATS[f.PrimaryStat]!;
  const modifier = f[`Modifier${main[0]!.toUpperCase()}${main.slice(1)}`];
  const parent = f['ClassJobParent@as(raw)'];
  return [row_id, { name: f.Abbreviation, main, modifier, start: f.StartingLevel, ...(f.Role === TANK_ROLE && { tank: true }), ...(parent !== row_id && { baseClass: parent }) }];
}));

write('jobs.json', jobs);

// Rows past the level cap are zeroed, apart from a stray filled one at 201, so stop at the first empty row.
const growth = (await sheet('ParamGrow', { fields: 'BaseSpeed,LevelModifier' })).filter((r) => r.row_id >= MIN_LEVEL);
const levels = growth.slice(0, growth.findIndex((r) => !r.fields.LevelModifier));
write('levels.json', Object.fromEntries(levels.map((r) => [r.row_id, { sub: r.fields.BaseSpeed, div: r.fields.LevelModifier }])));

const HEAVENS_EYE_ROW = 14;
const { fields: materia } = await getJson(`sheet/Materia/${HEAVENS_EYE_ROW}`, { fields: 'Value,Item[].LevelItem@as(raw)' });
write('materia.json', materia.Value
  .map((value: number, i: number) => ({ value, minItemLevel: materia.Item[i].fields['LevelItem@as(raw)'] }))
  .filter((m: { value: number }) => m.value > 0));
console.log(`wrote ${jobRows.length} jobs, ${levels.length} levels`);
