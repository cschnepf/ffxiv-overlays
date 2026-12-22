import type { LogEvent, PlayerStats } from '@ffxiv/core';
import { describe, expect, it } from 'vitest';
import { JOBS } from './gear';
import { findItem } from '../src/items';
import { GearTracker, type SavedGear } from '../src/tracker';

const LINK = '\uE0BB';
const HQ = '\uE03C';
const { MNK } = JOBS;

const stats = (over: Partial<PlayerStats> = {}): PlayerStats => ({
  strength: 616, dexterity: 0, vitality: 623, intelligence: 0, mind: 0, piety: 0, attackPower: 616, directHit: 587, criticalHit: 502,
  attackMagicPotency: 0, healMagicPotency: 0, determination: 357, skillSpeed: 482, spellSpeed: 349, tenacity: 349, ...over,
});
const statsAt = (t: number, over: Partial<PlayerStats> = {}, jobId = MNK): LogEvent => ({ type: 'playerStats', t, jobId, stats: stats(over) });
const say = (t: number, text: string): LogEvent => ({ type: 'systemMessage', t, text });
const duty = (t: number, inContentFinder: boolean): LogEvent => ({ type: 'contentFinder', t, zoneId: 1, inContentFinder, levelSync: 0 });
const swapWeapon = (t: number) => [say(t, `${LINK}Pair of dreadwyrm claws unequipped.`), say(t, `${LINK}Pair of titanium jamadhars ${HQ} equipped.`)];
const newWeaponStats = { criticalHit: 500, determination: 303, skillSpeed: 534 };

function play(events: LogEvent[], level = 56, tracker = new GearTracker()) {
  for (const event of events) {
    tracker.handle(event);
    if (event.type === 'playerStats') tracker.setLevel(event.jobId, level);
  }
  return tracker;
}

