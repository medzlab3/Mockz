import { useCallback, useEffect, useRef, useState } from 'react';
import { AssetMeta, SpaceProject } from '../types';
import { convertPdfToImages } from '../../utils/pdfProcessor';
import { prepareSvgSource } from '../utils/svg';

// ─────────────────────────────────────────────────────────────
//  Bibliothèque de visuels : IndexedDB (images pleine résolution)
//  + import images/PDF + hook React de synchronisation projet
// ─────────────────────────────────────────────────────────────

export interface StoredAsset {
  id: string;
  meta: AssetMeta;
  dataUrl: string;
}

const DB_NAME = 'mockz-space';
const STORE = 'assets';

let dbPromise: Promise<IDBDatabase> | null = null;
const memoryFallback = new Map<string, StoredAsset>();
let idbBroken = false;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'id' });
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

export async function putStoredAsset(asset: StoredAsset): Promise<void> {
  if (idbBroken) {
    memoryFallback.set(asset.id, asset);
    return;
  }
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).put(asset));
  } catch {
    idbBroken = true;
    memoryFallback.set(asset.id, asset);
  }
}

export async function getStoredAsset(id: string): Promise<StoredAsset | undefined> {
  if (idbBroken) return memoryFallback.get(id);
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readonly');
    const result = await idbRequest(tx.objectStore(STORE).get(id));
    return result as StoredAsset | undefined;
  } catch {
    idbBroken = true;
    return memoryFallback.get(id);
  }
}

export async function deleteStoredAsset(id: string): Promise<void> {
  memoryFallback.delete(id);
  if (idbBroken) return;
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    await idbRequest(tx.objectStore(STORE).delete(id));
  } catch {
    /* ignore */
  }
}

// ── Import & normalisation ──────────────────────────────────

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Lecture impossible'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = src;
  });
}

function detectAlpha(img: HTMLImageElement): boolean {
  try {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 48;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, 48, 48);
    ctx.drawImage(img, 0, 0, 48, 48);
    const data = ctx.getImageData(0, 0, 48, 48).data;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
    return false;
  } catch {
    return false;
  }
}

async function hashDataUrl(dataUrl: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(dataUrl));
      const bytes = new Uint8Array(buf);
      let hex = '';
      for (let i = 0; i < 8; i++) hex += bytes[i].toString(16).padStart(2, '0');
      return hex;
    }
  } catch {
    /* fallback ci-dessous */
  }
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

interface NormalizedAsset {
  id: string;
  dataUrl: string;
  mime: string;
  width: number;
  height: number;
  hasAlpha: boolean;
}

const MAX_ASSET_SIDE = 2048;

async function normalizeImage(dataUrl: string, mime: string): Promise<NormalizedAsset> {
  const img = await loadImage(dataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const hasAlpha = detectAlpha(img);
  const scale = Math.min(1, MAX_ASSET_SIDE / Math.max(w, h));

  let outUrl = dataUrl;
  let outMime = mime;
  let outW = w;
  let outH = h;

  if (scale < 1) {
    outW = Math.max(1, Math.round(w * scale));
    outH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, outW, outH);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, outW, outH);
      let candidate = canvas.toDataURL('image/webp', 0.88);
      if (candidate.startsWith('data:image/webp')) {
        outUrl = candidate;
        outMime = 'image/webp';
      } else {
        candidate = canvas.toDataURL('image/png');
        outUrl = candidate;
        outMime = 'image/png';
      }
    }
  }

  const id = await hashDataUrl(outUrl);
  return { id, dataUrl: outUrl, mime: outMime, width: outW, height: outH, hasAlpha };
}

export interface ImportedAsset {
  meta: AssetMeta;
  dataUrl: string;
}

async function createAsset(
  dataUrl: string,
  mime: string,
  name: string
): Promise<ImportedAsset> {
  const norm = await normalizeImage(dataUrl, mime);
  const meta: AssetMeta = {
    id: norm.id,
    name,
    mime: norm.mime,
    width: norm.width,
    height: norm.height,
    hasAlpha: norm.hasAlpha
  };
  await putStoredAsset({ id: meta.id, meta, dataUrl: norm.dataUrl });
  return { meta, dataUrl: norm.dataUrl };
}

