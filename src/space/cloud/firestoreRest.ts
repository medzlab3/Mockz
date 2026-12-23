// ─────────────────────────────────────────────────────────────
//  Firestore REST — accès génériques pour Mockz Espace
//  (partage, commentaires, BAT, assets). Réutilise la config
//  Firebase de cloudSync.ts (projet mockz-studio, plan Spark).
// ─────────────────────────────────────────────────────────────

import {
  FIREBASE_API_KEY,
  FIREBASE_PROJECT_ID,
  fromFirestore,
  toFirestore
} from '../../utils/cloudSync';

const DOCS_ROOT = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents`;

export class FirestoreError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'FirestoreError';
    this.status = status;
  }
}

function encodeFields(fields: Record<string, unknown>): Record<string, unknown> {
  const mapped = toFirestore(fields) as { mapValue?: { fields?: Record<string, unknown> } };
  return mapped?.mapValue?.fields ?? {};
}

function decodeFields(raw: Record<string, unknown> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw || {})) {
    out[key] = fromFirestore(value);
  }
  return out;
}

/** Lit un document ; renvoie null s'il n'existe pas (404). */
export async function fsGetDoc(path: string): Promise<Record<string, any> | null> {
  const res = await fetch(`${DOCS_ROOT}/${path}?key=${FIREBASE_API_KEY}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new FirestoreError(`Lecture Firestore impossible (${res.status})`, res.status);
  }
  const data = await res.json();
  return decodeFields(data.fields);
}

/** Crée un document ; renvoie 'exists' si l'identifiant est déjà pris (409). */
export async function fsCreateDoc(
  collection: string,
  docId: string,
  fields: Record<string, unknown>
): Promise<'created' | 'exists'> {
  const url = `${DOCS_ROOT}/${collection}?documentId=${encodeURIComponent(docId)}&key=${FIREBASE_API_KEY}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: encodeFields(fields) })
  });
  if (res.status === 409) return 'exists';
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new FirestoreError(
      `Création Firestore impossible (${res.status})${detail ? ` : ${detail.slice(0, 160)}` : ''}`,
      res.status
    );
  }
  return 'created';
}

/** Met à jour uniquement les champs listés dans le masque (préserve le reste). */
export async function fsPatchDoc(
  docPath: string,
  fields: Record<string, unknown>,
  mask?: string[]
): Promise<void> {
  const params = new URLSearchParams({ key: FIREBASE_API_KEY });
  if (mask && mask.length > 0) {
    for (const field of mask) params.append('updateMask.fieldPaths', field);
  }
  const res = await fetch(`${DOCS_ROOT}/${docPath}?${params.toString()}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: encodeFields(fields) })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new FirestoreError(
      `Mise à jour Firestore impossible (${res.status})${detail ? ` : ${detail.slice(0, 160)}` : ''}`,
      res.status
    );
  }
}
