import { describe, expect, it } from 'vitest';
import { bestSet, firstLevel } from '../src/best';
import { MAX_LEVEL } from '../src/formulas';
import { JOB_IDS, jobOf } from '../src/jobs';
import { sourceText } from '../src/sources';
import { piece } from './gear';

describe('sourceText', () => {
  it.each([
    ['pair of dragonskin breeches of striking', 'craft LTW / market'],
    ['orthodox tunic of striking', 'The Aery (55)'],
    ['pair of burning fists', 'NPC shop'],
    ["augmented Shire pankratiast's headband", "exchange Allagan Tomestone of Poetics / Shire Pankratiast's Headband"],
  ])('says where to get %s', (name, expected) => {
    expect(sourceText(piece(name).item)).toBe(expected);
  });

  it.each(JOB_IDS.map((id) => [jobOf(id)!.name, id] as const))('knows a source for every best %s piece', (_, jobId) => {
    const unknown = new Set<string>();
    for (let level = firstLevel(jobId); level <= MAX_LEVEL; level++) {
      for (const { item } of bestSet(level, jobId).pieces) if (!sourceText(item)) unknown.add(`${level} ${item.name}`);
    }
    expect([...unknown]).toEqual([]);
  });
});
