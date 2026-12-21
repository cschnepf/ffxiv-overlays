export interface Saved<T> {
  savedAt: number;
  value: T;
}

export interface Store {
  get<T>(key: string): Promise<Saved<T> | undefined>;
  set(key: string, saved: Saved<unknown>): Promise<void>;
}

export type Status<T> =
  | { state: 'loading'; since: number }
  | { state: 'failed'; retryAt: number }
  | { state: 'ready'; value: T; outdatedFrom?: number };

interface Options<T> {
  prefix: string;
  fetch: (key: string, signal: AbortSignal) => Promise<T>;
  store: Store;
  maxAgeMs: number;
  parallel: number;
  onChange: () => void;
}

const TIMEOUT_MS = 60_000;
const TIMEOUT_WITH_SAVED_MS = 8_000;
const FIRST_RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 300_000;

export class Loader<T> {
  private statuses = new Map<string, Status<T>>();
  private failures = new Map<string, number>();
  private waiting: string[] = [];
  private active = 0;
  private options: Options<T>;

  constructor(options: Options<T>) {
    this.options = options;
  }

  get(key: string): Status<T> {
    return this.statuses.get(key) ?? this.start(key);
  }

  private start(key: string): Status<T> {
    const status: Status<T> = { state: 'loading', since: Date.now() };
    this.statuses.set(key, status);
    this.waiting.push(key);
    this.startNext();
    return status;
  }

  private startNext() {
    while (this.active < this.options.parallel && this.waiting.length > 0) {
      this.active++;
      this.load(this.waiting.shift()!).then(({ key, status }) => {
        this.active--;
        this.statuses.set(key, status);
        this.startNext();
        this.options.onChange();
      });
    }
  }

  private async load(key: string): Promise<{ key: string; status: Status<T> }> {
    const { store, prefix, maxAgeMs } = this.options;
    const saved = await store.get<T>(prefix + key);
    if (saved && Date.now() - saved.savedAt < maxAgeMs) return { key, status: { state: 'ready', value: saved.value } };
    try {
      const value = await this.fetchWithin(key, saved ? TIMEOUT_WITH_SAVED_MS : TIMEOUT_MS);
      await store.set(prefix + key, { savedAt: Date.now(), value });
      return { key, status: { state: 'ready', value } };
    } catch {
      return { key, status: saved ? { state: 'ready', value: saved.value, outdatedFrom: saved.savedAt } : this.retryLater(key) };
    }
  }

  private async fetchWithin(key: string, ms: number): Promise<T> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), ms);
    try {
      return await this.options.fetch(key, abort.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  private retryLater(key: string): Status<T> {
    const failures = this.failures.get(key) ?? 0;
    this.failures.set(key, failures + 1);
    const wait = Math.min(LONGEST_RETRY_MS, FIRST_RETRY_MS * 2 ** failures);
    setTimeout(() => {
      this.start(key);
      this.options.onChange();
    }, wait);
    return { state: 'failed', retryAt: Date.now() + wait };
  }
}
