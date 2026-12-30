// ─────────────────────────────────────────────────────────────
//  Lecture côté client : share + assets (cache IndexedDB),
//  écriture des commentaires et du BAT.
// ─────────────────────────────────────────────────────────────

import {
  SpaceBatApproval,
  SpaceComment,
  SpaceShare,
  SpaceSnapshot,
  SpaceValidation,
  SpaceVariantSnapshot,
  SpaceVote
} from '../types';
import type { ShareVisit } from '../shareStats';
import type { ShareConsent, SpaceVoteLogEntry } from '../types';
import { sanitizeShareOptions } from '../shareLink';
import { fsGetDoc, fsPatchDoc } from './firestoreRest';
import { referencedAssetIds } from './snapshot';

const SHARE_ID_RE = /^[0-9A-Za-z]{16}$/;

export async function loadShare(shareId: string): Promise<SpaceShare | null> {
  if (!SHARE_ID_RE.test(shareId)) return null;
  const doc = await fsGetDoc(`spaceShares/${shareId}`);
  if (!doc || !doc.snapshot || typeof doc.snapshot !== 'object') return null;
  const snapshot = doc.snapshot as SpaceSnapshot;
  return {
    shareId,
    projectId: String(doc.projectId || snapshot.id || ''),
    publishedAt: typeof doc.publishedAt === 'string' ? doc.publishedAt : '',
    version: typeof doc.version === 'number' ? doc.version : 1,
    snapshot,
    comments: Array.isArray(doc.comments)
      ? (doc.comments as SpaceComment[]).filter(Boolean)
      : [],
    batApproval: (doc.batApproval ?? null) as SpaceBatApproval | null,
    options: sanitizeShareOptions(doc.options),
    variants: Array.isArray(doc.variants)
      ? (doc.variants as SpaceVariantSnapshot[]).filter((v) => v && v.snapshot && v.id)
      : [],
    votes: Array.isArray(doc.votes) ? (doc.votes as SpaceVote[]).filter(Boolean) : [],
    validations: Array.isArray(doc.validations)
      ? (doc.validations as SpaceValidation[]).filter(Boolean)
      : [],
    visits: Array.isArray(doc.visits) ? (doc.visits as ShareVisit[]).filter((v) => v && v.id && v.at) : [],
    voteLog: Array.isArray(doc.voteLog) ? (doc.voteLog as SpaceVoteLogEntry[]).filter(Boolean) : [],
    consent: doc.consent && typeof doc.consent === 'object' ? (doc.consent as ShareConsent) : null
  };
}

export async function updateShareComments(
  shareId: string,
  comments: SpaceComment[]
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { comments }, ['comments']);
}

/** Enregistre les visites du lien client (tableau complet, plafonné côté client). */
export async function updateShareVisits(shareId: string, visits: ShareVisit[]): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { visits }, ['visits']);
}

export async function updateShareVotes(
  shareId: string,
  votes: SpaceVote[]
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { votes }, ['votes']);
}

export async function updateShareValidations(
  shareId: string,
  validations: SpaceValidation[]
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { validations }, ['validations']);
}

export async function updateShareVoteLog(
  shareId: string,
  voteLog: SpaceVoteLogEntry[]
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { voteLog }, ['voteLog']);
}

export async function updateShareConsent(
  shareId: string,
  consent: ShareConsent | null
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { consent: consent ?? null }, ['consent']);
}

export async function updateShareBAT(
  shareId: string,
  batApproval: SpaceBatApproval | null
): Promise<void> {
  await fsPatchDoc(`spaceShares/${shareId}`, { batApproval: batApproval ?? null }, ['batApproval']);
}

// ── Cache local des assets publiés (une lecture Firestore par appareil) ──

const CLIENT_DB_NAME = 'mockz-space-client';
const CLIENT_STORE = 'assets';
let clientDbPromise: Promise<IDBDatabase> | null = null;
const clientMemory = new Map<string, string>();
let clientIdbBroken = false;

function openClientDb(): Promise<IDBDatabase> {
  if (!clientDbPromise) {
    clientDbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(CLIENT_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(CLIENT_STORE)) {
            db.createObjectStore(CLIENT_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  return clientDbPromise;
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getClientCachedAsset(id: string): Promise<string | null> {
  if (clientMemory.has(id)) return clientMemory.get(id) ?? null;
  if (clientIdbBroken) return null;
  try {
    const db = await openClientDb();
    const tx = db.transaction(CLIENT_STORE, 'readonly');
    const row = (await idbReq(tx.objectStore(CLIENT_STORE).get(id))) as
      | { id: string; dataUrl: string }
      | undefined;
    if (row?.dataUrl) {
      clientMemory.set(id, row.dataUrl);
      return row.dataUrl;
    }
    return null;
  } catch {
    return null;
  }
}

async function putClientCachedAsset(id: string, dataUrl: string): Promise<void> {
  clientMemory.set(id, dataUrl);
  if (clientIdbBroken) return;
  try {
    const db = await openClientDb();
    const tx = db.transaction(CLIENT_STORE, 'readwrite');
    await idbReq(tx.objectStore(CLIENT_STORE).put({ id, dataUrl }));
  } catch {
    clientIdbBroken = true;
  }
}

export function shareAssetIds(snapshot: SpaceSnapshot): string[] {
  return referencedAssetIds({
    venue: snapshot.venue,
    runs: snapshot.runs,
    stands: snapshot.stands,
    assets: snapshot.assets
  });
}

export interface ClientAssetsResult {
  assetData: Record<string, string>;
  missing: string[];
}

/** Charge les visuels référencés : cache local d'abord, sinon spaceAssets/<id>. */
export async function loadClientAssets(
  ids: string[],
  cached: Record<string, string> = {},
  onProgress?: (done: number, total: number) => void
): Promise<ClientAssetsResult> {
  const assetData: Record<string, string> = { ...cached };
  const missing: string[] = [];
  let done = 0;

  for (const id of ids) {
    if (assetData[id]) {
      done += 1;
      onProgress?.(done, ids.length);
      continue;
    }
    const local = await getClientCachedAsset(id);
    if (local) {
      assetData[id] = local;
    } else {
      try {
        const doc = await fsGetDoc(`spaceAssets/${id}`);
        const url = doc?.dataUrl;
        if (typeof url === 'string' && url.startsWith('data:')) {
          assetData[id] = url;
          putClientCachedAsset(id, url).catch(() => {});
        } else {
          missing.push(id);
        }
      } catch {
        missing.push(id);
      }
    }
    done += 1;
    onProgress?.(done, ids.length);
  }
  return { assetData, missing };
}
