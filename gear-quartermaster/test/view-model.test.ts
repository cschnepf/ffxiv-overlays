import { describe, expect, it, vi } from 'vitest';
import { bestSet } from '../src/best';
import { bestQuality, findItemById, type Item, itemsFor, labelOf, statsOf } from '../src/items';
import { SOURCE_UNKNOWN } from '../src/sources';
import { addStats } from '../src/stats';
import type { GearSnapshot } from '../src/tracker';
import { gearView as viewWith, loadingView } from '../src/view-model';
import { baseStats, MAX_LEVEL } from '../src/formulas';
import { JOBS, jamadhars, piece } from './gear';

const { MNK, WAR, BLM, RPR } = JOBS;

const NOTHING = { ids: new Set<number>(), show: false };
const sourceOf = () => 'The Aery (55)';
const gearView = (snap: GearSnapshot | null, outdatedFrom?: number) => viewWith(snap, sourceOf, NOTHING, outdatedFrom);
const ignoring = (snap: GearSnapshot, show: boolean, ...slots: string[]) => {
  const ids = new Set(gearView(snap).pieces.filter((row) => slots.includes(row.slot)).map((row) => row.id));
  return viewWith(snap, sourceOf, { ids, show });
};

const snapshot = (over: Partial<GearSnapshot> = {}): GearSnapshot => ({
  jobId: 20, level: 56, synced: false, slots: {}, lastSwap: null, gearSet: 'none', unlisted: [],
  stats: { main: 616, directHit: 587, criticalHit: 500, determination: 303, speed: 534, tenacity: 349, piety: 212 }, ...over,
});

