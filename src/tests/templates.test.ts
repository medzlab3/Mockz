import { beforeEach, describe, expect, it } from 'vitest';
import {
  addTemplate,
  extractTemplate,
  instantiateTemplate,
  loadTemplates,
  MAX_TEMPLATES,
  removeTemplate,
  renameTemplate,
  sanitizeTemplate,
  templateEnvelope
} from '../space/templates';
import { createDefaultSpaceProject } from '../space/types';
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

function sample() {
  const p = createDefaultSpaceProject('src');
  const b1 = createFurnitureItem('bench', 'b1', -1, 0, 0);
  const b2 = createFurnitureItem('bench', 'b2', 1, 0.5, 0);
  const table = createFurnitureItem('table', 't1', 2, 0, 0);
  const panel = createFreePanelItem('fp1', 0, -1, 0);
  const zone = createZone({ name: 'Bar', color: '#e0664a' }, 0, 0, 2, 1.5);
  p.furniture = [b1, b2, table];
  p.freePanels = [panel];
  p.zones = [zone];
  return { p, b1, b2, table, panel, zone };
}

describe('modèles d’aménagement réutilisables', () => {
  it('extrait une sélection en positions relatives au centre', () => {
    const { p, b1, b2 } = sample();
    const tpl = extractTemplate('Coin bar', p, { furnitureIds: [b1.id, b2.id] });
    expect(tpl).not.toBeNull();
    expect(tpl?.name).toBe('Coin bar');
    expect(tpl?.entries).toHaveLength(2);
    // Bancs à x −1 / +1 (largeur 1,6) et z 0 / 0,5 (profondeur 0,6) :
    // encombrement 3,6 × 1,1, centre (0 ; 0,25).
    expect(tpl?.width).toBeCloseTo(3.6, 2);
    expect(tpl?.depth).toBeCloseTo(1.1, 2);
    const entries = tpl!.entries as Array<{ dx: number; dz: number; item: Record<string, unknown> }>;
    expect(entries[0].dx).toBeCloseTo(-1, 5);
    expect(entries[0].dz).toBeCloseTo(-0.25, 5);
    expect(entries[1].dx).toBeCloseTo(1, 5);
    expect(entries[1].dz).toBeCloseTo(0.25, 5);
    expect(entries[0].item.id).toBeUndefined();
    expect(entries[0].item.x).toBeUndefined();
    expect(entries[0].item.kind).toBe('bench');
  });

  it('extrait aussi panneaux libres et zones, et refuse une sélection vide', () => {
    const { p, panel, zone, table } = sample();
    const tpl = extractTemplate('Ensemble', p, {
      furnitureIds: [table.id],
      freePanelIds: [panel.id],
      zoneIds: [zone.id]
    });
    expect(tpl?.entries.map((e) => e.type)).toEqual(['furniture', 'freePanel', 'zone']);
    expect(extractTemplate('Vide', p, {})).toBeNull();
  });

  it('instancie le modèle avec de nouveaux ids, décalé au centre demandé', () => {
    const { p, b1, b2 } = sample();
    const tpl = extractTemplate('Coin bar', p, { furnitureIds: [b1.id, b2.id] })!;
    const out = instantiateTemplate(tpl, { center: { x: 2, z: 1 } });
    expect(out.furniture).toHaveLength(2);
    expect(out.furniture[0].id).not.toBe(b1.id);
    expect(out.furniture[0].id.startsWith('fur_')).toBe(true);
    expect(out.furniture[0].x).toBeCloseTo(1, 5);
    expect(out.furniture[0].z).toBeCloseTo(0.75, 5);
    expect(out.furniture[1].x).toBeCloseTo(3, 5);
    expect(out.furniture[1].z).toBeCloseTo(1.25, 5);
    expect(out.furniture[0].hidden).toBe(false);
    expect(out.furniture[0].locked).toBe(false);
    expect(out.furniture[0].groupId).toBeNull();
    // Bornage fourni par l'appelant.
    const clamped = instantiateTemplate(tpl, {
      center: { x: 2, z: 1 },
      clamp: () => ({ x: 0, z: 0 })
    });
    expect(clamped.furniture.every((f) => f.x === 0 && f.z === 0)).toBe(true);
    expect(templateEnvelope(tpl.entries).width).toBeCloseTo(3.6, 2);
  });

  it('nettoie un modèle relu (types invalides écartés)', () => {
    const { p, b1, b2 } = sample();
    const tpl = extractTemplate('Coin bar', p, { furnitureIds: [b1.id, b2.id] })!;
    const round = sanitizeTemplate(JSON.parse(JSON.stringify(tpl)));
    expect(round?.entries).toHaveLength(2);
    expect(round?.name).toBe('Coin bar');
    expect(sanitizeTemplate({ id: 'x', entries: [{ type: 'furniture', item: { kind: 'inconnu' } }] })).toBeNull();
    expect(sanitizeTemplate({ id: 'x', entries: 'nope' })).toBeNull();
    expect(sanitizeTemplate(null)).toBeNull();
  });

  it('enregistre, renomme, supprime et plafonne les modèles', () => {
    expect(loadTemplates()).toEqual([]);
    const { p, b1 } = sample();
    const tpl = extractTemplate('Solo', p, { furnitureIds: [b1.id] })!;
    addTemplate(tpl);
    expect(loadTemplates().map((t) => t.name)).toEqual(['Solo']);
    renameTemplate(tpl.id, 'Solo banc');
    expect(loadTemplates()[0].name).toBe('Solo banc');
    removeTemplate(tpl.id);
    expect(loadTemplates()).toEqual([]);
    for (let i = 0; i < MAX_TEMPLATES + 5; i += 1) {
      addTemplate({ ...tpl, id: `tpl_${i}`, name: `Modèle ${i}` });
    }
    expect(loadTemplates()).toHaveLength(MAX_TEMPLATES);
  });
});
