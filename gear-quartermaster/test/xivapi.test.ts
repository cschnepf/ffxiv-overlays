import { describe, expect, it } from 'vitest';
import { statsOf } from '../src/items';
import { fetchGear } from '../src/xivapi';
import { JOBS } from './gear';

const param = (Name: string) => ({ fields: { Name } });
const row = (id: number, over: object = {}) => ({
  row_id: id,
  fields: {
    Name: 'Titanium Jamadhars', Singular: 'pair of titanium jamadhars', LevelEquip: 56, 'LevelItem@as(raw)': 148, 'EquipSlotCategory@as(raw)': 13,
    DamagePhys: 58, DamageMag: 40, CanBeHq: true, IsUntradable: false, IsUnique: false, IsPvP: false, MateriaSlotCount: 2,
    BaseParam: [param('Strength'), param('Skill Speed'), param('Spell Speed')], BaseParamValue: [60, 50, 7],
    BaseParamSpecial: [param('Physical Damage'), param('Strength')], BaseParamValueSpecial: [7, 6], ...over,
  },
});
const signal = new AbortController().signal;

function pages(...bodies: object[]) {
  const urls: string[] = [];
  const getJson = async (url: string) => {
    urls.push(decodeURIComponent(url.replaceAll('+', ' ')));
    return bodies[urls.length - 1];
  };
  return { urls, getJson };
}

describe('fetchGear', () => {
  it('asks for one job and follows every page', async () => {
    const { urls, getJson } = pages({ results: [row(1)], next: 'abc' }, { results: [row(2)] });
    expect((await fetchGear(JOBS.MNK, signal, getJson)).map((item) => item.id)).toEqual([1, 2]);
    expect(urls[0]).toContain('ClassJobCategory.MNK=true');
    expect(urls[1]).toContain('cursor=abc');
  });

  it('keeps the stats the job uses, in both qualities', async () => {
    const [item] = await fetchGear(JOBS.MNK, signal, pages({ results: [row(1)] }).getJson);
    expect(item).toMatchObject({ slot: 'weapon', level: 56, itemLevel: 148, melds: 2, tradable: true, logName: 'pair of titanium jamadhars' });
    expect(statsOf({ item: item!, hq: false })).toMatchObject({ main: 60, speed: 50, weaponDamage: 58 });
    expect(statsOf({ item: item!, hq: true })).toMatchObject({ main: 66, speed: 50, weaponDamage: 65 });
  });

  it('reads magic damage and spell speed for casters', async () => {
    const wand = row(1, { BaseParam: [param('Intelligence'), param('Skill Speed'), param('Spell Speed')] });
    const [item] = await fetchGear(JOBS.BLM, signal, pages({ results: [wand] }).getJson);
    expect(statsOf({ item: item!, hq: false })).toMatchObject({ main: 60, speed: 7, weaponDamage: 40 });
  });

  it('skips PvP gear, slots it does not know and gear without the main stat', async () => {
    const results = [row(1), row(2, { IsPvP: true }), row(3, { 'EquipSlotCategory@as(raw)': 17 }), row(4, { BaseParam: [], BaseParamValue: [], BaseParamSpecial: [], BaseParamValueSpecial: [] })];
    expect(await fetchGear(JOBS.MNK, signal, pages({ results }).getJson)).toHaveLength(1);
  });

  it('refuses an empty answer', async () => {
    await expect(fetchGear(JOBS.MNK, signal, pages({ results: [] }).getJson)).rejects.toThrow('no gear');
  });
});
