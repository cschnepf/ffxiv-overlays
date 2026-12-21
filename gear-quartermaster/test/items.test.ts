import { describe, expect, it } from 'vitest';
import { findItem, itemsFor, statsOf } from '../src/items';
import { claws, jamadhars } from './gear';

describe('findItem', () => {
  it('finds an item by the name the log uses', () => {
    expect(findItem('Pair of titanium jamadhars')?.name).toBe('Titanium Jamadhars');
  });

  it('returns nothing for gear it does not know', () => {
    expect(findItem("Halone's earring")).toBeUndefined();
  });
});

describe('statsOf', () => {
  it('explains the stat change seen in game when swapping claws for high quality jamadhars', () => {
    const [before, after] = [statsOf(claws), statsOf(jamadhars)];
    expect({
      crit: after.criticalHit - before.criticalHit,
      det: after.determination - before.determination,
      speed: after.skillSpeed - before.skillSpeed,
      weapon: after.weaponDamage - before.weaponDamage,
    }).toEqual({ crit: -2, det: -54, speed: 52, weapon: -1 });
  });

  it('uses the lower stats for normal quality', () => {
    expect(statsOf({ ...jamadhars, hq: false }).weaponDamage).toBe(58);
  });
});

describe('itemsFor', () => {
  it('leaves out gear above the level', () => {
    const names = itemsFor('weapon', 55).map((i) => i.name);
    expect(names).toContain('Wargfangs');
    expect(names).not.toContain('Titanium Knuckles');
  });
});
