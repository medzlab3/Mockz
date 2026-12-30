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
  /** Verrouillée : ni suppression ni écrasement. */
  locked?: boolean;
}

export interface SpaceVersionSummary {
  id: string;
  name: string;
  createdAt: string;
  preview: string | null;
  locked?: boolean;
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
    preview: v.preview ?? null,
    locked: v.locked === true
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
  const target = readAll(projectId).find((v) => v.id === id);
  if (target?.locked) return;
  writeAll(
    projectId,
    readAll(projectId).filter((v) => v.id !== id)
  );
}

/** Verrouille ou déverrouille une version (une version verrouillée ne peut plus être supprimée). */
export function setVersionLocked(projectId: string, id: string, locked: boolean): void {
  writeAll(
    projectId,
    readAll(projectId).map((v) => (v.id === id ? { ...v, locked } : v))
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
  current: Pick<SpaceProject, 'id' | 'share'> & Partial<Pick<SpaceProject, 'assets'>>,
  version: SpaceVersion,
  now: Date = new Date()
): SpaceProject {
  const restored = JSON.parse(JSON.stringify(version.project)) as SpaceProject;
  // Conserve les visuels du projet courant en plus de ceux de la version restaurée.
  const byId = new Map<string, NonNullable<SpaceProject['assets']>[number]>();
  for (const a of restored.assets ?? []) byId.set(a.id, a);
  for (const a of current.assets ?? []) if (!byId.has(a.id)) byId.set(a.id, a);
  return {
    ...restored,
    id: current.id,
    assets: Array.from(byId.values()),
    ...(current.share ? { share: current.share } : {}),
    updatedAt: now.toISOString()
  };
}

export interface VersionDiff {
  furniture: { added: number; removed: number; modified: number };
  freePanels: { added: number; removed: number; modified: number };
  zones: { added: number; removed: number; modified: number };
  panels: { added: number; removed: number; modified: number };
  areas: { added: number; removed: number };
}

function diffById<T extends { id: string }>(
  before: T[] | undefined,
  after: T[] | undefined
): { added: number; removed: number; modified: number } {
  const a = new Map((before ?? []).map((x) => [x.id, JSON.stringify(x)]));
  const b = new Map((after ?? []).map((x) => [x.id, JSON.stringify(x)]));
  let added = 0;
  let removed = 0;
  let modified = 0;
  for (const [id, s] of b) {
    if (!a.has(id)) added += 1;
    else if (a.get(id) !== s) modified += 1;
  }
  for (const id of a.keys()) if (!b.has(id)) removed += 1;
  return { added, removed, modified };
}

/** Comparaison avant / après entre deux états du projet (ajouts, retraits, modifications). */
export function diffProjectVersions(before: SpaceProject, after: SpaceProject): VersionDiff {
  const panels = (p: SpaceProject) => (p.runs ?? []).flatMap((r) => r.panels ?? []);
  return {
    furniture: diffById(before.furniture, after.furniture),
    freePanels: diffById(before.freePanels, after.freePanels),
    zones: diffById(before.zones, after.zones),
    panels: diffById(panels(before), panels(after)),
    areas: diffById(pareas(before), pareas(after)) as unknown as { added: number; removed: number }
  };
}

function pareas(p: SpaceProject): Array<{ id: string; raw: string }> {
  return [
    { id: 'venue', raw: JSON.stringify(p.venue ?? null) },
    { id: 'annexes', raw: JSON.stringify(p.annexes ?? null) },
    { id: 'safety', raw: JSON.stringify(p.safety ?? null) }
  ];
}
