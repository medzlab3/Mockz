import type {
  AssetMeta,
  FreePanelItem,
  FurnitureItem,
  SpaceProject,
  SpaceZone
} from './types';
import { resolveVenue, getRoomBounds } from './geometry/room';
import { clampPlacement } from './geometry/placement';
import { makeId } from './utils/format';

// ─────────────────────────────────────────────────────────────
//  Presse-papiers inter-projets : copie une sélection (mobilier,
//  panneaux libres, zones) et la colle dans un autre espace.
//  Les visuels (IndexedDB) sont partagés par l'application ; seules
//  les métadonnées d'assets manquantes sont recopiées.
// ─────────────────────────────────────────────────────────────

export type ClipboardItem =
  | { type: 'furniture'; item: FurnitureItem }
  | { type: 'freePanel'; item: FreePanelItem }
  | { type: 'zone'; item: SpaceZone };

export interface ClipboardPayload {
  sourceName: string;
  copiedAt: string;
  center: { x: number; z: number };
  items: ClipboardItem[];
  /** Métadonnées des visuels du projet source (données déjà dans IndexedDB). */
  assets: AssetMeta[];
}

export const CLIPBOARD_KEY = 'mockz-space-clipboard-v1';
export const MAX_CLIPBOARD_ITEMS = 200;

const round2 = (v: number) => Math.round(v * 100) / 100;
const finite = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

export interface ClipboardSelection {
  furnitureIds?: string[];
  freePanelIds?: string[];
  zoneIds?: string[];
}

function envelopeCenter(items: ClipboardItem[]): { x: number; z: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const entry of items) {
    const it = entry.item as { x: number; z: number; width?: number; depth?: number };
    const hw = Math.max(0.05, finite(it.width, 0.4)) / 2;
    const hd = Math.max(0.05, finite(it.depth, 0.4)) / 2;
    minX = Math.min(minX, finite(it.x) - hw);
    maxX = Math.max(maxX, finite(it.x) + hw);
    minZ = Math.min(minZ, finite(it.z) - hd);
    maxZ = Math.max(maxZ, finite(it.z) + hd);
  }
  if (!Number.isFinite(minX)) return { x: 0, z: 0 };
  return { x: round2((minX + maxX) / 2), z: round2((minZ + maxZ) / 2) };
}

/** Construit le presse-papiers depuis une sélection du projet. */
export function buildClipboard(
  project: SpaceProject,
  selection: ClipboardSelection,
  now: Date = new Date()
): ClipboardPayload | null {
  const furnIds = new Set(selection.furnitureIds ?? []);
  const panelIds = new Set(selection.freePanelIds ?? []);
  const zoneIds = new Set(selection.zoneIds ?? []);
  const items: ClipboardItem[] = [];
  for (const item of project.furniture ?? []) {
    if (furnIds.has(item.id)) items.push({ type: 'furniture', item: structuredCloneish(item) });
  }
  for (const item of project.freePanels ?? []) {
    if (panelIds.has(item.id)) items.push({ type: 'freePanel', item: structuredCloneish(item) });
  }
  for (const item of project.zones ?? []) {
    if (zoneIds.has(item.id)) items.push({ type: 'zone', item: structuredCloneish(item) });
  }
  if (items.length === 0) return null;
  const capped = items.slice(0, MAX_CLIPBOARD_ITEMS);
  return {
    sourceName: project.name || 'Projet',
    copiedAt: now.toISOString(),
    center: envelopeCenter(capped),
    items: capped,
    assets: (project.assets ?? []).map((a) => ({ ...a }))
  };
}

function structuredCloneish<T>(value: T): T {
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return value;
  }
}

export function writeClipboard(payload: ClipboardPayload): void {
  try {
    localStorage.setItem(CLIPBOARD_KEY, JSON.stringify(payload));
  } catch {
    /* quota : le collage reste possible tant que la page est ouverte */
  }
}

export function readClipboard(): ClipboardPayload | null {
  try {
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ClipboardPayload>;
    if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
    const items = parsed.items.filter(
      (e): e is ClipboardItem =>
        !!e &&
        (e.type === 'furniture' || e.type === 'freePanel' || e.type === 'zone') &&
        !!e.item &&
        typeof (e.item as { x?: unknown }).x === 'number' &&
        typeof (e.item as { z?: unknown }).z === 'number'
    );
    if (items.length === 0) return null;
    return {
      sourceName: typeof parsed.sourceName === 'string' ? parsed.sourceName : 'Projet',
      copiedAt: typeof parsed.copiedAt === 'string' ? parsed.copiedAt : new Date().toISOString(),
      center: {
        x: finite(parsed.center?.x),
        z: finite(parsed.center?.z)
      },
      items: items.slice(0, MAX_CLIPBOARD_ITEMS),
      assets: Array.isArray(parsed.assets) ? (parsed.assets as AssetMeta[]) : []
    };
  } catch {
    return null;
  }
}