describe('gearView', () => {
  it('waits for stats', () => {
    expect(gearView(null)).toMatchObject({ value: '—', detail: 'swap a piece of gear or your job to start' });
  });

  it('says when a job or level is not covered', () => {
    expect(gearView(snapshot({ jobId: 36 })).detail).toBe('limited jobs are not covered');
    expect(gearView(snapshot({ level: MAX_LEVEL + 1 })).detail).toBe(`no data past level ${MAX_LEVEL} yet`);
    expect(gearView(snapshot({ level: 40 })).detail).toBe('level 50 and up only');
    expect(gearView(snapshot({ jobId: RPR, level: 69 })).detail).toBe('level 70 and up only');
  });

  it('scores the best set at 100%', () => {
    const { stats, pieces } = bestSet(56, MNK);
    const weapon = pieces.find((p) => p.item.slot === 'weapon')!;
    const view = gearView(snapshot({ stats, slots: { weapon } }));
    expect(view.value).toBe('100%');
  });

  it('says how much melds can add', () => {
    expect(gearView(snapshot()).detail).toBe('of level 56 BiS · melds +1.1%');
  });

  it('says when melds are not worth it', () => {
    expect(gearView(snapshot({ level: 57 })).detail).toBe('of level 57 BiS · skip melds (+0.5%)');
  });

  it('leaves melds out when the best set has no slots for them', () => {
    expect(gearView(snapshot({ level: 50 })).detail).toBe('of level 50 BiS');
  });

  describe('melds', () => {
    const NAMED = /^\d× (Savage Aim|Savage Might|Heavens' Eye|Quickarm) [IVX]+ \((crit|det|direct hit|skill speed)\)( \+ \d× .+)?$/;

    it('names the materia for each piece of the best set that has slots', () => {
      const { melds } = gearView(snapshot());
      const slotted = bestSet(56, MNK).pieces.filter((_, i) => bestSet(56, MNK).melds[i]!.length > 0);
      expect(melds.map((row) => row.name).sort()).toEqual(slotted.map(labelOf).sort());
      expect(melds.every((row) => NAMED.test(row.materia))).toBe(true);
    });

    it('puts pieces you already wear first', () => {
      const pieces = bestSet(56, MNK).pieces.filter((_, i) => bestSet(56, MNK).melds[i]!.length > 0);
      const worn = pieces.at(-3)!;
      const { melds } = gearView(snapshot({ slots: { [worn.item.slot]: worn } }));
      expect(melds[0]).toMatchObject({ name: labelOf(worn), worn: true });
      expect(melds.at(-1)!.worn).toBe(false);
    });

    it('follows the next best piece when one is ignored', () => {
      const best = bestSet(56, MNK).pieces.find((_, i) => bestSet(56, MNK).melds[i]!.length > 0)!;
      const { melds } = viewWith(snapshot(), sourceOf, { ids: new Set([best.item.id]), show: false });
      expect(melds.map((row) => row.name)).not.toContain(labelOf(best));
    });

    it('lists them even when melds are not worth it', () => {
      expect(gearView(snapshot({ level: 57 })).melds.length).toBeGreaterThan(0);
    });

    it('has none when no piece has slots', () => {
      expect(gearView(snapshot({ level: 50 })).melds).toEqual([]);
      expect(gearView(null).melds).toEqual([]);
    });

    it('uses spell speed for casters', () => {
      const { stats } = bestSet(90, BLM);
      const text = gearView(snapshot({ jobId: BLM, level: 90, stats })).melds.map((row) => row.materia).join();
      expect(text).not.toMatch(/Quickarm|skill speed/);
    });
  });

  it('scores every kind of job', () => {
    for (const jobId of [WAR, BLM]) {
      const { stats } = bestSet(90, jobId);
      expect(gearView(snapshot({ jobId, level: 90, stats })).value).toBe('100%');
    }
  });

  it('names the stats each job uses', () => {
    const names = (jobId: number) => gearView(snapshot({ jobId })).stats.map((row) => row.name);
    expect(names(WAR)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed', 'Tenacity']);
    expect(names(BLM)).toEqual(['Intelligence', 'Direct hit', 'Critical hit', 'Determination', 'Spell speed']);
  });

  it('warns that a piece it has not seen may be one you wear', () => {
    expect(rowFor('weapon').gain).toMatch(/^~/);
    expect(gearView(snapshot()).note).toBe('you may already wear the ~ pieces');
    expect(gearView(snapshot({ level: 50 })).note).toBe('');
  });

  it('asks you to save your gear set when it does not add up to your stats', () => {
    expect(gearView(snapshot({ gearSet: 'outdated' })).note).toBe('save your gear set in game to see exact gains');
    expect(gearView(snapshot({ gearSet: 'outdated', synced: true })).note).toMatch(/^synced/);
  });

  it('says how old the gear list is when it could not be refreshed', () => {
    const saved = new Date(2026, 11, 19).getTime();
    expect(gearView(snapshot(), saved).note).toBe("can't reach xivapi: using gear list from Dec 19");
  });

  it('looks up sources only for the pieces it shows and you lack', () => {
    const lookUp = vi.fn(() => 'somewhere');
    const view = viewWith(snapshot({ slots: { head: bestSet(56, MNK).pieces[1]! } }), lookUp, NOTHING);
    expect(lookUp).toHaveBeenCalledTimes(view.pieces.filter((row) => !row.worn).length);
  });

  it('mentions sync', () => {
    expect(gearView(snapshot({ synced: true, slots: { weapon: jamadhars } })).note).toBe('synced: showing your level 56 gear');
  });

  it('puts your stats next to the best set', () => {
    const { stats } = gearView(snapshot());
    const best = bestSet(56, MNK).stats;
    expect(stats.map((row) => row.name)).toEqual(['Strength', 'Direct hit', 'Critical hit', 'Determination', 'Skill speed']);
    expect(stats[0]).toEqual({ name: 'Strength', yours: 616, best: best.main });
    expect(stats[4]).toEqual({ name: 'Skill speed', yours: 534, best: best.speed });
  });

  const rowFor = (slot: string, over: Partial<GearSnapshot> = {}) => gearView(snapshot(over)).pieces.find((row) => row.slot === slot)!;

  it('keeps the pieces it cannot judge, with where to get them', () => {
    const { pieces } = gearView(snapshot({ level: 50 }));
    expect(pieces.reduce((count, row) => count + row.count, 0)).toBe(11);
    expect(pieces.every((row) => row.worn === null && row.source !== '')).toBe(true);
    expect(rowFor('body', { level: 50 }).gain).toBe('');
    expect(rowFor('body')).toMatchObject({ name: 'Orthodox Tunic of Striking', source: 'The Aery (55)' });
  });

  it('shows two of the same ring as one row', () => {
    expect(rowFor('ring', { level: 50, slots: {} }).count).toBeGreaterThan(0);
    const best = bestSet(56, MNK).pieces;
    expect(rowFor('ring', { slots: { ring1: best[9]! } }).count).toBe(2);
  });

  it('lists every upgrade, however small', () => {
    const { pieces, ignored } = gearView(snapshot({ slots: { weapon: jamadhars } }));
    expect(pieces.reduce((count, row) => count + row.count, 0)).toBe(11);
    expect(pieces.some((row) => row.gain !== '' && Math.abs(parseFloat(row.gain.replace('~', ''))) < 1)).toBe(true);
    expect(ignored).toBe('');
  });

  it('shows the next best piece in place of an ignored one', () => {
    const before = gearView(snapshot()).pieces;
    const { pieces, ignored } = ignoring(snapshot(), false, 'body', 'feet');
    for (const slot of ['body', 'feet']) {
      const next = pieces.filter((row) => row.slot === slot);
      expect(next).toHaveLength(1);
      expect(next[0]).toMatchObject({ ignored: false });
      expect(next[0]!.id).not.toBe(before.find((row) => row.slot === slot)!.id);
    }
    expect(ignored).toMatch(/^Show 2 ignored \(\+\d\.\d%\)$/);
  });

  it('goes further down the list with every piece ignored', () => {
    const ids = new Set<number>();
    for (let i = 0; i < 3; i++) {
      const { id } = viewWith(snapshot(), sourceOf, { ids, show: false }).pieces.find((row) => row.slot === 'body')!;
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }
  });

  it('leaves a slot out once everything for it is ignored', () => {
    const ids = new Set(itemsFor('body', 56, MNK).map(({ id }) => id));
    const { pieces, ignored } = viewWith(snapshot(), sourceOf, { ids, show: false });
    expect(pieces.some((row) => row.slot === 'body')).toBe(false);
    expect(ignored).toBe(`Show ${ids.size} ignored`);
  });

  it('ticks what you wear when only ignored pieces beat it', () => {
    const [best, next] = [gearView(snapshot()), ignoring(snapshot(), false, 'body')].map((view) => view.pieces.find((row) => row.slot === 'body')!.id);
    const body = bestQuality(findItemById(next!, MNK)!);
    const row = viewWith(snapshot({ slots: { body } }), sourceOf, { ids: new Set([best!]), show: false }).pieces.find((piece) => piece.slot === 'body');
    expect(row).toMatchObject({ id: next, worn: true, gain: '' });
  });

  it('leaves ignored pieces out of the next best ones', () => {
    const snap = snapshot({ level: 57, slots: { body: bestSet(50, MNK).pieces[2]! } });
    const openBody = (ids: Set<number>) => {
      const { key } = viewWith(snap, sourceOf, { ids, show: false }).pieces.find((row) => row.slot === 'body')!;
      return viewWith(snap, sourceOf, { ids, show: false }, undefined, key).others!.rows.map((row) => row.piece.item.id);
    };
    const best = bestSet(57, MNK).pieces[2]!.item.id;
    expect(openBody(new Set())).not.toHaveLength(0);
    expect(openBody(new Set([best]))).not.toContain(best);
  });

  it('can show ignored upgrades last', () => {
    const { pieces, ignored } = ignoring(snapshot({ slots: { head: bestSet(56, MNK).pieces[1]! } }), true, 'weapon');
    expect(pieces.at(-1)).toMatchObject({ slot: 'weapon', ignored: true });
    expect(pieces.filter((row) => row.ignored)).toHaveLength(1);
    expect(pieces.filter((row) => row.slot === 'weapon')).toHaveLength(2);
    expect(ignored).toBe('Hide ignored');
  });

  it('keeps the score the same when pieces are ignored', () => {
    expect(ignoring(snapshot(), false, 'legs', 'feet').value).toBe(gearView(snapshot()).value);
  });

  it('ticks an ignored piece once you wear it', () => {
    const head = bestSet(56, MNK).pieces[1]!;
    const view = viewWith(snapshot({ slots: { head } }), sourceOf, { ids: new Set([head.item.id]), show: false });
    expect(view.pieces.find((row) => row.slot === 'head')).toMatchObject({ worn: true, ignored: false });
    expect(view.ignored).toBe('');
  });

  it('puts the biggest upgrade first and pieces you wear last', () => {
    const { pieces } = gearView(snapshot({ level: 57, slots: { head: bestSet(57, MNK).pieces[1]! } }));
    const gains = pieces.map((row) => parseFloat(row.gain.replace('~', ''))).filter((gain) => !Number.isNaN(gain));
    expect(gains).toEqual([...gains].sort((a, b) => b - a));
    expect(pieces.at(-1)).toMatchObject({ slot: 'head', worn: true });
  });

  it('compares nothing with the level before a job starts', () => {
    const { pieces } = gearView(snapshot({ jobId: RPR, level: 70 }));
    expect(pieces.every((row) => row.gain === '')).toBe(true);
  });

  it('has no level before the lowest one covered', () => {
    expect(gearView(snapshot({ level: 50 })).pieces.every((row) => row.gain === '')).toBe(true);
  });

  it('ticks a best piece you are known to wear', () => {
    const best = bestSet(56, MNK).pieces;
    const slots = { head: best[1]!, ring2: best[9]! };
    expect(rowFor('head', { slots })).toMatchObject({ worn: true, gain: '' });
    expect(rowFor('ring', { slots }).worn).toBe(true);
    expect(rowFor('body', { slots }).worn).toBeNull();
  });

  const wearingBestOf = (level: number, at: number) => gearView(snapshot({ level: at, stats: bestSet(level, MNK).stats }));
  const gains = (view: ReturnType<typeof gearView>) => view.pieces.map((row) => parseFloat(row.gain.replace('~', '')) * row.count);
  const total = (view: ReturnType<typeof gearView>) => gains(view).reduce((sum, gain) => sum + gain, 0);

  it('estimates every upgrade over pieces it has not seen, new or not', () => {
    const { pieces } = wearingBestOf(53, 57);
    expect(pieces.some((row) => !row.isNew)).toBe(true);
    expect(pieces.every((row) => /^~\+\d+\.\d%$/.test(row.gain))).toBe(true);
  });

  it('estimates bigger upgrades the further behind your stats are', () => {
    expect(total(wearingBestOf(53, 57))).toBeGreaterThan(total(wearingBestOf(55, 57)));
    expect(total(wearingBestOf(57, 57))).toBe(0);
  });

  it('estimates between two levels when your stats are between them', () => {
    const [low, high] = [bestSet(55, MNK).stats, bestSet(56, MNK).stats];
    const between = gearView(snapshot({ stats: { ...low, main: Math.round((low.main + high.main) / 2) } }));
    expect(total(between)).toBeGreaterThan(0);
    expect(total(between)).toBeLessThan(total(wearingBestOf(55, 56)));
  });

  it('counts an unseen weapon as far behind as the rest of your gear', () => {
    const [old, best] = [bestSet(56, WAR), bestSet(90, WAR)];
    expect(old.stats.weaponDamage).toBeLessThan(best.stats.weaponDamage);
    const gear = addStats(old.stats, baseStats(90, WAR), baseStats(56, WAR));
    const behind = snapshot({ jobId: WAR, level: 90, stats: gear });
    const weapon = old.pieces[0]!;
    expect(gearView(behind).value).toBe(gearView({ ...behind, slots: { weapon } }).value);
  });

  it('does not blame unseen pieces for a weak one it has seen', () => {
    const { stats, pieces } = bestSet(57, MNK);
    const [old, best] = [bestSet(51, MNK).pieces[2]!, pieces[2]!];
    const view = gearView(snapshot({ level: 57, stats: addStats(stats, statsOf(old), statsOf(best)), slots: { body: old } }));
    expect(view.pieces.filter((row) => row.slot !== 'body').every((row) => row.gain === '~+0.0%')).toBe(true);
  });

  describe('next best pieces', () => {
    const worn = piece('mormorion ring of slaying', true);
    const [ring] = bestSet(56, MNK).pieces.slice(-1);
    const open = (over: Partial<GearSnapshot>, id: number, from: (item: Item) => string = sourceOf) => viewWith(snapshot(over), from, NOTHING, undefined, gearView(snapshot(over)).pieces.find((row) => row.id === id)!.key);
    const inFull = { level: 57, slots: { body: bestSet(50, MNK).pieces[2]! } };
    const best = bestSet(57, MNK).pieces[2]!;

    it('lists up to three that still beat what you wear, best first', () => {
      const { others } = open(inFull, best.item.id);
      const gains = others!.rows.map((row) => Number.parseFloat(row.gain));
      const bestGain = Number.parseFloat(rowFor('body', inFull).gain);
      expect(others!.insteadOf).toBe(rowFor('body', inFull).name);
      expect(gains.length).toBeGreaterThan(0);
      expect(gains.length).toBeLessThanOrEqual(3);
      expect(gains).toEqual([...gains].sort((a, b) => b - a));
      expect(gains.every((gain) => gain > 0 && gain <= bestGain)).toBe(true);
      expect(others!.rows[0]!.source).toBe('The Aery (55)');
    });

    it('leaves out the best piece and anything you wear', () => {
      const names = open(inFull, best.item.id).others!.rows.map((row) => row.name);
      expect(names).not.toContain(labelOf(best));
      expect(names).not.toContain(labelOf(inFull.slots.body));
    });

    it('skips pieces nobody knows how to get', () => {
      const [first] = open(inFull, best.item.id).others!.rows;
      const from = ({ name }: Item) => (first!.name.startsWith(name) ? SOURCE_UNKNOWN : 'market');
      expect(open(inFull, best.item.id, from).others!.rows.map((row) => row.name)).not.toContain(first!.name);
    });

    it('marks gains as estimates when the worn piece is not known', () => {
      const { others } = open({ level: 57 }, best.item.id);
      expect(others!.rows.every((row) => row.gain.startsWith('~+'))).toBe(true);
    });

    it('offers them only where there are some', () => {
      expect(rowFor('body', inFull).hasOthers).toBe(true);
      const second = open(inFull, best.item.id).others!.rows[0]!;
      expect(rowFor('body', { ...inFull, slots: { body: second.piece } }).hasOthers).toBe(false);
      expect(rowFor('body', { ...inFull, slots: { body: best } }).hasOthers).toBe(false);
    });

    it('offers the HQ version of a normal quality piece you wear', () => {
      const hq = open(inFull, best.item.id).others!.rows.map((row) => row.piece).find((other) => other.hq)!;
      const wearingNormal = { ...inFull, slots: { body: { item: hq.item, hq: false } } };
      expect(open(wearingNormal, best.item.id).others!.rows.map((row) => row.name)).toContain(labelOf(hq));
    });

    it('opens the list for the ring you clicked when both could be the same ring', () => {
      const snap = snapshot({ gearSet: 'matched', slots: { ring1: worn, ring2: piece('orthodox ring of slaying') } });
      const rings = gearView(snap).pieces.filter((row) => row.slot === 'ring');
      expect(rings.map((row) => row.id)).toEqual([ring!.item.id, ring!.item.id]);
      for (const { key, gain } of rings) {
        const { others } = viewWith(snap, sourceOf, NOTHING, undefined, key);
        expect(others!.rows.every((row) => Number.parseFloat(row.gain) <= Number.parseFloat(gain))).toBe(true);
      }
      const [first, second] = rings.map(({ key }) => viewWith(snap, sourceOf, NOTHING, undefined, key).others);
      expect(first).not.toEqual(second);
    });

    it('closes when the piece is no longer suggested', () => {
      expect(open({ ...inFull, slots: { body: best } }, best.item.id).others).toBeNull();
      expect(gearView(snapshot(inFull)).others).toBeNull();
    });

    it('does not offer a ring you already wear', () => {
      const { others } = open({ gearSet: 'matched', slots: { ring1: worn, ring2: piece('orthodox ring of slaying') } }, ring!.item.id);
      expect(others!.rows.map((row) => row.name)).not.toContain(labelOf(worn));
    });
  });

  describe('with a matching gear set', () => {
    const best = bestSet(56, MNK).pieces[9]!;
    const [orthodox, mormorion] = [piece('orthodox ring of slaying'), piece('mormorion ring of slaying', true)];
    const matched = { gearSet: 'matched' as const };

    it('compares each ring with one you wear', () => {
      const { pieces } = gearView(snapshot({ ...matched, slots: { ring1: orthodox, ring2: mormorion } }));
      const rings = pieces.filter((row) => row.slot === 'ring');
      expect(rings.length).toBeGreaterThan(0);
      expect(rings.every((row) => row.worn === true || /^[+-]\d/.test(row.gain))).toBe(true);
    });

    it('ticks only as many of the best ring as you wear', () => {
      const rings = gearView(snapshot({ ...matched, slots: { ring1: orthodox, ring2: best } })).pieces.filter((row) => row.slot === 'ring');
      expect(rings.map(({ worn, count }) => ({ worn, count }))).toEqual([{ worn: false, count: 1 }, { worn: true, count: 1 }]);
    });

    it('works out a piece it has no stats for from what your other gear leaves over', () => {
      const { pieces, stats } = bestSet(56, MNK);
      const [weapon, head, body, hands, legs, feet, ears, neck, wrists, ring1, ring2] = pieces;
      const slots = { weapon, head, body, hands, legs, feet, neck, wrists, ring1, ring2 };
      const view = gearView(snapshot({ ...matched, slots, unlisted: ['ears'], stats: { ...stats, main: stats.main - 10 } }));
      expect(view.note).toBe('');
      expect(view.pieces[0]).toMatchObject({ slot: 'ears', id: ears!.item.id, worn: null, gain: expect.stringMatching(/^~\+[1-9]?\d\.\d%$/) });
      expect(view.pieces[0]!.gain).not.toBe('~+0.0%');
      const melded = { ...stats, main: stats.main - 10, criticalHit: stats.criticalHit + 200, determination: stats.determination + 200 };
      const other = gearView(snapshot({ ...matched, slots, unlisted: ['ears'], stats: melded })).pieces[0]!;
      expect(other).toMatchObject({ slot: 'ears', gain: expect.not.stringMatching('~\\+0.0%') });
    });
  });

  it('shows what the best piece adds over the one you are known to wear', () => {
    expect(rowFor('weapon', { slots: { weapon: jamadhars } })).toMatchObject({ worn: false, gain: expect.stringMatching(/^\+\d+\.\d%$/) });
  });
});

describe('loadingView', () => {
  const detail = (status: Parameters<typeof loadingView>[1]) => loadingView(MNK, status, 100_000).detail;

  it('says what it is loading, and when that is slow', () => {
    expect(detail({ state: 'loading', since: 99_000 })).toBe('loading MNK gear…');
    expect(detail({ state: 'loading', since: 94_000 })).toBe('still loading MNK gear: xivapi is slow');
  });

  it('counts down to the next try when the site is down', () => {
    expect(detail({ state: 'failed', retryAt: 119_500 })).toBe("can't reach xivapi for MNK gear: retrying in 20s");
    expect(detail({ state: 'failed', retryAt: 99_000 })).toBe("can't reach xivapi for MNK gear: retrying in 0s");
  });
});
