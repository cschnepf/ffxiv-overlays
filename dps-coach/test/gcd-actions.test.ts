import { describe, expect, it } from 'vitest';
import recasts from '../data/gcd-actions.json';

const recastOf = (id: number) => (recasts as Record<string, number>)[id];

describe('GCD actions', () => {
  it.each([
    [16465, 'Inner Chaos'], [25797, 'Paradox'], [7487, 'Midare Setsugekka'], [34610, 'Flanksting Strike'], [25769, 'Phantom Rush'],
  ])('includes %i %s, which replaces another skill', (id) => {
    expect(recastOf(id)).toBe(2.5);
  });

  it.each([
    [16146, 'Gnashing Fang', 2.5], [16498, 'Drill', 2.5], [24313, 'Phlegma III', 2.5], [34620, 'Vicewinder', 3],
    [15997, 'Standard Step', 1.5], [2259, 'Ten', 0.5],
  ])('counts %i %s for the GCD it takes, not its own cooldown', (id, _name, sec) => {
    expect(recastOf(id)).toBe(sec);
  });

  it.each([[7389, 'Inner Release'], [7386, 'Onslaught'], [7, 'Attack'], [7497, 'Meditate']])('leaves out %i %s', (id) => {
    expect(recastOf(id)).toBeUndefined();
  });
});