export function clearClipboard(): void {
  try {
    localStorage.removeItem(CLIPBOARD_KEY);
  } catch {
    /* ignoré */
  }
}

export interface PasteResult {
  furniture: FurnitureItem[];
  freePanels: FreePanelItem[];
  zones: SpaceZone[];
  /** Liste d'assets du projet complétée des visuels manquants. */
  assets: AssetMeta[];
  added: number;
}

/** Colle le presse-papiers dans un projet, centré au centre de l'espace par défaut. */
export function pasteIntoProject(
  project: SpaceProject,
  payload: ClipboardPayload,
  target?: { x: number; z: number }
): PasteResult {
  const rv = resolveVenue(project.venue);
  const bounds = getRoomBounds(rv);
  const dest = target ?? { x: 0, z: 0 };
  const dx = dest.x - payload.center.x;
  const dz = dest.z - payload.center.z;
  const result: PasteResult = {
    furniture: [],
    freePanels: [],
    zones: [],
    assets: [...(project.assets ?? [])],
    added: 0
  };
  const knownAssets = new Set(result.assets.map((a) => a.id));
  for (const asset of payload.assets) {
    if (!knownAssets.has(asset.id)) {
      result.assets.push({ ...asset });
      knownAssets.add(asset.id);
    }
  }
  const clampToRoom = (x: number, z: number, w: number, d: number) => {
    const cx = Math.max(bounds.minX + w / 2, Math.min(bounds.maxX - w / 2, x));
    const cz = Math.max(bounds.minZ + d / 2, Math.min(bounds.maxZ - d / 2, z));
    return { x: Math.round(cx * 100) / 100, z: Math.round(cz * 100) / 100 };
  };
  for (const entry of payload.items) {
    if (entry.type === 'furniture') {
      const src = entry.item;
      const x = round2(src.x + dx);
      const z = round2(src.z + dz);
      const bounded = clampPlacement(rv, x, z);
      const clamped = clampToRoom(bounded.x, bounded.z, src.width, src.depth);
      result.furniture.push({
        ...structuredCloneish(src),
        id: makeId('fur'),
        x: clamped.x,
        z: clamped.z,
        hidden: false,
        locked: false,
        groupId: null
      });
      result.added += 1;
    } else if (entry.type === 'freePanel') {
      const src = entry.item;
      const bounded = clampPlacement(rv, src.x + dx, src.z + dz);
      const clamped = clampToRoom(bounded.x, bounded.z, Math.max(0.2, src.width), Math.max(0.2, src.depth));
      result.freePanels.push({
        ...structuredCloneish(src),
        id: makeId('fpl'),
        x: clamped.x,
        z: clamped.z,
        hidden: false,
        locked: false,
        groupId: null
      });
      result.added += 1;
    } else {
      const src = entry.item;
      const clamped = clampToRoom(src.x + dx, src.z + dz, src.width, src.depth);
      result.zones.push({
        ...structuredCloneish(src),
        id: makeId('zone'),
        x: clamped.x,
        z: clamped.z
      });
      result.added += 1;
    }
  }
  return result;
}

/** Résumé lisible du presse-papiers : « 3 éléments · Espace Phase 2 ». */
export function clipboardSummary(payload: ClipboardPayload): string {
  const n = payload.items.length;
  return `${n} élément${n > 1 ? 's' : ''} de « ${payload.sourceName} »`;
}

/** Taille approximative du presse-papiers stocké (octets). */
export function clipboardBytes(): number {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(CLIPBOARD_KEY) : null;
    return raw ? raw.length * 2 : 0;
  } catch {
    return 0;
  }
}

/**
 * Supprime le presse-papiers s'il est illisible, vide ou plus vieux que
 * `maxAgeDays` jours (orphelin). Renvoie true si quelque chose a été purgé.
 */
export function purgeOrphanClipboard(
  now: Date = new Date(),
  maxAgeDays = 7
): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(CLIPBOARD_KEY);
    if (!raw) return false;
    let parsed: Partial<ClipboardPayload> | null = null;
    try {
      parsed = JSON.parse(raw) as Partial<ClipboardPayload>;
    } catch {
      parsed = null;
    }
    const at = parsed?.copiedAt ? new Date(parsed.copiedAt).getTime() : NaN;
    const stale = !Number.isFinite(at) || now.getTime() - at > maxAgeDays * 86_400_000;
    const empty = !parsed || !Array.isArray(parsed.items) || parsed.items.length === 0;
    if (stale || empty) {
      localStorage.removeItem(CLIPBOARD_KEY);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
