import type { LogEvent, PlayerStats } from '@ffxiv/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { bestSet } from '../src/best';
import { type Item, setGear, type Slot } from '../src/items';
import { GearTracker } from '../src/tracker';
import { gearView, loadingView } from '../src/view-model';
import { fetchGear } from '../src/xivapi';

const CRP = 8;
const MIN = 16;
const FSH = 18;
const BLU = 36;
const HQ = 1_000_000;
const LINK = '\uE0BB';

const item = (id: number, slot: Slot, level: number, [output, finesse, points]: number[], over: Partial<Item> = {}): Item => ({
  id, name: `Item ${id}`, logName: `item ${id}`, slot, level, itemLevel: level, melds: 2, stats: { output, finesse, points }, ...over,
});

const SAW = 1, OLD_SAW = 2, HAMMER = 3, HAT = 4, OLD_HAT = 5, RING = 6, STARTER_SAW = 7, SHOWY_HAT = 99;
const items = [
  item(STARTER_SAW, 'weapon', 1, [10, 5, 0]),
  item(OLD_SAW, 'weapon', 70, [500, 300, 0]),
  item(SAW, 'weapon', 80, [700, 380, 0], { hq: { output: 800, finesse: 440, points: 0 } }),
  item(HAMMER, 'shield', 80, [600, 300, 0]),
  item(OLD_HAT, 'head', 70, [60, 200, 2]),
  item(HAT, 'head', 80, [100, 300, 4]),
  item(RING, 'ring', 80, [0, 50, 20]),
];
beforeAll(() => setGear(CRP, items));

const statsLine = (t: number, jobId = CRP): LogEvent => ({ type: 'playerStats', t, jobId, stats: {
  strength: 306, dexterity: 338, vitality: 360, intelligence: 306, mind: 308, piety: 340, attackPower: 306, directHit: 380, criticalHit: 380,
  attackMagicPotency: 306, healMagicPotency: 308, determination: 340, skillSpeed: 380, spellSpeed: 380, tenacity: 380,
} satisfies PlayerStats });
const say = (t: number, text: string): LogEvent => ({ type: 'systemMessage', t, text });

const FULL = [SAW + HQ, HAMMER, HAT, 0, 0, 0, 0, 0, 0, 0, 0, RING, RING, 0];
const wearing = (over: Record<number, number>) => FULL.map((id, i) => over[i] ?? id);
const set = (gear: number[], index = 0, jobId = CRP) => ({ index, jobId, items: gear });

function crafter(sets: ReturnType<typeof set>[] = [], { level = 80, current = 0 } = {}) {
  const tracker = new GearTracker();
  tracker.setGearSets({ current, sets });
  tracker.handle(statsLine(1));
  tracker.setLevel(CRP, level);
  return tracker;
}
const view = (tracker: GearTracker, ids = new Set<number>(), openKey?: string) =>
  gearView(tracker.snapshot(), () => 'craft CRP', { ids, show: false }, undefined, openKey);
const row = (tracker: GearTracker, slot: Slot) => view(tracker).pieces.find((piece) => piece.slot === slot)!;

