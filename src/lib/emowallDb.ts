const DB_NAME = 'emopaint-wall';
const DB_VERSION = 1;
const STORE = 'images';

export type WallRow = { id: string; blob: Blob };

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = a[i]!;
    a[i] = a[j]!;
    a[j] = t;
  }
  return a;
}

export function openWallDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error ?? new Error('IDB open failed'));
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (ev) => {
      const db = (ev.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
  });
}

/** Store a PNG blob only — no metadata surfaced in UI. */
export async function addWallImage(blob: Blob): Promise<void> {
  const db = await openWallDb();
  const row: WallRow = { id: crypto.randomUUID(), blob };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).add(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/** All images as blobs in a random order (different shuffle each call). */
export async function getWallImagesShuffled(): Promise<Blob[]> {
  const db = await openWallDb();
  const rows = await new Promise<WallRow[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const q = tx.objectStore(STORE).getAll();
    q.onsuccess = () => resolve(q.result as WallRow[]);
    q.onerror = () => reject(q.error);
  });
  db.close();
  return shuffle(rows.map((r) => r.blob));
}
