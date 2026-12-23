// ─────────────────────────────────────────────────────────────
//  Sauvegarde / restauration de projets Mockz Espace
//  Un fichier .json autonome contient le projet + les visuels
//  référencés (dataURL), pour archiver ou passer d'un appareil
//  à l'autre sans dépendre du cloud.
// ─────────────────────────────────────────────────────────────

import { AssetMeta, SpaceProject } from '../types';
import { referencedAssetIds } from '../cloud/snapshot';
import { getStoredAsset, putStoredAsset, StoredAsset } from './assetsStore';
import {
  newSpaceProjectId,
  normalizeSpaceProject,
  saveDraft
} from './projectStore';

export const SPACE_BUNDLE_FORMAT = 'mockz-space-bundle';
export const SPACE_BUNDLE_VERSION = 1;

export interface SpaceProjectBundleAssets {
  id: string;
  meta: AssetMeta;
  dataUrl: string;
}

export interface SpaceProjectBundle {
  format: typeof SPACE_BUNDLE_FORMAT;
  version: typeof SPACE_BUNDLE_VERSION;
  exportedAt: string;
  project: SpaceProject;
  assets: SpaceProjectBundleAssets[];
}

/** Prépare un fichier de sauvegarde complet (projet + visuels référencés). */
export async function buildProjectBundle(project: SpaceProject): Promise<SpaceProjectBundle> {
  const ids = referencedAssetIds(project);
  const assets: SpaceProjectBundleAssets[] = [];
  for (const id of ids) {
    const stored = await getStoredAsset(id).catch(() => undefined);
    if (stored?.dataUrl) {
      assets.push({ id, meta: stored.meta, dataUrl: stored.dataUrl });
    }
  }
  return {
    format: SPACE_BUNDLE_FORMAT,
    version: SPACE_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    project,
    assets
  };
}

export function projectBundleFilename(project: SpaceProject): string {
  const slug = (project.name || 'projet')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `mockz-espace-${slug || 'projet'}.json`;
}

export function downloadProjectBundle(bundle: SpaceProjectBundle): void {
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = projectBundleFilename(bundle.project);
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

interface ParsedBundle {
  project: Partial<SpaceProject>;
  assets: Array<{ id?: string; meta?: Partial<AssetMeta>; dataUrl?: string }>;
}

function parseBundleJson(raw: string): ParsedBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Fichier illisible : ce n’est pas un JSON valide.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Fichier de sauvegarde invalide.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== SPACE_BUNDLE_FORMAT) {
    throw new Error('Ce fichier n’est pas une sauvegarde Mockz Espace.');
  }
  if (typeof obj.version !== 'number' || obj.version > SPACE_BUNDLE_VERSION) {
    throw new Error('Cette sauvegarde vient d’une version plus récente de Mockz Espace.');
  }
  if (!obj.project || typeof obj.project !== 'object' || !(obj.project as Partial<SpaceProject>).venue) {
    throw new Error('La sauvegarde ne contient pas de projet valide.');
  }
  return {
    project: obj.project as Partial<SpaceProject>,
    assets: Array.isArray(obj.assets)
      ? (obj.assets as Array<{ id?: string; meta?: Partial<AssetMeta>; dataUrl?: string }>)
      : []
  };
}

/** Valide le fichier et renvoie le projet normalisé (sans l'enregistrer). */
export function previewImportedProject(raw: string): SpaceProject {
  const bundle = parseBundleJson(raw);
  const newId = newSpaceProjectId();
  const normalized = normalizeSpaceProject(bundle.project, newId);
  if (!normalized) throw new Error('Projet invalide dans la sauvegarde.');
  normalized.share = undefined;
  normalized.name = normalized.name ? `${normalized.name}` : 'Projet importé';
  normalized.updatedAt = new Date().toISOString();
  return normalized;
}

/** Restaure les visuels en IndexedDB puis enregistre le projet importé. */
export async function importProjectBundle(raw: string): Promise<SpaceProject> {
  const bundle = parseBundleJson(raw);
  const project = previewImportedProject(raw);

  const knownMeta = new Map((project.assets || []).map((a) => [a.id, a]));
  for (const entry of bundle.assets) {
    if (!entry || typeof entry.dataUrl !== 'string' || !entry.dataUrl.startsWith('data:image/')) {
      continue;
    }
    const id =
      (typeof entry.id === 'string' && entry.id) ||
      (typeof entry.meta?.id === 'string' ? entry.meta.id : '');
    if (!id) continue;
    const baseMeta = knownMeta.get(id);
    const meta: AssetMeta = {
      id,
      name: entry.meta?.name || baseMeta?.name || 'Visuel',
      mime: entry.meta?.mime || baseMeta?.mime || 'image/png',
      width: entry.meta?.width || baseMeta?.width || 1,
      height: entry.meta?.height || baseMeta?.height || 1,
      hasAlpha:
        entry.meta?.hasAlpha !== undefined ? !!entry.meta.hasAlpha : !!baseMeta?.hasAlpha
    };
    const stored: StoredAsset = { id, meta, dataUrl: entry.dataUrl };
    await putStoredAsset(stored).catch(() => undefined);
    if (!knownMeta.has(id)) {
      knownMeta.set(id, meta);
      project.assets.push(meta);
    }
  }
  saveDraft(project);
  return project;
}
