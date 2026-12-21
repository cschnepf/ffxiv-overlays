import { describe, expect, it } from 'vitest';
import { parseSource, type Source, sourceText } from '../src/sources';
import { piece } from './gear';

const { item } = piece('pair of titanium jamadhars');
const bound = { ...item, tradable: undefined };
const partial = (type: string, id: number, n: string, min_lvl?: number) => ({ type, id: String(id), obj: { n, min_lvl } });
const ready = (value: Source) => ({ state: 'ready', value }) as const;

describe('parseSource', () => {
  it('reads crafters, duties, currencies and shops from Garland Tools', () => {
    expect(parseSource({
      item: { craft: [{ job: 12 }, { job: 12 }], instances: [37, 99], tradeShops: [{ listings: [{ currency: [{ id: 28 }] }] }], vendors: [1] },
      partials: [partial('instance', 37, 'The Aery', 55), partial('item', 28, 'Allagan Tomestone of Poetics')],
    })).toEqual({ crafters: ['LTW'], duties: [{ name: 'The Aery', level: 55 }], currencies: ['Allagan Tomestone of Poetics'], vendor: true });
  });

  it('accepts an item with no source', () => {
    expect(parseSource({ item: {} })).toEqual({});
  });
});

describe('sourceText', () => {
  it.each<[Source, string]>([
    [{ duties: [{ name: 'The Aery', level: 55 }] }, 'The Aery (55)'],
    [{ currencies: ['A', 'B', 'C'] }, 'exchange A / B'],
    [{ vendor: true }, 'NPC shop'],
    [{}, 'source unknown'],
  ])('describes %j', (source, expected) => {
    expect(sourceText(bound, ready(source))).toBe(expected);
  });

  it('adds the market board for gear that can be sold', () => {
    expect(sourceText(item, ready({ crafters: ['BSM'] }))).toBe('craft BSM / market');
  });

  it('says when it is still looking or could not look', () => {
    expect(sourceText(bound, { state: 'loading', since: 0 })).toBe('finding where to get it…');
    expect(sourceText(bound, { state: 'failed', retryAt: 0 })).toBe("couldn't look up where to get it");
    expect(sourceText(item, { state: 'failed', retryAt: 0 })).toBe('market');
  });
});
