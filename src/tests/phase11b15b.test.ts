import { beforeEach, describe, expect, it } from 'vitest';
import {
  MULTI_LAYOUTS,
  defaultMultiView,
  layoutFor,
  loadMultiView,
  multiViewStorageKey,
  normalizeMultiView,
  panesForLayout,
  saveMultiView,
  zoomPose
} from '../space/multiView';
import {
  createCustomLayerMeta,
  customLayerIds,
  layerCounts,
  layerHidesFurniture,
  layerLocksFurniture,
  orderedLayerIds,
  withLayerFlags,
  withPanelLayerFlags,
  showAllLayers,
  lockAllLayers
} from '../space/layers';
import { applyBrandToFreePanel, applyBrandToFreePanels, DEFAULT_BRAND } from '../space/brand';
import { createFurnitureItem } from '../space/furniture';
import type { FreePanelItem, SpaceProject } from '../space/types';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => Array.from(data.keys())[i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear()
  };
}

let store: ReturnType<typeof memoryStorage>;
beforeEach(() => {
  store = memoryStorage();
  (globalThis as unknown as { localStorage: unknown }).localStorage = store;
});

describe('multi-vues : fenêtres, zoom, persistance', () => {
  it('propose 2, 4 et 6 vues et complète les fenêtres par défaut', () => {
    expect(MULTI_LAYOUTS.map((l) => l.id)).toEqual(['2', '4', '6']);
    const base = defaultMultiView();
    expect(base.enabled).toBe(false);
    expect(panesForLayout({ ...base, layout: '2' })).toHaveLength(2);
    expect(panesForLayout({ ...base, layout: '4' })).toHaveLength(4);
    const six = panesForLayout({ ...base, layout: '6', panes: [] });
    expect(six).toHaveLength(6);
    expect(six[0].preset).toBe('perspective');
    expect(layoutFor('6')).toMatchObject({ cols: 3, rows: 2 });
    expect(layoutFor('inconnu').id).toBe('4');
  });

  it('zoome vers le point visé en conservant la cible', () => {
    const pose = { position: [4, 3, 4] as [number, number, number], target: [1, 1, 1] as [number, number, number] };
    const near = zoomPose(pose, 0.5);
    expect(near.target).toEqual([1, 1, 1]);
    expect(near.position[0]).toBeLessThan(pose.position[0]);
    expect(zoomPose(near, 2).position).toEqual(pose.position);
  });

  it('normalise et persiste l’état multi-vues par projet', () => {
    const raw = normalizeMultiView({
      enabled: true,
      layout: '6',
      panes: [
        { id: 'p1', preset: 'top' },
        { id: 'p2', preset: 'inexistant' },
        { id: 'p3', pose: { position: [1, 2, 3], target: [0, 0, 0] } },
        { id: 'p4', pose: { position: ['x', 1, 2], target: [0, 0, 0] } }
      ]
    });
    expect(raw.enabled).toBe(true);
    expect(raw.layout).toBe('6');
    expect(raw.panes).toHaveLength(6);
    expect(raw.panes[1].preset).toBe('perspective');
    expect(raw.panes[2].pose?.position).toEqual([1, 2, 3]);
    expect(raw.panes[3].pose).toBeUndefined();
    saveMultiView('spc-1', raw);
    expect(store.getItem(multiViewStorageKey('spc-1'))).toContain('"layout":"6"');
    expect(loadMultiView('spc-1').enabled).toBe(true);
    expect(loadMultiView('spc-absent').layout).toBe('4');
  });
});

describe('calques libres (11.5b)', () => {
  it('crée un calque libre ordonné, renommable et visible par défaut', () => {
    const created = createCustomLayerMeta(undefined, 'Zone VIP');
    expect(created.id.startsWith('custom-')).toBe(true);
    expect(customLayerIds(created.meta)).toEqual([created.id]);
    const ordered = orderedLayerIds(created.meta);
    expect(ordered[ordered.length - 1]).toBe(created.id);
    const layers = { [created.id]: { visible: true, locked: false } };
    expect(withLayerFlags([], layers)).toEqual([]);
  });

  it('masque, verrouille et compte les éléments rangés dans un calque libre', () => {
    const { id, meta } = createCustomLayerMeta(undefined, 'Zone VIP');
    const inside = createFurnitureItem('table', 't1', 0, 0, 0);
    inside.customLayer = id;
    const other = createFurnitureItem('table', 't2', 0, 0, 0);
    const layers = { [id]: { visible: false, locked: true } };
    expect(layerHidesFurniture(inside, layers)).toBe(true);
    expect(layerLocksFurniture(inside, layers)).toBe(true);
    expect(layerHidesFurniture(other, layers)).toBe(false);
    const flagged = withLayerFlags([inside, other], layers);
    expect(flagged[0].hidden).toBe(true);
    expect(flagged[0].locked).toBe(true);
    expect(flagged[1].hidden).toBeFalsy();
    const project = {
      furniture: [inside, other],
      freePanels: [],
      layerMeta: meta
    } as unknown as SpaceProject;
    const counts = layerCounts(project);
    expect(counts[id]).toBe(1);
    expect(showAllLayers(layers)[id]?.visible).toBe(true);
    expect(lockAllLayers(layers)[id]?.locked).toBe(true);
  });

  it('applique aussi le calque libre aux panneaux libres', () => {
    const { id } = createCustomLayerMeta(undefined, 'Cloisons');
    const panel = {
      id: 'fp1',
      x: 0,
      z: 0,
      rotation: 0,
      width: 1,
      height: 2,
      depth: 0.05,
      material: 'pvc',
      trim: 'none',
      visual: null,
      customLayer: id
    } as FreePanelItem;
    const hidden = withPanelLayerFlags([panel], { [id]: { visible: false, locked: true } });
    expect(hidden[0].hidden).toBe(true);
    expect(hidden[0].locked).toBe(true);
  });
});

describe('teinte des panneaux libres par la charte (11.2b)', () => {
  it('applique la palette à la structure et à l’armature', () => {
    const panel = {
      surfaceColor: null,
      frameColor: null
    } as FreePanelItem;
    const tinted = applyBrandToFreePanel(panel, DEFAULT_BRAND);
    expect(tinted.surfaceColor).toBe(DEFAULT_BRAND.colors[0]);
    expect(tinted.frameColor).toBe(DEFAULT_BRAND.colors[1]);
    expect(applyBrandToFreePanels([panel], DEFAULT_BRAND)[0].surfaceColor).toBe(DEFAULT_BRAND.colors[0]);
  });
});
