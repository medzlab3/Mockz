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
