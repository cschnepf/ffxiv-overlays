import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Loader, type Saved, type Store } from '../src/loader';

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-21T12:00:00Z');

function memoryStore(initial: Record<string, Saved<unknown>> = {}) {
  const saved = new Map(Object.entries(initial));
  const store: Store = { get: async (key) => saved.get(key) as any, set: async (key, value) => void saved.set(key, value) };
  return { saved, store };
}

const settle = () => vi.advanceTimersByTimeAsync(0);

function loaderWith(fetch: (key: string, signal: AbortSignal) => Promise<string>, saved = {}, parallel = 1) {
  const memory = memoryStore(saved);
  const onChange = vi.fn();
  return { loader: new Loader({ prefix: 'gear/', fetch, store: memory.store, maxAgeMs: DAY, parallel, onChange }), saved: memory.saved, onChange };
}

const down = () => Promise.reject(new Error('down'));
const hangs = (_: string, signal: AbortSignal) => new Promise<string>((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));

describe('Loader', () => {
  beforeEach(() => void vi.useFakeTimers({ now: NOW }));
  afterEach(() => void vi.useRealTimers());

  it('fetches once, saves the answer and reports the change', async () => {
    const fetch = vi.fn(async () => 'list');
    const { loader, saved, onChange } = loaderWith(fetch);
    expect(loader.get('MNK')).toEqual({ state: 'loading', since: NOW });
    await settle();
    expect(loader.get('MNK')).toEqual({ state: 'ready', value: 'list' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(saved.get('gear/MNK')).toEqual({ savedAt: NOW, value: 'list' });
    expect(onChange).toHaveBeenCalled();
  });

  it('uses a recent saved copy without fetching', async () => {
    const fetch = vi.fn(down);
    const { loader } = loaderWith(fetch, { 'gear/MNK': { savedAt: NOW - DAY / 2, value: 'saved' } });
    loader.get('MNK');
    await settle();
    expect(loader.get('MNK')).toEqual({ state: 'ready', value: 'saved' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('replaces an old copy when the site answers', async () => {
    const { loader } = loaderWith(async () => 'new', { 'gear/MNK': { savedAt: NOW - 2 * DAY, value: 'saved' } });
    loader.get('MNK');
    await settle();
    expect(loader.get('MNK')).toEqual({ state: 'ready', value: 'new' });
  });

  it('falls back to an old copy when the site is down', async () => {
    const savedAt = NOW - 2 * DAY;
    const { loader } = loaderWith(down, { 'gear/MNK': { savedAt, value: 'saved' } });
    loader.get('MNK');
    await settle();
    expect(loader.get('MNK')).toEqual({ state: 'ready', value: 'saved', outdatedFrom: savedAt });
  });

  it('gives a slow site less time when there is an old copy to use', async () => {
    const { loader } = loaderWith(hangs, { 'gear/MNK': { savedAt: NOW - 2 * DAY, value: 'saved' } });
    loader.get('MNK');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(loader.get('MNK')).toMatchObject({ state: 'ready', value: 'saved' });
  });

  it('gives up on a site that never answers', async () => {
    const { loader } = loaderWith(hangs);
    loader.get('MNK');
    await vi.advanceTimersByTimeAsync(59_000);
    expect(loader.get('MNK').state).toBe('loading');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(loader.get('MNK').state).toBe('failed');
  });

  it('retries by itself, waiting longer each time up to five minutes', async () => {
    const fetch = vi.fn(down);
    const { loader } = loaderWith(fetch);
    loader.get('MNK');
    const waits: number[] = [];
    for (let i = 0; i < 8; i++) {
      await settle();
      const status = loader.get('MNK');
      if (status.state !== 'failed') throw new Error(status.state);
      waits.push(status.retryAt - Date.now());
      await vi.advanceTimersByTimeAsync(waits.at(-1)!);
    }
    expect(waits.map((ms) => ms / 1000)).toEqual([5, 10, 20, 40, 80, 160, 300, 300]);
  });

  it('recovers when the site comes back', async () => {
    const fetch = vi.fn(async () => 'list').mockRejectedValueOnce(new Error('down'));
    const { loader } = loaderWith(fetch);
    loader.get('MNK');
    await settle();
    expect(loader.get('MNK').state).toBe('failed');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(loader.get('MNK')).toEqual({ state: 'ready', value: 'list' });
  });

  it('limits how many it fetches at once', async () => {
    let active = 0;
    let most = 0;
    const fetch = async (key: string) => {
      most = Math.max(most, ++active);
      await new Promise((done) => setTimeout(done, 100));
      active--;
      return key;
    };
    const { loader } = loaderWith(fetch, {}, 2);
    const keys = ['a', 'b', 'c', 'd', 'e'];
    keys.forEach((key) => loader.get(key));
    await vi.advanceTimersByTimeAsync(300);
    expect(most).toBe(2);
    expect(keys.map((key) => loader.get(key).state)).toEqual(Array(5).fill('ready'));
  });
});
