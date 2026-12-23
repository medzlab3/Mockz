import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultSpaceProject } from '../space/types';
import { putStoredAsset, getStoredAsset } from '../space/state/assetsStore';
import {
  createSpaceProject,
  deleteSpaceProject,
  duplicateSpaceProject,
  listSpaceProjects,
  loadDraft,
  renameSpaceProject,
  saveDraft,
  updateSpaceProjectClient
} from '../space/state/projectStore';
import {
  buildProjectBundle,
  importProjectBundle,
  previewImportedProject,
  projectBundleFilename,
  SPACE_BUNDLE_FORMAT
} from '../space/state/projectFiles';
import {
  formatWorkspaceKey,
  generateWorkspaceKey,
  isValidWorkspaceKey,
  normalizeWorkspaceKey,
  validateWorkspaceKeyInput,
  WORKSPACE_KEY_LENGTH
} from '../space/cloud/workspace';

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

describe('multi-projets locaux (Mes projets)', () => {
  it('crée, liste, renomme, duplique et supprime des projets isolés', () => {
    const a = createSpaceProject('Stand Orange', 'Orange Togo');
    const b = createSpaceProject('Salon Beauté', 'Belle Co');
    expect(a.id).not.toBe(b.id);
    let list = listSpaceProjects();
    expect(list).toHaveLength(2);
    expect(list.map((p) => p.name)).toEqual(expect.arrayContaining(['Stand Orange', 'Salon Beauté']));
    expect(list.find((p) => p.id === a.id)?.clientName).toBe('Orange Togo');

    renameSpaceProject(a.id, 'Stand Orange — v2');
    updateSpaceProjectClient(a.id, 'Orange');
    expect(loadDraft(a.id)?.name).toBe('Stand Orange — v2');
    expect(loadDraft(a.id)?.clientName).toBe('Orange');

    const copyId = duplicateSpaceProject(a.id);
    expect(copyId).toBeTruthy();
    expect(copyId).not.toBe(a.id);
    const copy = loadDraft(copyId!);
    expect(copy?.name).toBe('Stand Orange — v2 (copie)');
    expect(copy?.share).toBeUndefined();
    expect(copy?.clientName).toBe('Orange');

    deleteSpaceProject(a.id);
    list = listSpaceProjects();
    expect(list.find((p) => p.id === a.id)).toBeUndefined();
    expect(loadDraft(a.id)).toBeNull();
    expect(loadDraft(b.id)).not.toBeNull();
    expect(loadDraft(copyId!)).not.toBeNull();
  });

  it('découvre un ancien brouillon présent sans index', () => {
    const legacy = createDefaultSpaceProject('spc-old');
    legacy.name = 'Ancien projet';
    localStorage.setItem('mockz_space_spc-old', JSON.stringify(legacy));
    const list = listSpaceProjects();
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('spc-old');
    expect(list[0].name).toBe('Ancien projet');
  });

  it('conserve les mises à jour de chaque projet séparément (switch client)', () => {
    const a = createSpaceProject('Projet A');
    const b = createSpaceProject('Projet B');
    const draftA = { ...a, name: 'Projet A modifié', updatedAt: new Date().toISOString() };
    saveDraft(draftA);
    expect(loadDraft(a.id)?.name).toBe('Projet A modifié');
    expect(loadDraft(b.id)?.name).toBe('Projet B');
    const list = listSpaceProjects();
    expect(list.find((p) => p.id === a.id)?.name).toBe('Projet A modifié');
    expect(list.find((p) => p.id === b.id)?.name).toBe('Projet B');
  });
});

describe('sauvegarde / restauration .json complète', () => {
  it('exporte le projet avec ses visuels référencés puis l’importe sous un nouvel id', async () => {
    const project = createSpaceProject('Kakémono client');
    project.assets = [
      {
        id: 'asset-k',
        name: 'logo.png',
        mime: 'image/png',
        width: 100,
        height: 100,
        hasAlpha: true
      }
    ];
    project.furniture = [
      {
        id: 'kak-1',
        kind: 'kakemono',
        x: 0,
        z: 0,
        rotation: 0,
        width: 1,
        depth: 0.5,
        height: 2,
        color: '#f4efe4',
        accent: '#2b241d',
        decorAssetId: 'asset-k'
      }
    ];
    saveDraft(project);
    await putStoredAsset({
      id: 'asset-k',
      meta: project.assets[0],
      dataUrl: 'data:image/png;base64,iVBORw0KGgo='
    });

    const bundle = await buildProjectBundle(loadDraft(project.id)!);
    expect(bundle.format).toBe(SPACE_BUNDLE_FORMAT);
    expect(bundle.assets).toHaveLength(1);
    expect(bundle.assets[0].dataUrl).toContain('data:image/png');
    expect(projectBundleFilename(bundle.project)).toBe('mockz-espace-kakemono-client.json');

    const preview = previewImportedProject(JSON.stringify(bundle));
    expect(preview.id).not.toBe(project.id);
    expect(preview.name).toBe('Kakémono client');

    const imported = await importProjectBundle(JSON.stringify(bundle));
    expect(imported.id).not.toBe(project.id);
    expect(imported.furniture[0].decorAssetId).toBe('asset-k');
    expect((await getStoredAsset('asset-k'))?.dataUrl).toContain('data:image/png');
    expect(listSpaceProjects().some((p) => p.id === imported.id)).toBe(true);
  });

  it('refuse un fichier étranger ou corrompu', () => {
    expect(() => previewImportedProject('pas du json')).toThrow(/illisible/i);
    expect(() => previewImportedProject(JSON.stringify({ format: 'autre' }))).toThrow(
      /pas une sauvegarde Mockz Espace/i
    );
    expect(() =>
      previewImportedProject(
        JSON.stringify({ format: SPACE_BUNDLE_FORMAT, version: 99, project: { venue: {} } })
      )
    ).toThrow(/version plus récente/i);
    expect(() =>
      previewImportedProject(JSON.stringify({ format: SPACE_BUNDLE_FORMAT, version: 1 }))
    ).toThrow(/projet valide/i);
  });
});

describe('clé d’espace cloud (compte léger)', () => {
  it('génère une clé de 20 caractères aléatoires, formatée par groupes de 4', () => {
    const key = generateWorkspaceKey();
    expect(key).toHaveLength(WORKSPACE_KEY_LENGTH);
    expect(isValidWorkspaceKey(key)).toBe(true);
    expect(formatWorkspaceKey(key)).toBe(key.match(/.{4}/g)!.join('-'));
    const key2 = generateWorkspaceKey();
    expect(key2).not.toBe(key);
  });

  it('normalise et valide une clé saisie avec tirets, espaces ou minuscules', () => {
    const key = 'ABCD1234EFGH5678IJKL';
    expect(normalizeWorkspaceKey('abcd-1234 efgh 5678 ijkl')).toBe(key);
    expect(validateWorkspaceKeyInput('abcd-1234-efgh-5678-ijkl')).toBe(true);
    expect(validateWorkspaceKeyInput('trop-court')).toBe(false);
    expect(isValidWorkspaceKey('ABCD1234EFGH5678IJK!')).toBe(false);
  });
});
