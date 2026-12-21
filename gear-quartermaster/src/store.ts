import type { Saved, Store } from './loader';

const TABLE = 'saved';

const finished = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// Gear lists are too big for localStorage. Without storage the overlay still works, it just fetches every time.
export function browserStore(name: string): Store {
  const opening = indexedDB.open(name, 1);
  opening.onupgradeneeded = () => void opening.result.createObjectStore(TABLE);
  const db = finished(opening).catch(() => null);
  const table = async (mode: IDBTransactionMode) => (await db)?.transaction(TABLE, mode).objectStore(TABLE);
  return {
    async get<T>(key: string) {
      try {
        const found = await table('readonly');
        return found && ((await finished(found.get(key))) as Saved<T> | undefined);
      } catch {
        return undefined;
      }
    },
    async set(key, saved) {
      try {
        const found = await table('readwrite');
        if (found) await finished(found.put(saved, key));
      } catch {}
    },
  };
}
