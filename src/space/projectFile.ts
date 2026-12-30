// Fichier de projet .mockz : sauvegarde complète et transfert entre postes.
import type { SpaceProject } from './types';

export const PROJECT_FILE_FORMAT = 'mockz-project';

function slug(name: string): string {
  return (
    (name || 'projet')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'projet'
  );
}

export function projectFileName(project: Pick<SpaceProject, 'name'>): string {
  return `${slug(project.name)}.mockz`;
}

/** Sérialise le projet (sans lien de partage) dans l'enveloppe .mockz. */
export function projectFileJson(project: SpaceProject, now: Date = new Date()): string {
  const clean = JSON.parse(JSON.stringify({ ...project, share: undefined })) as SpaceProject;
  return JSON.stringify(
    { format: PROJECT_FILE_FORMAT, version: 1, exportedAt: now.toISOString(), project: clean },
    null,
    2
  );
}

/** Relit un fichier .mockz ; renvoie null si le format ou les champs essentiels manquent. */
export function parseProjectFile(
  text: string,
  opts: { newId?: boolean } = {}
): SpaceProject | null {
  try {
    const data = JSON.parse(text) as { format?: string; project?: unknown } | SpaceProject;
    const raw = (data as { project?: unknown }).project ?? data;
    if (!raw || typeof raw !== 'object') return null;
    const p = raw as Partial<SpaceProject>;
    if (typeof p.name !== 'string' || !p.venue || typeof p.venue !== 'object') return null;
    if (!Array.isArray(p.runs)) return null;
    const out: SpaceProject = {
      ...(JSON.parse(JSON.stringify(p)) as SpaceProject),
      id: opts.newId ? `spc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}` : String(p.id || `spc-${Date.now().toString(36)}`),
      name: p.name,
      furniture: p.furniture ?? [],
      freePanels: p.freePanels ?? [],
      assets: p.assets ?? [],
      stands: p.stands ?? [],
      views: p.views ?? [],
      runs: p.runs,
      share: undefined,
      schemaVersion: 1
    };
    return out;
  } catch {
    return null;
  }
}

/** Déclenche le téléchargement du fichier .mockz (navigateur). */
export function downloadProjectFile(project: SpaceProject, now: Date = new Date()): string {
  const name = projectFileName(project);
  if (typeof document !== 'undefined') {
    try {
      const blob = new Blob([projectFileJson(project, now)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      /* ignore */
    }
  }
  return name;
}