describe('GearTracker', () => {
  it('knows nothing before the first stats', () => {
    expect(new GearTracker().snapshot()).toBeNull();
  });

  it('waits for the level', () => {
    const tracker = new GearTracker();
    tracker.handle(statsAt(1));
    expect(tracker.snapshot()).toBeNull();
  });

  it('reports the current job, level and stats', () => {
    expect(play([statsAt(1)]).snapshot()).toMatchObject({
      jobId: MNK, level: 56, stats: { main: 616, directHit: 587, criticalHit: 502, determination: 357, speed: 482, tenacity: 349, piety: 0 }, slots: {}, lastSwap: null,
    });
  });

  it('reads the weapon and its quality from a hand swap', () => {
    const snap = play([statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats)]).snapshot()!;
    expect(snap.slots.weapon).toMatchObject({ item: { name: 'Titanium Jamadhars' }, hq: true });
    expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Dreadwyrm Claws' }, hq: false }, to: { item: { name: 'Titanium Jamadhars' } } });
    expect(snap.stats.determination).toBe(303);
  });

  it('forgets a slot when unknown gear goes on', () => {
    const snap = play([statsAt(1), ...swapWeapon(10), say(20, `${LINK}Pair of titanium jamadhars ${HQ} unequipped.`), say(20, `${LINK}Pair of mystery fists equipped.`)]).snapshot()!;
    expect(snap.slots.weapon).toBeUndefined();
    expect(snap.lastSwap).toBeNull();
  });

  describe('with gear sets from the plugin', () => {
    const [weapon, unlisted] = [{ jobId: MNK, items: [findItem('pair of dreadwyrm claws', MNK)!.id] }, 52439];
    const itemsWith = (rest: number) => [...weapon.items, 0, ...Array(11).fill(rest)];
    const setsOf = (rest: number) => ({ current: 0, sets: [{ index: 0, jobId: MNK, items: itemsWith(rest) }] });

    it('knows what you wear without a hand swap', () => {
      const tracker = play([statsAt(1, { piety: 212 })]);
      tracker.setGearSets(setsOf(unlisted));
      const snap = tracker.snapshot()!;
      expect(snap).toMatchObject({ gearSet: 'matched', slots: { weapon: { item: { name: 'Dreadwyrm Claws' } } } });
      expect(snap.unlisted).toHaveLength(10);
    });

    it('says when the saved set does not match what you wear', () => {
      const tracker = play([statsAt(1, { piety: 212, strength: 100 })]);
      tracker.setGearSets(setsOf(unlisted));
      expect(tracker.snapshot()).toMatchObject({ gearSet: 'outdated', slots: {}, unlisted: [] });
    });

    it('does not ask to save a set again when its weapon is not in the gear list', () => {
      const tracker = play([statsAt(1, { piety: 212 })]);
      tracker.setGearSets({ current: 0, sets: [{ index: 0, jobId: MNK, items: [unlisted] }] });
      expect(tracker.snapshot()).toMatchObject({ gearSet: 'none' });
    });

    it('remembers a hand swap when another job saves its set', () => {
      const tracker = play([statsAt(1, { piety: 212 })]);
      const saved = setsOf(unlisted);
      tracker.setGearSets(saved);
      play([...swapWeapon(10), statsAt(10.5, { ...newWeaponStats, piety: 212 })], 56, tracker);
      tracker.setGearSets({ ...saved, sets: [...saved.sets, { index: 1, jobId: JOBS.WAR, items: [1] }] });
      expect(tracker.snapshot()!.slots.weapon).toMatchObject({ item: { name: 'Titanium Jamadhars' } });
    });

    it('stops counting a saved piece when gear that is not in the list replaces it', () => {
      const ring = findItem('orthodox ring of slaying', MNK)!;
      const tracker = play([statsAt(1, { piety: 212 })]);
      const items = itemsWith(unlisted);
      items[11] = ring.id;
      tracker.setGearSets({ current: 0, sets: [{ index: 0, jobId: MNK, items }] });
      expect(tracker.snapshot()!.slots.ring1).toBeDefined();
      play([say(10, LINK + 'Orthodox ring of slaying unequipped.'), say(10, LINK + 'Ring of mystery equipped.')], 56, tracker);
      expect(tracker.snapshot()).toMatchObject({ gearSet: 'matched' });
      expect(tracker.snapshot()!.slots.ring1).toBeUndefined();
    });

    it('does not complain about jobs without a saved set', () => {
      const tracker = play([statsAt(1, { piety: 212 })]);
      tracker.setGearSets({ current: 0, sets: [] });
      expect(tracker.snapshot()).toMatchObject({ gearSet: 'none' });
    });
  });

  it('tracks two rings', () => {
    const ring = (t: number, name: string, verb: string) => say(t, `${LINK}${name} ${verb}.`);
    const snap = play([
      statsAt(1), ring(2, 'Orthodox ring of slaying', 'equipped'), ring(3, "Woad skywarrior's ring", 'equipped'),
      ring(4, "Woad skywarrior's ring", 'unequipped'), ring(4, 'Orthodox ring of fending', 'equipped'),
    ]).snapshot()!;
    expect([snap.slots.ring1?.item.name, snap.slots.ring2?.item.name]).toEqual(['Orthodox Ring of Slaying', 'Orthodox Ring of Fending']);
  });

  it('frees the first ring slot when that ring comes off', () => {
    const snap = play([statsAt(1), say(2, LINK + 'Orthodox ring of slaying equipped.'), say(3, LINK + 'Orthodox ring of slaying unequipped.')]).snapshot()!;
    expect(snap.slots).toEqual({});
  });

  it('replaces the first ring when both are known and none was named as removed', () => {
    const on = (t: number, name: string) => say(t, `${LINK}${name} equipped.`);
    const snap = play([statsAt(1), on(2, 'Orthodox ring of slaying'), on(3, "Woad skywarrior's ring"), on(4, 'Orthodox ring of fending')]).snapshot()!;
    expect(snap.slots.ring1?.item.name).toBe('Orthodox Ring of Fending');
  });

  it('ignores gear given to a retainer', () => {
    expect(play([statsAt(1), say(2, `${LINK}Pair of titanium jamadhars ${HQ} equipped to Bob.`)]).snapshot()!.slots).toEqual({});
  });

  it.each(['Gear recommended for a monk equipped.', '“Monk” equipped.', '“Monk” equipped, but glamours could not be restored.'])(
    'forgets named pieces when "%s" changes the stats, whichever line comes first', (message) => {
      const before = [statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats)];
      const change = { ...newWeaponStats, criticalHit: 540 };
      expect(play([...before, say(30, message), statsAt(30.5, change), say(40, 'later')]).snapshot()!.slots).toEqual({});
      expect(play([...before, statsAt(30.5, change), say(30, message), say(40, 'later')]).snapshot()!.slots).toEqual({});
    });

  it('keeps named pieces when re-equipping a set leaves the stats alone, give or take rounding', () => {
    const snap = play([
      statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats),
      say(30, '“Monk” equipped.'), statsAt(30.5, { ...newWeaponStats, directHit: 588 }), say(40, 'later'),
    ]).snapshot()!;
    expect(snap.slots.weapon?.item.name).toBe('Titanium Jamadhars');
  });

  describe('changes the log does not name', () => {
    const wearJamadhars = [say(10, `${LINK}Pair of titanium jamadhars ${HQ} equipped.`), statsAt(10.5, newWeaponStats)];
    const later = say(60, 'later');

    it('works out the piece taken off when only the new one is named', () => {
      const snap = play([statsAt(1), say(5, 'later'), ...wearJamadhars, later]).snapshot()!;
      expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Dreadwyrm Claws' } }, to: { item: { name: 'Titanium Jamadhars' } }, inferred: true });
    });

    it.each(['Gear recommended for a monk equipped.', '“Monk” equipped.'])('works out a single known piece changed by "%s"', (message) => {
      const snap = play([statsAt(1), say(5, 'later'), ...wearJamadhars, statsAt(20.5), say(20, message), later]).snapshot()!;
      expect(snap.slots.weapon?.item.name).toBe('Dreadwyrm Claws');
      expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Titanium Jamadhars' }, hq: true }, inferred: true });
    });

    it('uses the known piece when the log skips the removal', () => {
      const snap = play([statsAt(1), ...wearJamadhars, say(20, `${LINK}Pair of dreadwyrm claws equipped.`)]).snapshot()!;
      expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Titanium Jamadhars' } }, inferred: false });
    });

    it('leaves the old piece unknown when no item explains the change', () => {
      const snap = play([statsAt(1, { criticalHit: 511 }), say(5, 'later'), ...wearJamadhars, later]).snapshot()!;
      expect(snap.lastSwap).toBeNull();
      expect(snap.slots.weapon?.item.name).toBe('Titanium Jamadhars');
    });

    it('notices after a duty that a gear set changed inside it', () => {
      const snap = play([
        statsAt(1), ...wearJamadhars, duty(20, true), statsAt(21, { criticalHit: 400 }), say(22, '“Monk” equipped.'), say(30, 'later'),
        duty(40, false), statsAt(41, { ...newWeaponStats, criticalHit: 540 }), later,
      ]).snapshot()!;
      expect(snap.slots).toEqual({});
    });
  });

  it("ignores another job's stats logged under this job during a swap", () => {
    const tracker = play([statsAt(1)]);
    const darkKnight = { strength: 1803, directHit: 384, criticalHit: 998, determination: 1356, skillSpeed: 587 };
    tracker.handle(statsAt(10, darkKnight));
    tracker.handle(statsAt(10, darkKnight, 32));
    tracker.setLevel(32, 80);
    play([statsAt(20)], 56, tracker);
    expect(tracker.snapshot()).toMatchObject({ jobId: MNK, stats: { main: 616, criticalHit: 502 } });
  });

  it('keeps each job apart', () => {
    const snap = play([statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats), statsAt(20, {}, 32)]).snapshot()!;
    expect(snap).toMatchObject({ jobId: 32, slots: {} });
  });

  it('holds the last open-world stats during a duty', () => {
    const tracker = play([statsAt(1), duty(5, true), statsAt(6, { strength: 600, directHit: 566 })]);
    expect(tracker.snapshot()).toMatchObject({ stats: { main: 616 }, synced: true });
    play([duty(9, false), statsAt(10)], 56, tracker);
    expect(tracker.snapshot()!.synced).toBe(false);
  });

  describe('in a duty that does not sync', () => {
    const entered = [statsAt(1), duty(5, true), statsAt(6, { strength: 640 })];

    it('counts gear equipped inside', () => {
      const snap = play([...entered, ...swapWeapon(20), statsAt(20.5, { ...newWeaponStats, strength: 640 })]).snapshot()!;
      expect(snap).toMatchObject({ synced: false, stats: { main: 616, determination: 303 }, slots: { weapon: { item: { name: 'Titanium Jamadhars' } } } });
    });

    it('counts a level gained inside', () => {
      const tracker = play(entered);
      play([statsAt(30, { determination: 361 })], 57, tracker);
      expect(tracker.snapshot()).toMatchObject({ level: 57, stats: { determination: 361 } });
    });

    it('leaves the party bonus out of gear equipped inside', () => {
      const party = [statsAt(1), duty(5, true), statsAt(6, { strength: 634 })];
      const swapped = [...party, ...swapWeapon(20), statsAt(20.5, { ...newWeaponStats, strength: 645 })];
      expect(play(swapped).snapshot()!.stats.main).toBe(627);
      const alone = [...party, statsAt(15), ...swapWeapon(20), statsAt(20.5, { ...newWeaponStats, strength: 627 })];
      expect(play(alone).snapshot()!.stats.main).toBe(627);
    });

    it('checks again for each duty and job', () => {
      const synced = { strength: 600, directHit: 566 };
      expect(play([...entered, duty(40, true), statsAt(41, synced)]).snapshot()).toMatchObject({ synced: true, stats: { directHit: 587 } });
      const other = play([statsAt(0, {}, 32), ...entered]);
      play([statsAt(30, synced, 32)], 56, other);
      expect(other.snapshot()).toMatchObject({ jobId: 32, synced: true, stats: { directHit: 587 } });
    });
  });

  it('treats a level below the highest seen as synced', () => {
    const tracker = play([statsAt(1)]);
    tracker.handle(statsAt(5, { strength: 300, directHit: 400 }));
    tracker.setLevel(MNK, 40);
    expect(tracker.snapshot()).toMatchObject({ level: 56, stats: { main: 616 }, synced: true });
  });

  it('ignores the party bonus to strength', () => {
    expect(play([statsAt(1), statsAt(2, { strength: 646 })]).snapshot()!.stats.main).toBe(616);
    expect(play([statsAt(1, { strength: 646 }), statsAt(2)]).snapshot()!.stats.main).toBe(616);
  });

  it('does not take a weakened strength as real', () => {
    expect(play([statsAt(1), statsAt(2, { strength: 462 })]).snapshot()!.stats.main).toBe(616);
  });

  it('treats a pugilist as a monk', () => {
    expect(play([statsAt(1, {}, 2)]).snapshot()!.jobId).toBe(MNK);
  });

  it.each([[25, { intelligence: 900, spellSpeed: 700 }], [24, { mind: 900, spellSpeed: 700 }], [31, { dexterity: 900, skillSpeed: 700 }]])(
    'reads the main stat and speed job %i uses', (jobId, over) => {
      expect(play([statsAt(1, over, jobId)]).snapshot()!.stats).toMatchObject({ main: 900, speed: 700 });
    });

  it('ignores stats saved before every job was covered', () => {
    const old = { 20: { level: 56, stats: { main: 616, skillSpeed: 482 }, slots: {} } } as unknown as SavedGear;
    const tracker = new GearTracker(old);
    tracker.setJob(MNK, 56);
    expect(tracker.snapshot()).toBeNull();
  });

  it('remembers gear across reloads', () => {
    const saved = JSON.parse(JSON.stringify(play([statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats)]).save()));
    expect(new GearTracker(saved).save()).toEqual(saved);
    const reloaded = play([statsAt(50, newWeaponStats)], 56, new GearTracker(saved));
    expect(reloaded.snapshot()!.slots.weapon).toMatchObject({ item: { name: 'Titanium Jamadhars' }, hq: true });
  });

  it('forgets remembered gear when the stats changed while it was closed', () => {
    const saved = play([statsAt(1), ...swapWeapon(10), statsAt(10.5, newWeaponStats)]).save();
    const reloaded = play([statsAt(50, { ...newWeaponStats, criticalHit: 540 }), say(60, 'later')], 56, new GearTracker(saved));
    expect(reloaded.snapshot()!.slots).toEqual({});
  });

  describe('after a reload', () => {
    const reload = (saved = play([statsAt(1), say(5, 'later')]).save()) => {
      const tracker = new GearTracker(saved);
      tracker.setJob(MNK, 56);
      return tracker;
    };
    const wearJamadhars = [say(50, `${LINK}Pair of titanium jamadhars ${HQ} equipped.`), statsAt(50.5, newWeaponStats)];
    const later = say(60, 'later');

    it('shows the remembered gear straight away', () => {
      expect(reload().snapshot()).toMatchObject({ jobId: MNK, level: 56, stats: { main: 616 } });
    });

    it('reads the first hand swap, whose message comes before any stats', () => {
      const snap = play([...wearJamadhars, later], 56, reload()).snapshot()!;
      expect(snap.slots.weapon?.item.name).toBe('Titanium Jamadhars');
      expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Dreadwyrm Claws' } }, inferred: true });
    });

    it('reads the first hand swap with nothing remembered', () => {
      const snap = play([...wearJamadhars, later], 56, reload({})).snapshot()!;
      expect(snap.slots.weapon?.item.name).toBe('Titanium Jamadhars');
    });

    it('keeps only the named piece when other gear changed while it was closed', () => {
      const saved = play([statsAt(1), say(2, `${LINK}Orthodox ring of slaying equipped.`), say(9, 'later')]).save();
      const snap = play([wearJamadhars[0]!, statsAt(50.5, { ...newWeaponStats, criticalHit: 540 }), later], 56, reload(saved)).snapshot()!;
      expect(Object.keys(snap.slots)).toEqual(['weapon']);
      expect(snap.lastSwap).toBeNull();
    });

    it('keeps everything when a known piece accounts for the whole change', () => {
      const saved = play([statsAt(1), say(2, `${LINK}Orthodox ring of slaying equipped.`), say(2, `${LINK}Pair of dreadwyrm claws equipped.`), say(9, 'later')]).save();
      const snap = play([...wearJamadhars, later], 56, reload(saved)).snapshot()!;
      expect(Object.keys(snap.slots).sort()).toEqual(['ring1', 'weapon']);
      expect(snap.lastSwap).toMatchObject({ from: { item: { name: 'Dreadwyrm Claws' } }, inferred: false });
    });
  });

  it('ignores a swap before any job is known', () => {
    expect(play([...swapWeapon(1), statsAt(2)]).snapshot()!.slots).toEqual({});
  });
});
