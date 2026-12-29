import type { SpaceProject } from './types';
import { makeId } from './utils/format';

// ─────────────────────────────────────────────────────────────
//  Historique de versions nommées : chaque version garde une copie
//  complète du projet, un aperçu miniature et une date. Stockage
//  local par projet (12 versions maximum, quota toléré).
// ─────────────────────────────────────────────────────────────

export interface SpaceVersion {
  id: string;
  name: string;
  createdAt: string;
  preview: string | null;
  project: SpaceProject;
}

export interface SpaceVersionSummary {
  id: string;
  name: string;
  createdAt: string;
  preview: string | null;
}

export const MAX_VERSIONS = 12;
export const VERSIONS_KEY_PREFIX = 'mockz-space-versions-';

export function versionsStorageKey(projectId: string): string {
  return `${VERSIONS_KEY_PREFIX}${projectId}`;
}

function readAll(projectId: string): SpaceVersion[] {
  try {
    const raw = localStorage.getItem(versionsStorageKey(projectId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (v): v is SpaceVersion =>
          !!v &&
          typeof v.id === 'string' &&
          typeof v.name === 'string' &&
          typeof v.createdAt === 'string' &&
          !!v.project &&
          typeof v.project === 'object'
      )
      .slice(0, MAX_VERSIONS);
  } catch {
    return [];
  }
}

function writeAll(projectId: string, list: SpaceVersion[]): boolean {
  const capped = list.slice(0, MAX_VERSIONS);
  try {
    localStorage.setItem(versionsStorageKey(projectId), JSON.stringify(capped));
    return true;
  } catch {
    // Quota dépassé : on retire tous les aperçus avant de réessayer.
    const trimmed = capped.map((v) => ({ ...v, preview: null }));
    try {
      localStorage.setItem(versionsStorageKey(projectId), JSON.stringify(trimmed));
      return true;
    } catch {
      try {
        localStorage.setItem(versionsStorageKey(projectId), JSON.stringify(trimmed.slice(0, 4)));
        return true;
      } catch {
        /* stockage indisponible : la version reste en mémoire de session */
        return false;
      }
    }
  }
}

/** Liste des versions (sans le contenu du projet), de la plus récente à la plus ancienne. */
export function listVersions(projectId: string): SpaceVersionSummary[] {
  return readAll(projectId).map((v) => ({
    id: v.id,
    name: v.name,
    createdAt: v.createdAt,
    preview: v.preview ?? null
  }));
}

export function getVersion(projectId: string, id: string): SpaceVersion | null {
  return readAll(projectId).find((v) => v.id === id) ?? null;
}

/** Enregistre une version nommée du projet (copie profonde, lien de partage exclu). */
export function saveVersion(
  project: SpaceProject,
  name: string,
  preview: string | null = null,
  now: Date = new Date()
): SpaceVersion {
  const existing = readAll(project.id);
  const snapshot = JSON.parse(
    JSON.stringify({ ...project, share: undefined })
  ) as SpaceProject;
  const cleanName = name.trim().slice(0, 40) || `Version ${existing.length + 1}`;
  const version: SpaceVersion = {
    id: makeId('ver'),
    name: cleanName,
    createdAt: now.toISOString(),
    preview,
    project: snapshot
  };
  writeAll(project.id, [version, ...existing].slice(0, MAX_VERSIONS));
  return version;
}

export function deleteVersion(projectId: string, id: string): void {
  writeAll(
    projectId,
    readAll(projectId).filter((v) => v.id !== id)
  );
}

export function renameVersion(projectId: string, id: string, name: string): void {
  const clean = name.trim().slice(0, 40);
  if (!clean) return;
  writeAll(
    projectId,
    readAll(projectId).map((v) => (v.id === id ? { ...v, name: clean } : v))
  );
}

/**
 * Projet restauré depuis une version : on garde l'identifiant courant du projet
 * et son lien de partage (le lien publié reste valide après restauration).
 */
export function restoreProjectFromVersion(
  current: Pick<SpaceProject, 'id' | 'share'>,
  version: SpaceVersion,
  now: Date = new Date()
): SpaceProject {
  const restored = JSON.parse(JSON.stringify(version.project)) as SpaceProject;
  return {
    ...restored,
    id: current.id,
    ...(current.share ? { share: current.share } : {}),
    updatedAt: now.toISOString()
  };
}