describe('crafters and gatherers', () => {
  it('picks the best gear for the level, from level 1', () => {
    expect(bestSet(80, CRP).pieces.map((piece) => piece.item.id)).toEqual([SAW, HAMMER, HAT, RING, RING]);
    expect(bestSet(1, CRP).pieces.map((piece) => piece.item.id)).toEqual([STARTER_SAW]);
  });

  it('weighs CP against the bigger stats', () => {
    const JEWELER = 11;
    setGear(JEWELER, [item(1, 'neck', 80, [0, 100, 0]), item(2, 'neck', 80, [0, 90, 30])]);
    expect(bestSet(80, JEWELER).pieces[0]!.item.id).toBe(2);
  });

  it('scores the best saved set at 100%', () => {
    const { value, detail, pieces } = view(crafter([set(FULL)]));
    expect({ value, detail }).toEqual({ value: '100%', detail: 'of level 80 BiS' });
    expect(pieces.every((piece) => piece.worn)).toBe(true);
  });

  it('shows gains in crafting stats', () => {
    const tracker = crafter([set(wearing({ 0: OLD_SAW, 2: OLD_HAT }))]);
    expect(row(tracker, 'weapon')).toMatchObject({ worn: false, gain: '+300 craft +140 control' });
    expect(row(tracker, 'head').gain).toBe('+40 craft +100 control +2 CP');
    expect(Number.parseInt(view(tracker).value)).toBeLessThan(100);
  });

  it('names what a gatherer gains', () => {
    setGear(MIN, [item(1, 'weapon', 80, [100, 50, 3])]);
    const tracker = new GearTracker();
    tracker.setGearSets({ current: 0, sets: [set([99], 0, MIN)] });
    tracker.handle(statsLine(1, MIN));
    tracker.setLevel(MIN, 80);
    expect(view(tracker).pieces[0]!.gain).toBe('+100 gather +50 perception +3 GP');
    expect(view(tracker).stats.map(({ name }) => name)).toEqual(['Gathering', 'Perception', 'GP']);
  });

  it('counts an empty slot, or gear without crafting stats, as nothing', () => {
    expect(row(crafter([set(wearing({ 2: 0 }))]), 'head').gain).toBe('+100 craft +300 control +4 CP');
    expect(row(crafter([set(wearing({ 2: SHOWY_HAT }))]), 'head').gain).toBe('+100 craft +300 control +4 CP');
  });

  it('has nothing to offer over gear with the same stats', () => {
    const WEAVER = 13;
    setGear(WEAVER, [
      item(1, 'head', 80, [100, 300, 4]), item(2, 'head', 70, [100, 300, 4]),
      item(3, 'ring', 80, [0, 50, 20], { unique: true }), item(4, 'ring', 70, [0, 50, 20], { unique: true }), item(5, 'ring', 60, [0, 50, 20], { unique: true }),
    ]);
    const tracker = new GearTracker();
    tracker.setGearSets({ current: 0, sets: [set([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 5, 3, 0], 0, WEAVER)] });
    tracker.handle(statsLine(1, WEAVER));
    tracker.setLevel(WEAVER, 80);
    expect(view(tracker).pieces.map(({ name, worn }) => [name, worn]).sort()).toEqual([['Item 2', true], ['Item 3', true], ['Item 5', true]]);
  });

  it('works with nothing on at all', () => {
    expect(view(crafter([set(FULL.map(() => 0))])).value).toBe('0%');
  });

  it('compares stats from the gear', () => {
    expect(view(crafter([set(wearing({ 0: OLD_SAW }))])).stats).toEqual([
      { name: 'Craftsmanship', yours: 1200, best: 1500 }, { name: 'Control', yours: 1000, best: 1140 }, { name: 'CP', yours: 44, best: 44 },
    ]);
  });

  it('says that melds are not counted', () => {
    expect(view(crafter([set(FULL)])).note).toBe('melds not counted');
  });

  it('lists the best gear without gains when it cannot see yours', () => {
    const { value, detail, note, pieces, stats } = view(crafter());
    expect({ value, detail, note }).toEqual({ value: '—', detail: 'level 80 BiS', note: 'to see gains, save a gear set and use the Gear Sets plugin' });
    expect(pieces.map(({ gain, worn }) => [gain, worn])).toEqual(pieces.map(() => ['', null]));
    expect(stats[0]).toEqual({ name: 'Craftsmanship', yours: '?', best: 1500 });
  });

  it('uses the set in use when a job has two', () => {
    const both = [set(wearing({ 0: OLD_SAW }), 0), set(FULL, 1)];
    expect(view(crafter(both, { current: 1 })).value).toBe('100%');
    expect(row(crafter(both, { current: 0 }), 'weapon').worn).toBe(false);
  });

  it('follows a piece equipped after the set was saved', () => {
    const tracker = crafter([set(wearing({ 0: OLD_SAW }))]);
    tracker.handle(say(2, `${LINK}Item ${SAW} \uE03C equipped.`));
    expect(row(tracker, 'weapon').worn).toBe(true);
  });

  it('forgets pieces from chat when a whole set goes on without the plugin', () => {
    const tracker = crafter();
    tracker.handle(say(10, `${LINK}Item ${SAW} \uE03C equipped.`));
    tracker.handle(statsLine(20));
    expect(row(tracker, 'weapon').worn).toBe(true);
    tracker.handle(say(30, 'Other gear equipped.'));
    tracker.handle(statsLine(40));
    expect(row(tracker, 'weapon').worn).toBe(null);
  });

  it('goes back to the saved set when you change jobs and return', () => {
    const tracker = crafter([set(FULL)]);
    tracker.handle(say(10, `${LINK}Item ${OLD_SAW} equipped.`));
    tracker.handle(statsLine(11));
    expect(row(tracker, 'weapon').worn).toBe(false);
    tracker.handle(statsLine(60, 32));
    tracker.handle(statsLine(120));
    expect(row(tracker, 'weapon').worn).toBe(true);
  });

  it('never suggests a worse piece than the normal quality one you wear', () => {
    const tracker = crafter([set(wearing({ 0: SAW }))]);
    expect(row(tracker, 'weapon')).toMatchObject({ worn: false, gain: '+100 craft +60 control' });
    expect(view(tracker, new Set([SAW])).pieces.find(({ slot }) => slot === 'weapon')).toMatchObject({ id: SAW, worn: true });
  });

  it('offers the next best pieces and keeps ignored ones apart', () => {
    const tracker = crafter([set(wearing({ 0: STARTER_SAW }))]);
    const saw = row(tracker, 'weapon');
    expect(view(tracker, new Set(), saw.key).others?.rows.map(({ name, gain }) => [name, gain])).toEqual([[`Item ${OLD_SAW}`, '+490 craft +295 control']]);
    const without = view(tracker, new Set([SAW]));
    expect(without.ignored).toBe('Show 1 ignored');
    expect(without.pieces.find(({ slot }) => slot === 'weapon')).toMatchObject({ id: OLD_SAW, gain: '+490 craft +295 control' });
  });

  it('names the job while loading, and says when a job is not covered', () => {
    expect(loadingView(FSH, { state: 'loading', since: 0 }, 0).detail).toBe('loading FSH gear…');
    const tracker = new GearTracker();
    tracker.handle(statsLine(1, BLU));
    tracker.setLevel(BLU, 80);
    expect(view(tracker).detail).toBe('limited jobs are not covered');
  });

  it('fetches gear with any of the stats the job uses', async () => {
    const param = (Name: string) => ({ fields: { Name } });
    let asked = '';
    const answer = (id: number, BaseParam: object[], BaseParamValue: number[]) => ({ row_id: id, fields: {
      Name: 'Ring', Singular: 'ring', LevelEquip: 5, 'LevelItem@as(raw)': 5, 'EquipSlotCategory@as(raw)': 12, DamagePhys: 3, DamageMag: 3, CanBeHq: true,
      IsUntradable: false, IsUnique: false, IsPvP: false, MateriaSlotCount: 0, BaseParam, BaseParamValue,
      BaseParamSpecial: [param('Defense'), param('CP'), param('Control')], BaseParamValueSpecial: [1, 4, 13],
    } });
    const found = await fetchGear(CRP, new AbortController().signal, async (url: string) => {
      asked = decodeURIComponent(url.replaceAll('+', ' '));
      return { results: [answer(1, [param('CP'), param('Control'), param('')], [32, 96, 0])] };
    });
    expect(found[0]).toMatchObject({ slot: 'ring', stats: { output: 0, finesse: 96, points: 32 }, hq: { finesse: 109, points: 36 } });
    expect(asked).toContain('ClassJobCategory.CRP=true');
    for (const name of ['Craftsmanship', 'Control', 'CP']) expect(asked).toContain(`BaseParam[].Name="${name}"`);
    expect(asked).not.toContain('LevelItem>');
  });
});
