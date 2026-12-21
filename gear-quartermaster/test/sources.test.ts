import { describe, expect, it } from 'vitest';
import { bestSet } from '../src/best';
import { sourceText } from '../src/sources';
import { piece } from './gear';

describe('sourceText', () => {
  it.each([
    ['pair of dragonskin breeches of striking', 'craft (LTW) or market board'],
    ['orthodox tunic of striking', 'The Aery (55)'],
    ['pair of burning fists', 'NPC shop'],
    ["augmented Shire pankratiast's headband", "exchange Allagan Tomestone of Poetics / Shire Pankratiast's Headband"],
  ])('says where to get %s', (name, expected) => {
    expect(sourceText(piece(name).item)).toBe(expected);
  });

  it('knows a source for every best piece from level 50 to 100', () => {
    for (let level = 50; level <= 100; level++) {
      for (const { item } of bestSet(level).pieces) expect(sourceText(item), `${level} ${item.name}`).not.toBe('');
    }
  });
});
