import type { Item, Slot } from './items';
import { isMagic, type Job, jobOf, nameOf, type Trade, tradeOf } from './jobs';
import { type GearStats, NO_STATS, TRADE_STATS } from './stats';
import { getJson, type GetJson } from './web';

const SEARCH = 'https://v2.xivapi.com/api/search';
const MIN_ITEM_LEVEL = 90;
const PAGE_SIZE = '500';
const FIELDS = [
  'Name', 'Singular', 'LevelEquip', 'LevelItem@as(raw)', 'EquipSlotCategory@as(raw)', 'DamagePhys', 'DamageMag', 'CanBeHq', 'IsUntradable',
  'IsUnique', 'IsPvP', 'MateriaSlotCount', 'BaseParam[].Name', 'BaseParamValue', 'BaseParamSpecial[].Name', 'BaseParamValueSpecial',
].join(',');
const SLOTS: Record<number, Slot> = {
  1: 'weapon', 13: 'weapon', 2: 'shield', 3: 'head', 4: 'body', 5: 'hands', 7: 'legs', 8: 'feet', 9: 'ears', 10: 'neck', 11: 'wrists', 12: 'ring',
};
const MAIN_PARAMS = { strength: 'Strength', dexterity: 'Dexterity', intelligence: 'Intelligence', mind: 'Mind' };

type Param = { fields?: { Name?: string } };
type Fields = Record<string, any>;

type StatKeys = Record<string, keyof GearStats>;

const tradeKeys = ({ stats }: Trade): StatKeys => Object.fromEntries(stats.map((name, i) => [name, TRADE_STATS[i]!]));
const statKeys = (job: Job): StatKeys => ({
  [MAIN_PARAMS[job.main]]: 'main', 'Direct Hit Rate': 'directHit', 'Critical Hit': 'criticalHit', Determination: 'determination',
  [isMagic(job) ? 'Spell Speed' : 'Skill Speed']: 'speed', Tenacity: 'tenacity', Piety: 'piety',
  [isMagic(job) ? 'Magic Damage' : 'Physical Damage']: 'weaponDamage',
});

function withParams(base: GearStats, keys: StatKeys, params: Param[], values: number[]): GearStats {
  const stats = { ...base };
  params.forEach((param, i) => {
    const key = keys[param.fields?.Name ?? ''];
    if (key) stats[key] += values[i] ?? 0;
  });
  return stats;
}

function toItem(id: number, f: Fields, keys: StatKeys, job?: Job): Item | null {
  const slot = SLOTS[f['EquipSlotCategory@as(raw)']];
  const weaponDamage = !job ? 0 : isMagic(job) ? f.DamageMag : f.DamagePhys;
  const stats = withParams({ ...NO_STATS, weaponDamage }, keys, f.BaseParam, f.BaseParamValue);
  const isUseful = job ? stats.main > 0 : TRADE_STATS.some((stat) => stats[stat] > 0);
  // Some old casters' shields still exist, but only paladins can carry one now.
  if (!slot || f.IsPvP || !isUseful || (slot === 'shield' && isMagic(job))) return null;
  return {
    id, name: f.Name, logName: String(f.Singular).toLowerCase(), slot, level: f.LevelEquip, itemLevel: f['LevelItem@as(raw)'], melds: f.MateriaSlotCount,
    ...(f.IsUnique && { unique: true }), ...(!f.IsUntradable && { tradable: true }),
    stats, ...(f.CanBeHq && { hq: withParams(stats, keys, f.BaseParamSpecial, f.BaseParamValueSpecial) }),
  };
}

export async function fetchGear(jobId: number, signal: AbortSignal, get: GetJson = getJson): Promise<Item[]> {
  const job = jobOf(jobId);
  const trade = tradeOf(jobId);
  const name = nameOf(jobId)!;
  const keys = trade ? tradeKeys(trade) : statKeys(job!);
  // Clothes anyone can wear would otherwise add thousands of items without a useful stat.
  const only = trade ? `+(${trade.stats.map((stat) => `BaseParam[].Name="${stat}"`).join(' ')})` : `+LevelItem>=${MIN_ITEM_LEVEL}`;
  const query = `+ClassJobCategory.${name}=true +EquipSlotCategory>=1 ${only}`;
  const items: Item[] = [];
  let page: Record<string, string> | null = { sheets: 'Item', query };
  while (page) {
    const { results, next } = await get(`${SEARCH}?${new URLSearchParams({ ...page, fields: FIELDS, limit: PAGE_SIZE })}`, signal);
    for (const { row_id, fields } of results) {
      const item = toItem(row_id, fields, keys, job);
      if (item) items.push(item);
    }
    page = next ? { cursor: next } : null;
  }
  if (items.length === 0) throw new Error(`no gear for ${name}`);
  return items;
}
