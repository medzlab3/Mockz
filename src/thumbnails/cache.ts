// ─────────────────────────────────────────────────────────────
//  Cache local des miniatures du tableau de bord.
//  IndexedDB (quelques dizaines de Ko par projet) + mémoire pour
//  un affichage immédiat au retour sur le tableau de bord.
// ─────────────────────────────────────────────────────────────

export interface ThumbRecord {
  key: string;
  /** Horodatage de la version du projet qui a produit l'image. */
  stamp: string;
  url: string;
  savedAt: number;
}

const DB_NAME = 'mockz-thumbs';
const STORE = 'thumbs';

let dbPromise: Promise<IDBDatabase> | null = null;
let idbBroken = false;
const memory = new Map<string, ThumbRecord>();

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Miniature déjà en mémoire pour cette version, sans attendre IndexedDB. */
export function peekThumbnail(key: string, stamp: string): string | null {
  const rec = memory.get(key);
  return rec && rec.stamp === stamp ? rec.url : null;
}

export async function readThumbnail(key: string): Promise<ThumbRecord | null> {
  const cached = memory.get(key);
  if (cached) return cached;
  if (idbBroken) return null;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readonly');
    const rec = (await idbRequest(tx.objectStore(STORE).get(key))) as ThumbRecord | undefined;
    if (rec && typeof rec.url === 'string') {
      memory.set(key, rec);
      return rec;
    }
    return null;
  } catch {
    idbBroken = true;
    return null;
  }
}

export async function writeThumbnail(key: string, stamp: string, url: string): Promise<void> {
  const record: ThumbRecord = { key, stamp, url, savedAt: Date.now() };
  memory.set(key, record);
  if (idbBroken) return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).put(record));
  } catch {
    idbBroken = true;
  }
}

export async function deleteThumbnail(key: string): Promise<void> {
  memory.delete(key);
  if (idbBroken) return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).delete(key));
  } catch {
    idbBroken = true;
  }
}
