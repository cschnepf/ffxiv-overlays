import { describe, expect, it } from 'vitest';
import { RunStore } from '../src/run-store';

function storage(initial: Record<string, string> = {}) {
  const items = { ...initial };
  return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => { items[k] = v; } };
}
const run = { pct: 91.2, curve: [80, 90] };

describe('RunStore', () => {
  it('keeps runs for the next session', () => {
    const disk = storage();
    new RunStore(() => disk, 'runs').set('a', run);
    expect(new RunStore(() => disk, 'runs').get('a')).toEqual(run);
  });

  it.each(['not json', 'null', '[]', '{"a":{"pct":"x"}}', '{"a":{"pct":90}}'])('ignores damaged data: %s', (text) => {
    expect(new RunStore(() => storage({ runs: text }), 'runs').get('a')).toBeUndefined();
  });

  it.each([
    ['is blocked', () => { throw new Error('blocked'); }],
    ['is full', () => ({ getItem: () => null, setItem: () => { throw new Error('full'); } })],
  ])('still races this session when storage %s', (_, open) => {
    const store = new RunStore(open, 'runs');
    store.set('a', run);
    expect(store.get('a')).toEqual(run);
  });
});
