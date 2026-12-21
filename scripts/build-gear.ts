// Builds gear-quartermaster/data/{mnk,levels,materia}.json from xivapi.
import { writeFileSync } from 'node:fs';

const API = 'https://v2.xivapi.com/api';
const MIN_ITEM_LEVEL = 90;
const MIN_LEVEL = 50;
const MAX_LEVEL = 100;
const SLOTS: Record<number, string> = {
  13: 'weapon', 3: 'head', 4: 'body', 5: 'hands', 7: 'legs', 8: 'feet', 9: 'ears', 10: 'neck', 11: 'wrists', 12: 'ring',
};
const STAT_KEYS: Record<string, string> = {
  Strength: 'main', 'Direct Hit Rate': 'directHit', 'Critical Hit': 'criticalHit', Determination: 'determination',
  'Skill Speed': 'skillSpeed', 'Physical Damage': 'weaponDamage',
};
const ITEM_FIELDS = [
  'Name', 'Singular', 'LevelEquip', 'LevelItem@as(raw)', 'EquipSlotCategory@as(raw)', 'DamagePhys', 'CanBeHq', 'IsUntradable',
  'IsUnique', 'IsPvP', 'MateriaSlotCount', 'BaseParam[].Name', 'BaseParamValue', 'BaseParamSpecial[].Name', 'BaseParamValueSpecial',
].join(',');

type Param = { fields?: { Name?: string } };
type Fields = Record<string, any>;

async function getJson(path: string, params: Record<string, string>): Promise<any> {
  const res = await fetch(`${API}/${path}?${new URLSearchParams(params)}`);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

async function searchItems(): Promise<Fields[]> {
  const rows: Fields[] = [];
  let page = await getJson('search', {
    sheets: 'Item', fields: ITEM_FIELDS, limit: '500',
    query: `+ClassJobCategory.MNK=true +LevelItem>=${MIN_ITEM_LEVEL} +LevelEquip<=${MAX_LEVEL}`,
  });
  for (;;) {
    rows.push(...page.results.map((r: { row_id: number; fields: Fields }) => ({ ...r.fields, id: r.row_id })));
    if (!page.next) return rows;
    page = await getJson('search', { cursor: page.next, fields: ITEM_FIELDS, limit: '500' });
  }
}

function addParams(stats: Record<string, number>, params: Param[], values: number[]) {
  params.forEach((param, i) => {
    const key = STAT_KEYS[param.fields?.Name ?? ''];
    if (key) stats[key] = (stats[key] ?? 0) + (values[i] ?? 0);
  });
}

function toItem(f: Fields) {
  const stats: Record<string, number> = f.DamagePhys ? { weaponDamage: f.DamagePhys } : {};
  addParams(stats, f.BaseParam, f.BaseParamValue);
  const hq = { ...stats };
  if (f.CanBeHq) addParams(hq, f.BaseParamSpecial, f.BaseParamValueSpecial);
  return {
    id: f.id, name: f.Name, logName: String(f.Singular).toLowerCase(), slot: SLOTS[f['EquipSlotCategory@as(raw)']],
    level: f.LevelEquip, itemLevel: f['LevelItem@as(raw)'], melds: f.MateriaSlotCount,
    ...(f.IsUnique && { unique: true }), ...(!f.IsUntradable && { tradable: true }),
    stats, ...(f.CanBeHq && { hq }),
  };
}

const write = (file: string, data: unknown) =>
  writeFileSync(new URL(`../gear-quartermaster/data/${file}`, import.meta.url), `${JSON.stringify(data)}\n`);

// Items without Strength are other roles' accessories, or event gear whose stats scale with level.
const items = (await searchItems()).filter((f) => !f.IsPvP).map(toItem).filter((i) => i.slot && i.stats.main);
write('mnk.json', items);

const levelRows = Array.from({ length: MAX_LEVEL - MIN_LEVEL + 1 }, (_, i) => MIN_LEVEL + i);
const levels = await getJson('sheet/ParamGrow', { rows: levelRows.join(','), fields: 'BaseSpeed,LevelModifier' });
write('levels.json', Object.fromEntries(levels.rows.map((r: any) => [r.row_id, { sub: r.fields.BaseSpeed, div: r.fields.LevelModifier }])));

const HEAVENS_EYE_ROW = 14;
const { fields: materia } = await getJson(`sheet/Materia/${HEAVENS_EYE_ROW}`, { fields: 'Value,Item[].LevelItem@as(raw)' });
write('materia.json', materia.Value
  .map((value: number, i: number) => ({ value, minItemLevel: materia.Item[i].fields['LevelItem@as(raw)'] }))
  .filter((m: { value: number }) => m.value > 0));
console.log(`wrote ${items.length} items, ${levels.rows.length} levels`);
