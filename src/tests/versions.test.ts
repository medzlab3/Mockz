import { beforeEach, describe, expect, it } from 'vitest';
import {
  deleteVersion,
  getVersion,
  listVersions,
  MAX_VERSIONS,
  renameVersion,
  restoreProjectFromVersion,
  saveVersion,
  versionsStorageKey
} from '../space/versions';
import { createDefaultSpaceProject } from '../space/types';
import { createFurnitureItem } from '../space/furniture';

class MemoryStorage {
  private map = new Map<string, string>();
  limit = Infinity;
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
    const val = String(v);
    if (val.length > this.limit) throw new Error('QuotaExceededError');
    this.map.set(k, val);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  clear() {
    this.map.clear();
    this.limit = Infinity;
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
  const p = createDefaultSpaceProject('proj-1');
  p.name = 'Stand Salon';
  p.furniture = [createFurnitureItem('table', 't1', 0, 0, 0)];
  return p;
}

describe('historique de versions nommées', () => {
  it('enregistre une version avec aperçu, nom et date', () => {
    const p = sample();
    const now = new Date('2026-12-29T10:00:00Z');
    const v = saveVersion(p, 'Avant salon', 'data:image/jpeg;base64,AAAA', now);
    expect(v.id.startsWith('ver_')).toBe(true);
    expect(v.preview).toBe('data:image/jpeg;base64,AAAA');
    const list = listVersions('proj-1');
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Avant salon', createdAt: now.toISOString() });
    // Copie profonde : modifier le projet après coup n'altère pas la version.
    p.furniture![0].x = 99;
    p.name = 'Modifié';
    const stored = getVersion('proj-1', v.id)!;
    expect(stored.project.name).toBe('Stand Salon');
    expect(stored.project.furniture?.[0].x).toBe(0);
    // Les autres projets sont isolés.
    expect(listVersions('proj-2')).toEqual([]);
  });

  it('nomme par défaut et plafonne à 12 versions (les plus récentes)', () => {
    const p = sample();
    for (let i = 1; i <= MAX_VERSIONS + 3; i += 1) {
      saveVersion(p, i === 1 ? '' : `V${i}`, null, new Date(2026, 0, i));
    }
    const list = listVersions('proj-1');
    expect(list).toHaveLength(MAX_VERSIONS);
    expect(list[0].name).toBe(`V${MAX_VERSIONS + 3}`);
    expect(list[MAX_VERSIONS - 1].name).toBe(`V4`);
    expect(listVersions('proj-1').some((v) => v.name === 'Version 1')).toBe(false);
  });

  it('renomme et supprime une version', () => {
    const p = sample();
    const v = saveVersion(p, 'Brouillon', null);
    renameVersion('proj-1', v.id, '  Plan validé client  ');
    expect(listVersions('proj-1')[0].name).toBe('Plan validé client');
    deleteVersion('proj-1', v.id);
    expect(listVersions('proj-1')).toEqual([]);
  });

  it('restaure une version en gardant l’identifiant et le lien de partage courants', () => {
    const p = sample();
    const v = saveVersion(p, 'Version OK', null);
    const current = createDefaultSpaceProject('proj-1');
    current.name = 'Nom actuel';
    current.share = { shareId: 'abc123', publishedAt: '2026-12-01T00:00:00Z', version: 3 };
    const restored = restoreProjectFromVersion(current, getVersion('proj-1', v.id)!, new Date('2026-12-30T08:00:00Z'));
    expect(restored.id).toBe('proj-1');
    expect(restored.name).toBe('Stand Salon');
    expect(restored.furniture).toHaveLength(1);
    expect(restored.share).toEqual(current.share);
    expect(restored.updatedAt).toBe('2026-12-30T08:00:00.000Z');
  });

  it('retire les aperçus quand le quota de stockage est atteint', () => {
    const p = sample();
    storage.limit = 2200;
    const bigPreview = `data:image/jpeg;base64,${'A'.repeat(20000)}`;
    const v = saveVersion(p, 'Grande capture', bigPreview);
    const stored = getVersion('proj-1', v.id);
    expect(stored).not.toBeNull();
    expect(stored?.preview).toBeNull();
    expect(storage.getItem(versionsStorageKey('proj-1'))?.length ?? 0).toBeLessThanOrEqual(2200);
  });
});
