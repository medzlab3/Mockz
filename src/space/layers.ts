import type {
  FreePanelItem,
  FurnitureItem,
  FurnitureKind,
  LayerId,
  LayerState,
  LayerStates,
  SpaceProject
} from './types';
import { FURNITURE_SPECS } from './furniture';

/** Calques du catalogue : une famille d'éléments par calque. */
export interface LayerDef {
  id: LayerId;
  label: string;
  hint: string;
}

export const LAYER_IDS: LayerId[] = ['mobilier', 'scene', 'decor', 'circulation', 'stand'];

export const LAYERS: LayerDef[] = [
  { id: 'mobilier', label: 'Mobilier', hint: 'Tables, comptoirs, vitrines, étagères, bancs, buffets' },
  { id: 'scene', label: 'Scène', hint: 'Estrades, écrans, enceintes, paillotes, figurants, arches' },
  { id: 'decor', label: 'Déco', hint: 'Végétal, kakémonos, lumières, lettrages, logos' },
  { id: 'circulation', label: 'Sol', hint: 'Tapis, routes, pavés, gazon, barrières' },
  { id: 'stand', label: 'Stand', hint: 'Panneaux libres et cloisons' }
];

const LAYER_SET = new Set<string>(LAYER_IDS);

/** Calque d'un élément du catalogue (d'après la famille de sa fiche). */
export function furnitureLayer(kind: FurnitureKind): LayerId {
  const group = FURNITURE_SPECS[kind]?.group;
  return group && LAYER_SET.has(group) ? (group as LayerId) : 'mobilier';
}

/** Les panneaux libres forment le calque « Stand ». */
export function freePanelLayer(): LayerId {
  return 'stand';
}

export function getLayerState(layers: LayerStates | undefined, id: LayerId): LayerState {
  const raw = layers?.[id];
  return {
    visible: raw?.visible !== false,
    locked: raw?.locked === true
  };
}

export function isLayerVisible(layers: LayerStates | undefined, id: LayerId): boolean {
  return getLayerState(layers, id).visible;
}

export function isLayerLocked(layers: LayerStates | undefined, id: LayerId): boolean {
  return getLayerState(layers, id).locked;
}

/** Filtre les calques relus d'un projet enregistré (bornes et clés connues). */
export function sanitizeLayers(raw: unknown): LayerStates {
  if (!raw || typeof raw !== 'object') return {};
  const out: LayerStates = {};
  for (const id of LAYER_IDS) {
    const entry = (raw as Record<string, unknown>)[id];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as { visible?: unknown; locked?: unknown };
    out[id] = {
      visible: e.visible !== false,
      locked: e.locked === true
    };
  }
  return out;
}

/** Inverse un drapeau d'un calque et renvoie un nouvel objet. */
export function toggleLayerFlag(
  layers: LayerStates | undefined,
  id: LayerId,
  flag: 'visible' | 'locked'
): LayerStates {
  const cur = getLayerState(layers, id);
  const next: LayerState =
    flag === 'visible' ? { ...cur, visible: !cur.visible } : { ...cur, locked: !cur.locked };
  return { ...(layers ?? {}), [id]: next };
}

/**
 * Applique les calques aux éléments (fusionne l'état du calque avec les
 * drapeaux individuels). Renvoie le tableau d'origine s'il n'y a rien à changer,
 * pour ne pas casser les mémoïsations React.
 */
export function withLayerFlags(
  furniture: FurnitureItem[],
  layers: LayerStates | undefined
): FurnitureItem[] {
  if (!layers) return furniture;
  if (LAYER_IDS.every((id) => !layers[id])) return furniture;
  let changed = false;
  const next = furniture.map((item) => {
    const state = layers[furnitureLayer(item.kind)];
    if (!state) return item;
    const hidden = !!item.hidden || state.visible === false;
    const locked = !!item.locked || state.locked === true;
    if (hidden === !!item.hidden && locked === !!item.locked) return item;
    changed = true;
    return { ...item, hidden, locked };
  });
  return changed ? next : furniture;
}

export function withPanelLayerFlags(
  panels: FreePanelItem[],
  layers: LayerStates | undefined
): FreePanelItem[] {
  const state = layers?.stand;
  if (!state) return panels;
  let changed = false;
  const next = panels.map((item) => {
    const hidden = !!item.hidden || state.visible === false;
    const locked = !!item.locked || state.locked === true;
    if (hidden === !!item.hidden && locked === !!item.locked) return item;
    changed = true;
    return { ...item, hidden, locked };
  });
  return changed ? next : panels;
}

/** Un élément est-il masqué par son calque ? (pour le plan 2D, les mesures, l'export) */
export function layerHidesFurniture(
  item: Pick<FurnitureItem, 'kind'>,
  layers: LayerStates | undefined
): boolean {
  return !isLayerVisible(layers, furnitureLayer(item.kind));
}

