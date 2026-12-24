// Plain IndexedDB, so the benchmark measures the browser and not a wrapper.

export type Store = 'frames' | 'chunks';

export interface Stored {
  run: string;
  index: number;
  savedAt: number;
  data: Blob;
}

export function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('media-benchmark', 1);
    request.onupgradeneeded = () => {
      for (const store of ['frames', 'chunks'] satisfies Store[]) {
        request.result.createObjectStore(store, { keyPath: ['run', 'index'] });
      }
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Could not open the database'));
    };
  });
}

/** Resolves once the record is committed, so "saved" means it survives the tab. */
export function put(database: IDBDatabase, store: Store, record: Stored): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(store, 'readwrite');
    transaction.objectStore(store).put(record);
    transaction.oncomplete = () => {
      resolve();
    };
    transaction.onabort = () => {
      reject(transaction.error ?? new Error('Could not save'));
    };
  });
}

export function readRun(database: IDBDatabase, store: Store, run: string): Promise<Stored[]> {
  return new Promise((resolve, reject) => {
    const range = IDBKeyRange.bound([run, 0], [run, Number.MAX_SAFE_INTEGER]);
    const request = database.transaction(store).objectStore(store).getAll(range);
    request.onsuccess = () => {
      resolve(request.result as Stored[]);
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Could not read'));
    };
  });
}

export function get(
  database: IDBDatabase,
  store: Store,
  run: string,
  index: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(store).objectStore(store).get([run, index]);
    request.onsuccess = () => {
      const record = request.result as Stored | undefined;
      if (record) resolve(record.data);
      else reject(new Error(`No record ${String(index)}`));
    };
    request.onerror = () => {
      reject(request.error ?? new Error('Could not read'));
    };
  });
}
