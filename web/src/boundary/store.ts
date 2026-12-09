/**
 * Keeps each song's original file in IndexedDB so a reload does not ask for it again.
 * Files never leave the browser.
 */
const DB_NAME = "mashup-studio";
const STORE = "songs";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => {
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Could not open browser storage."));
    };
  });
}

function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const request = action(db.transaction(STORE, mode).objectStore(STORE));
        request.onsuccess = () => {
          resolve(request.result);
        };
        request.onerror = () => {
          reject(request.error ?? new Error("Browser storage failed."));
        };
      }),
  );
}

export async function saveSongFile(id: string, file: Blob): Promise<void> {
  await run("readwrite", (store) => store.put(file, id));
}

const asBlob = (value: unknown): Blob | null => (value instanceof Blob ? value : null);

export async function loadSongFile(id: string): Promise<Blob | null> {
  const request: IDBRequest<Parameters<typeof asBlob>[0]> = await open().then((db) =>
    db.transaction(STORE, "readonly").objectStore(STORE).get(id),
  );
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      resolve(asBlob(request.result));
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Browser storage failed."));
    };
  });
}

export async function deleteSongFile(id: string): Promise<void> {
  await run("readwrite", (store) => store.delete(id));
}
