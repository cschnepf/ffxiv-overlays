import { describe, expect, it } from 'vitest';
import { fetchSource, parseSource, type Source, sourceText } from '../src/sources';
import { piece } from './gear';

const { item } = piece('pair of titanium jamadhars');
const bound = { ...item, tradable: undefined };
const partial = (type: string, id: number, n: string, min_lvl?: number) => ({ type, id: String(id), obj: { n, min_lvl } });
const ready = (value: Source) => ({ state: 'ready', value }) as const;

describe('parseSource', () => {
  it('reads crafters, duties, currencies and shops from Garland Tools', () => {
    expect(parseSource({
      item: { craft: [{ job: 12 }, { job: 12 }], instances: [37, 37, 99], tradeShops: [{ listings: [{ currency: [{ id: 28 }] }] }], vendors: [1] },
      partials: [partial('instance', 37, 'The Aery', 55), partial('item', 28, 'Allagan Tomestone of Poetics')],
    })).toEqual({ crafters: ['LTW'], duties: [{ name: 'The Aery', level: 55 }], currencies: ['Allagan Tomestone of Poetics'], vendor: true });
  });

  it('accepts an item with no source', () => {
    expect(parseSource({ item: {} })).toEqual({});
  });
});

describe('fetchSource', () => {
  const box = { item: { instances: [69] }, partials: [partial('instance', 69, "Malikah's Well", 77)] };
  const fetchFrom = async (docs: Record<string, unknown>) => {
    const asked: string[] = [];
    const source = await fetchSource('1', new AbortController().signal, async (url) => {
      const id = /(\d+)\.json$/.exec(url)![1]!;
      asked.push(id);
      return docs[id];
    });
    return { source, asked };
  };

  it("uses the box's source for paladin arms that only come in a box", async () => {
    const { source } = await fetchFrom({ 1: { item: { treasure: [2] } }, 2: box });
    expect(source).toEqual({ duties: [{ name: "Malikah's Well", level: 77 }] });
  });

  it('leaves boxes alone when the item has a source of its own', async () => {
    const { source, asked } = await fetchFrom({ 1: { item: { vendors: [1], treasure: [2] } }, 2: box });
    expect(source).toEqual({ vendor: true });
    expect(asked).toEqual(['1']);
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