/** Importe des images (PNG/JPG/WebP) et des PDF (chaque page devient un visuel). */
export async function importAssetFiles(files: File[]): Promise<ImportedAsset[]> {
  const results: ImportedAsset[] = [];

  for (const file of files) {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isSvg =
      file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    try {
      if (isSvg) {
        const raw = await file.text();
        const prep = prepareSvgSource(raw);
        const id = await hashDataUrl(prep.dataUrl);
        const meta: AssetMeta = {
          id,
          name: file.name,
          mime: 'image/svg+xml',
          width: prep.width,
          height: prep.height,
          hasAlpha: true
        };
        await putStoredAsset({ id, meta, dataUrl: prep.dataUrl });
        results.push({ meta, dataUrl: prep.dataUrl });
        continue;
      }
      if (isPdf) {
        const pdf = await convertPdfToImages(file);
        for (let i = 0; i < pdf.pages.length; i++) {
          const asset = await createAsset(
            pdf.pages[i],
            'image/jpeg',
            `${file.name.replace(/\.pdf$/i, '')} · p${i + 1}`
          );
          results.push(asset);
        }
      } else if (file.type.startsWith('image/')) {
        const dataUrl = await readFileAsDataUrl(file);
        const asset = await createAsset(dataUrl, file.type, file.name);
        results.push(asset);
      }
    } catch (err) {
      console.warn('[Mockz Espace] Import ignoré :', file.name, err);
    }
  }

  // Déduplique les résultats identiques (même hash)
  const unique = new Map<string, ImportedAsset>();
  for (const asset of results) {
    if (!unique.has(asset.meta.id)) unique.set(asset.meta.id, asset);
  }
  return Array.from(unique.values());
}

// ── Hook : données des assets + import + suppression ───────

export interface SpaceAssetsApi {
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  removeAsset: (id: string) => void;
}

export function useSpaceAssets(
  assetsMeta: AssetMeta[],
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void
): SpaceAssetsApi {
  const [assetData, setAssetData] = useState<Record<string, string>>({});
  const loadedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    const claimed: string[] = [];
    const missing = assetsMeta.filter((m) => !loadedRef.current.has(m.id));
    if (missing.length === 0) return;
    (async () => {
      for (const meta of missing) {
        loadedRef.current.add(meta.id);
        claimed.push(meta.id);
        try {
          const stored = await getStoredAsset(meta.id);
          if (stored && !cancelled) {
            setAssetData((prev) => (prev[meta.id] ? prev : { ...prev, [meta.id]: stored.dataUrl }));
          } else if (!stored) {
            loadedRef.current.delete(meta.id);
          }
        } catch {
          loadedRef.current.delete(meta.id);
        }
      }
    })();
    return () => {
      cancelled = true;
      // Libère les ids non confirmés pour que le prochain effet (StrictMode) les recharge
      for (const id of claimed) loadedRef.current.delete(id);
    };
  }, [assetsMeta]);

  const importFiles = useCallback(
    async (files: File[]): Promise<AssetMeta[]> => {
      const entries = await importAssetFiles(files);
      if (entries.length === 0) return [];

      setAssetData((prev) => {
        const next = { ...prev };
        for (const entry of entries) next[entry.meta.id] = entry.dataUrl;
        return next;
      });
      for (const entry of entries) loadedRef.current.add(entry.meta.id);

      const metas = entries.map((e) => e.meta);
      mutateProject((prev) => {
        const map = new Map(prev.assets.map((a) => [a.id, a]));
        for (const meta of metas) {
          if (!map.has(meta.id)) map.set(meta.id, meta);
        }
        return { ...prev, assets: Array.from(map.values()) };
      });
      return metas;
    },
    [mutateProject]
  );

  const removeAsset = useCallback(
    (id: string) => {
      deleteStoredAsset(id).catch(() => {});
      loadedRef.current.delete(id);
      setAssetData((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      mutateProject((prev) => ({
        ...prev,
        assets: prev.assets.filter((a) => a.id !== id),
        runs: prev.runs.map((run) => ({
          ...run,
          panels: run.panels.map((p) => ({
            ...p,
            visual: p.visual?.assetId === id ? null : p.visual,
            outerVisual: p.outerVisual?.assetId === id ? null : p.outerVisual ?? null
          }))
        })),
        venue: {
          ...prev.venue,
          doors: prev.venue.doors.map((d) => ({
            ...d,
            svgAssetId: d.svgAssetId === id ? null : d.svgAssetId ?? null,
            signAssetId: d.signAssetId === id ? null : d.signAssetId ?? null
          }))
        }
      }));
    },
    [mutateProject]
  );

  return { assetData, importFiles, removeAsset };
}
