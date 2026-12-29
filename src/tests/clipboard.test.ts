import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildClipboard,
  clipboardSummary,
  pasteIntoProject,
  readClipboard,
  writeClipboard
} from '../space/clipboard';
import { createDefaultSpaceProject, DEFAULT_VENUE } from '../space/types';
import { createFurnitureItem, createFreePanelItem } from '../space/furniture';
import { createZone } from '../space/planData';

class MemoryStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return Array.from(this.map.keys())[i] ?? null;
  }
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}

const storage = new MemoryStorage();

beforeEach(() => {
  storage.clear();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true
  });
});

function project(id: string, name: string) {
  const p = createDefaultSpaceProject(id);
  p.name = name;
  p.venue = { ...DEFAULT_VENUE, area: 24, aspect: 1.5 };
  return p;
}

function sampleSource() {
  const p = project('src', 'Espace source');
  const b1 = createFurnitureItem('bench', 'b1', -1, 0, 0);
  const b2 = createFurnitureItem('bench', 'b2', 1, 0, 0);
  const panel = createFreePanelItem('fp1', 0, 1, 0);
  const zone = createZone({ name: 'Accueil', color: '#ffc300' }, 0, -1, 2, 1);
  p.furniture = [b1, b2];
  p.freePanels = [panel];
  p.zones = [zone];
  p.assets = [
    { id: 'a1', name: 'logo.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true }
  ];
  return { p, b1, b2, panel, zone };
}

describe('presse-papiers entre projets', () => {
  it('copie une sélection (mobilier, panneau, zone) et son résumé', () => {
    const { p, b1, b2, panel, zone } = sampleSource();
    const clip = buildClipboard(p, {
      furnitureIds: [b1.id, b2.id],
      freePanelIds: [panel.id],
      zoneIds: [zone.id]
    });
    expect(clip?.items.map((e) => e.type)).toEqual(['furniture', 'furniture', 'freePanel', 'zone']);
    expect(clip?.sourceName).toBe('Espace source');
    expect(clip?.assets).toHaveLength(1);
    expect(clipboardSummary(clip!)).toBe('4 éléments de « Espace source »');
    expect(buildClipboard(p, {})).toBeNull();
    // Copie profonde : modifier la source n'altère pas le presse-papiers.
    p.furniture![0].x = 99;
    expect((clip!.items[0].item as { x: number }).x).toBe(-1);
  });

  it('enregistre et relit le presse-papiers', () => {
    const { p, b1, b2 } = sampleSource();
    const clip = buildClipboard(p, { furnitureIds: [b1.id, b2.id] })!;
    writeClipboard(clip);
    const back = readClipboard();
    expect(back?.items).toHaveLength(2);
    expect(back?.center).toEqual(clip.center);
    expect(back?.assets[0].id).toBe('a1');
    expect(readClipboard()?.sourceName).toBe('Espace source');
    storage.setItem('mockz-space-clipboard-v1', 'pas du json');
    expect(readClipboard()).toBeNull();
  });

  it('colle dans un autre projet : nouveaux ids, décalage, bornes, assets fusionnés', () => {
    const { p, b1, b2, panel, zone } = sampleSource();
    const clip = buildClipboard(p, {
      furnitureIds: [b1.id, b2.id],
      freePanelIds: [panel.id],
      zoneIds: [zone.id]
    })!;
    const target = project('dst', 'Espace cible');
    target.assets = [
      { id: 'a1', name: 'logo.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true },
      { id: 'a2', name: 'photo.jpg', mime: 'image/jpeg', width: 400, height: 300, hasAlpha: false }
    ];
    const res = pasteIntoProject(target, clip, { x: 0, z: 0 });
    expect(res.added).toBe(4);
    expect(res.furniture).toHaveLength(2);
    expect(res.freePanels).toHaveLength(1);
    expect(res.zones).toHaveLength(1);
    expect(res.assets).toHaveLength(2);
    const f = res.furniture[0];
    expect(f.id).not.toBe(b1.id);
    expect(f.x).toBeCloseTo(-1 - clip.center.x, 2);
    expect(f.z).toBeCloseTo(-clip.center.z, 2);
    expect(f.locked).toBe(false);
    expect(f.hidden).toBe(false);
    expect(res.zones[0].id).not.toBe(zone.id);
    // Décalage demandé : tout se décale de +1 en X.
    const shifted = pasteIntoProject(target, clip, { x: 1, z: 0 });
    expect(shifted.furniture[0].x).toBeCloseTo(-1 + (1 - clip.center.x), 2);
    expect(shifted.furniture[0].z).toBeCloseTo(0 - clip.center.z, 2);
    // Hors de l'enceinte : borné dans la pièce (6 × 4 → x ±3, z ±2).
    const far = pasteIntoProject(target, clip, { x: 50, z: 50 });
    for (const item of far.furniture) {
      expect(item.x).toBeLessThanOrEqual(3);
      expect(item.x).toBeGreaterThanOrEqual(-3);
      expect(item.z).toBeLessThanOrEqual(2);
      expect(item.z).toBeGreaterThanOrEqual(-2);
    }
  });

  it('fusionne les métadonnées d’assets manquantes sans doublon', () => {
    const { p, b1 } = sampleSource();
    p.assets.push({ id: 'a2', name: 'photo.jpg', mime: 'image/jpeg', width: 400, height: 300, hasAlpha: false });
    const clip = buildClipboard(p, { furnitureIds: [b1.id] })!;
    const target = project('dst', 'Cible');
    target.assets = [p.assets[0]];
    const res = pasteIntoProject(target, clip);
    expect(res.assets.map((a) => a.id).sort()).toEqual(['a1', 'a2']);
  });
});
