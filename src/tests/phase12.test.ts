import { beforeEach, describe, expect, it } from 'vitest';
import {
  getVersion,
  listVersions,
  purgeOrphanVersions,
  saveBackupVersion,
  saveVersion
} from '../space/versions';
import { clearClipboard, purgeOrphanClipboard, writeClipboard } from '../space/clipboard';
import {
  addTemplate,
  readTemplateUsage,
  removeTemplate,
  touchTemplateUsage,
  unusedTemplateIds,
  loadTemplates,
  type SpaceTemplate
} from '../space/templates';
import { estimateMockzStorage, formatStorageSize } from '../utils/storageUsage';
import {
  USAGE_NOTES,
  hasSeenUsageNote,
  markUsageNoteSeen
} from '../space/usageNotes';
import type { SpaceProject } from '../space/types';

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
    clear: () => data.clear(),
    data
  };
}

function project(id = 'spc-a'): SpaceProject {
  return {
    schemaVersion: 1,
    id,
    name: 'Projet test',
    venue: { shape: 'rect', width: 6, depth: 4, wallHeight: 2.6 } as never,
    runs: [],
    stands: [],
    tour: { eyeHeight: 1.6, speed: 0.6, waypoints: [] },
    views: [],
    ambience: 'studio',
    assets: [],
    furniture: [],
    freePanels: [],
    updatedAt: '2026-12-29T10:00:00.000Z'
  } as unknown as SpaceProject;
}

function template(id: string, createdAt: string): SpaceTemplate {
  return {
    id,
    name: id,
    createdAt,
    updatedAt: createdAt,
    width: 2,
    depth: 2,
    entries: []
  };
}

let store: ReturnType<typeof memoryStorage>;

beforeEach(() => {
  store = memoryStorage();
  (globalThis as unknown as { localStorage: unknown }).localStorage = store;
});

describe('raccourcis et sauvegardes automatiques (12.1, 12.2)', () => {
  it('crée une sauvegarde automatique de secours avant restauration ou import', () => {
    const p = project();
    saveVersion(p, 'Version utilisateur');
    const backup = saveBackupVersion(p, 'avant restauration « Version utilisateur »', new Date('2026-12-29T11:00:00.000Z'));
    expect(backup).not.toBeNull();
    expect(backup?.name).toContain('Sauvegarde · avant restauration');
    const list = listVersions(p.id);
    expect(list).toHaveLength(2);
    expect(list[0].auto).toBe(true);
    expect(list[0].locked).toBe(false);
    expect(list[1].auto).toBe(false);
    expect(getVersion(p.id, backup!.id)?.auto).toBe(true);
  });

  it('retire la plus ancienne sauvegarde automatique quand le quota est atteint', () => {
    const p = project();
    for (let i = 0; i < 12; i += 1) {
      saveVersion(p, `V${i}`, null, new Date(2026, 0, i + 1));
    }
    // quota plein (12 versions utilisateur) : une sauvegarde auto évince la plus ancienne
    const b = saveBackupVersion(p, 'avant import .mockz', new Date('2026-12-29T12:00:00.000Z'));
    expect(b).not.toBeNull();
    expect(listVersions(p.id)).toHaveLength(12);
    expect(listVersions(p.id)[0].auto).toBe(true);
    expect(listVersions(p.id).some((v) => v.name === 'V0')).toBe(false);
  });

  it('purge les versions orphelines des projets disparus', () => {
    saveVersion(project('spc-live'), 'Version vivante');
    saveVersion(project('spc-live'), 'Version vivante 2');
    saveVersion(project('spc-gone'), 'Version orpheline');
    const res = purgeOrphanVersions(['spc-live']);
    expect(res.removedKeys).toBe(1);
    expect(res.removedVersions).toBe(1);
    expect(listVersions('spc-gone')).toHaveLength(0);
    expect(listVersions('spc-live')).toHaveLength(2);
  });
});

describe('purge du presse-papiers et des modèles inutilisés (12.3)', () => {
  it('purge un presse-papiers ancien ou invalide', () => {
    writeClipboard({
      sourceName: 'Ancien',
      copiedAt: '2026-12-01T10:00:00.000Z',
      center: { x: 0, z: 0 },
      items: [{ type: 'furniture', item: { id: 'f', x: 0, z: 0, kind: 'armchair' } as never }],
      assets: []
    });
    expect(purgeOrphanClipboard(new Date('2026-12-29T10:00:00.000Z'), 7)).toBe(true);
    expect(store.getItem('mockz-space-clipboard-v1')).toBeNull();
    writeClipboard({
      sourceName: 'Récent',
      copiedAt: '2026-12-28T10:00:00.000Z',
      center: { x: 0, z: 0 },
      items: [{ type: 'furniture', item: { id: 'f', x: 0, z: 0, kind: 'armchair' } as never }],
      assets: []
    });
    expect(purgeOrphanClipboard(new Date('2026-12-29T10:00:00.000Z'), 7)).toBe(false);
    clearClipboard();
    expect(purgeOrphanClipboard()).toBe(false);
  });

  it('suit l’utilisation des modèles et repère les inutilisés', () => {
    const now = new Date('2026-12-29T10:00:00.000Z');
    const oldTpl = template('old', '2026-10-01T10:00:00.000Z');
    const recentTpl = template('recent', '2026-12-28T10:00:00.000Z');
    const usedTpl = template('used', '2026-10-01T10:00:00.000Z');
    touchTemplateUsage('used', new Date('2026-12-20T10:00:00.000Z'));
    expect(readTemplateUsage().used).toBe('2026-12-20T10:00:00.000Z');
    // old : jamais utilisé et créé il y a > 7 jours ; recent : trop récent ; used : utilisé récemment
    expect(unusedTemplateIds([oldTpl, recentTpl, usedTpl], now)).toEqual(['old']);
    expect(unusedTemplateIds([oldTpl, recentTpl, usedTpl], now, 7, 5)).toEqual(['old', 'used']);
    const tpls = addTemplate(oldTpl);
    expect(tpls.some((t) => t.id === 'old')).toBe(true);
    removeTemplate('old');
    expect(loadTemplates().some((t) => t.id === 'old')).toBe(false);
  });

  it('estime l’espace occupé par les données Mockz', () => {
    store.setItem('mockz_space_test', 'abcdef');
    store.setItem('autre_cle', 'zzzzzz');
    const usage = estimateMockzStorage(store);
    expect(usage.keys).toBe(1);
    expect(usage.bytes).toBe(('mockz_space_test'.length + 'abcdef'.length) * 2);
    expect(formatStorageSize(0)).toBe('0 Ko');
    expect(formatStorageSize(2048)).toBe('2 Ko');
    expect(formatStorageSize(2.5 * 1024 * 1024)).toBe('2,5 Mo');
  });
});

describe('notes d’usage (12.4)', () => {
  it('affiche une note une seule fois par section', () => {
    expect(USAGE_NOTES.layers.title).toBe('Calques');
    expect(USAGE_NOTES.brand.text).toContain('contrastes');
    expect(hasSeenUsageNote('layers', store)).toBe(false);
    markUsageNoteSeen('layers', store);
    expect(hasSeenUsageNote('layers', store)).toBe(true);
    expect(hasSeenUsageNote('brand', store)).toBe(false);
  });
});
