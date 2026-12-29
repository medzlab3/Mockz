import { describe, expect, it } from 'vitest';
import {
  furnitureLayer,
  freePanelLayer,
  getLayerState,
  isLayerLocked,
  isLayerVisible,
  LAYERS,
  layerCounts,
  layerHidesFurniture,
  layerLocksFurniture,
  sanitizeLayers,
  toggleLayerFlag,
  withLayerFlags,
  withPanelLayerFlags
} from '../space/layers';
import { createFurnitureItem } from '../space/furniture';
import { createDefaultSpaceProject } from '../space/types';

describe('calques du catalogue (visibilité et verrouillage)', () => {
  it('range chaque famille du catalogue dans son calque', () => {
    expect(furnitureLayer('table')).toBe('mobilier');
    expect(furnitureLayer('bench')).toBe('mobilier');
    expect(furnitureLayer('stage')).toBe('scene');
    expect(furnitureLayer('figure')).toBe('scene');
    expect(furnitureLayer('plant')).toBe('decor');
    expect(furnitureLayer('kakemono')).toBe('decor');
    expect(furnitureLayer('carpet')).toBe('circulation');
    expect(furnitureLayer('pavement')).toBe('circulation');
    expect(freePanelLayer()).toBe('stand');
    expect(LAYERS.map((l) => l.id)).toEqual(['mobilier', 'scene', 'decor', 'circulation', 'stand']);
  });

  it('donne un état par défaut visible et déverrouillé', () => {
    expect(getLayerState(undefined, 'decor')).toEqual({ visible: true, locked: false });
    expect(getLayerState({ decor: { visible: false, locked: true } }, 'decor')).toEqual({
      visible: false,
      locked: true
    });
    expect(isLayerVisible(undefined, 'scene')).toBe(true);
    expect(isLayerLocked({ scene: { visible: true, locked: true } }, 'scene')).toBe(true);
  });

  it('masque et verrouille les éléments d’un calque, sans toucher les autres', () => {
    const table = createFurnitureItem('table', 't1', 0, 0, 0);
    const plant = createFurnitureItem('plant', 'p1', 1, 0, 0);
    const list = [table, plant];
    expect(withLayerFlags(list, undefined)).toBe(list);
    expect(withLayerFlags(list, { decor: { visible: true, locked: false } })).toBe(list);

    const masked = withLayerFlags(list, { decor: { visible: false, locked: false } });
    expect(masked).not.toBe(list);
    expect(masked[0]).toBe(table);
    expect(masked[1].hidden).toBe(true);
    expect(masked[1].locked).toBe(false);

    const locked = withLayerFlags(list, { mobilier: { visible: true, locked: true } });
    expect(locked[0].locked).toBe(true);
    expect(locked[1]).toBe(plant);
  });

  it('applique le calque Stand aux panneaux libres', () => {
    const panels = [
      { id: 'fp1', x: 0, z: 0, rotation: 0, width: 1, height: 2, depth: 0.1, locked: false, hidden: false }
    ] as never;
    expect(withPanelLayerFlags(panels, undefined)).toBe(panels);
    const masked = withPanelLayerFlags(panels, { stand: { visible: false, locked: true } });
    expect(masked[0].hidden).toBe(true);
    expect(masked[0].locked).toBe(true);
  });

  it('bascule les drapeaux d’un calque', () => {
    const off = toggleLayerFlag(undefined, 'decor', 'visible');
    expect(off.decor).toEqual({ visible: false, locked: false });
    const lock = toggleLayerFlag(off, 'decor', 'locked');
    expect(lock.decor).toEqual({ visible: false, locked: true });
    const on = toggleLayerFlag(lock, 'decor', 'visible');
    expect(on.decor).toEqual({ visible: true, locked: true });
  });

  it('nettoie les calques relus d’un projet', () => {
    const clean = sanitizeLayers({
      decor: { visible: false, locked: 'oui' },
      inconnu: { visible: false },
      scene: 'nawak'
    });
    expect(clean).toEqual({ decor: { visible: false, locked: false } });
    expect(sanitizeLayers(null)).toEqual({});
  });

  it('compte les éléments par calque et répond aux questions de calque', () => {
    const project = createDefaultSpaceProject('l1');
    project.furniture = [
      createFurnitureItem('table', 'a', 0, 0, 0),
      createFurnitureItem('bench', 'b', 0, 0, 0),
      createFurnitureItem('plant', 'c', 0, 0, 0)
    ];
    project.freePanels = [{ id: 'fp', x: 0, z: 0, rotation: 0, width: 1, height: 2, depth: 0.1 } as never];
    expect(layerCounts(project)).toEqual({
      mobilier: 2,
      scene: 0,
      decor: 1,
      circulation: 0,
      stand: 1
    });
    const layers = { decor: { visible: false, locked: true } };
    const plant = project.furniture[2];
    expect(layerHidesFurniture(plant, layers)).toBe(true);
    expect(layerHidesFurniture(project.furniture[0], layers)).toBe(false);
    expect(layerLocksFurniture(plant, layers)).toBe(true);
    expect(layerLocksFurniture(project.furniture[0], layers)).toBe(false);
  });
});