export function layerLocksFurniture(
  item: Pick<FurnitureItem, 'kind' | 'locked'>,
  layers: LayerStates | undefined
): boolean {
  return !!item.locked || isLayerLocked(layers, furnitureLayer(item.kind));
}

export function layerHidesPanel(
  item: Pick<FreePanelItem, 'hidden'>,
  layers: LayerStates | undefined
): boolean {
  return !!item.hidden || !isLayerVisible(layers, 'stand');
}

export function layerLocksPanel(
  item: Pick<FreePanelItem, 'locked'>,
  layers: LayerStates | undefined
): boolean {
  return !!item.locked || isLayerLocked(layers, 'stand');
}

/** Nombre d'éléments par calque (pour l'affichage du volet Calques). */
export function layerCounts(
  project: Pick<SpaceProject, 'furniture' | 'freePanels'>
): Record<LayerId, number> {
  const counts: Record<LayerId, number> = {
    mobilier: 0,
    scene: 0,
    decor: 0,
    circulation: 0,
    stand: 0
  };
  for (const item of project.furniture ?? []) counts[furnitureLayer(item.kind)] += 1;
  counts.stand += (project.freePanels ?? []).length;
  return counts;
}

/** Tous les calques visibles (les verrous sont conservés). */
export function showAllLayers(layers: LayerStates | undefined): LayerStates {
  const out: LayerStates = {};
  for (const id of LAYER_IDS) {
    const st = getLayerState(layers, id);
    out[id] = { visible: true, locked: st.locked };
  }
  return out;
}

/** Verrouille tous les calques. */
export function lockAllLayers(layers: LayerStates | undefined): LayerStates {
  const out: LayerStates = {};
  for (const id of LAYER_IDS) {
    out[id] = { visible: getLayerState(layers, id).visible, locked: true };
  }
  return out;
}

/** Déverrouille tous les calques. */
export function unlockAllLayers(layers: LayerStates | undefined): LayerStates {
  const out: LayerStates = {};
  for (const id of LAYER_IDS) {
    const st = getLayerState(layers, id);
    out[id] = { visible: st.visible, locked: false };
  }
  return out;
}

export interface LayerMetaEntry {
  name?: string;
  order?: number;
}

export function layerDisplayName(id: LayerId, meta?: Record<string, LayerMetaEntry>): string {
  const custom = meta?.[id]?.name?.trim();
  if (custom) return custom.slice(0, 30);
  return LAYERS.find((l) => l.id === id)?.label ?? id;
}

/** Ordre d'affichage des calques (meta.order puis ordre par défaut). */
export function orderedLayerIds(meta?: Record<string, LayerMetaEntry>): LayerId[] {
  return [...LAYER_IDS].sort((a, b) => {
    const oa = meta?.[a]?.order ?? LAYER_IDS.indexOf(a);
    const ob = meta?.[b]?.order ?? LAYER_IDS.indexOf(b);
    return oa - ob;
  });
}

/** Renomme un calque. */
export function renameLayerMeta(
  meta: Record<string, LayerMetaEntry> | undefined,
  id: LayerId,
  name: string
): Record<string, LayerMetaEntry> {
  return { ...(meta ?? {}), [id]: { ...(meta?.[id] ?? {}), name: name.trim().slice(0, 30) || undefined } };
}

/** Déplace un calque d'un cran dans l'ordre (delta -1 haut, +1 bas). */
export function moveLayerMeta(
  meta: Record<string, LayerMetaEntry> | undefined,
  id: LayerId,
  delta: number
): Record<string, LayerMetaEntry> {
  const order = orderedLayerIds(meta);
  const i = order.indexOf(id);
  const j = Math.max(0, Math.min(order.length - 1, i + delta));
  if (i === -1 || i === j) return { ...(meta ?? {}) };
  order.splice(i, 1);
  order.splice(j, 0, id);
  const next: Record<string, LayerMetaEntry> = { ...(meta ?? {}) };
  order.forEach((lid, idx) => {
    next[lid] = { ...(next[lid] ?? {}), order: idx };
  });
  return next;
}

/**
 * Règles d'affichage pour l'export : retire les éléments masqués, des calques
 * masqués et, si demandé, les figurants.
 */
export function furnitureForExport<T extends { kind: string; hidden?: boolean }>(
  furniture: T[],
  layers: LayerStates | undefined,
  hideFigures = false
): T[] {
  return furniture.filter((f) => {
    if (f.hidden) return false;
    if (!isLayerVisible(layers, furnitureLayer(f.kind as Parameters<typeof furnitureLayer>[0]))) return false;
    if (hideFigures && f.kind === 'figure') return false;
    return true;
  });
}
