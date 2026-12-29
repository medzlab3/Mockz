// ─────────────────────────────────────────────────────────────
//  Sauvegarde / restauration de projets Mockz Print (.json)
//  Les pages embarquent déjà leurs images en dataURL : le
//  fichier est autonome (archivage, changement d'appareil).
// ─────────────────────────────────────────────────────────────

import { ProjectData } from '../../types';
import {
  newPrintProjectId,
  readPrintProject,
  writePrintProjectLocal
} from './printProjects';

export const PRINT_BUNDLE_FORMAT = 'mockz-print-bundle';
export const PRINT_BUNDLE_VERSION = 1;

export interface PrintProjectBundle {
  format: typeof PRINT_BUNDLE_FORMAT;
  version: typeof PRINT_BUNDLE_VERSION;
  exportedAt: string;
  project: ProjectData;
}

export function printBundleFilename(name: string): string {
  const slug = (name || 'projet')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `mockz-print-${slug || 'projet'}.json`;
}

export function buildPrintBundle(projectId: string): PrintProjectBundle {
  const project = readPrintProject(projectId);
  if (!project) {
    throw new Error('Projet Print introuvable sur cet appareil.');
  }
  return {
    format: PRINT_BUNDLE_FORMAT,
    version: PRINT_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    project
  };
}

export function downloadPrintBundle(bundle: PrintProjectBundle): void {
  const blob = new Blob([JSON.stringify(bundle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = printBundleFilename(bundle.project.name || 'projet');
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function parsePrintBundle(raw: string): ProjectData {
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
  if (obj.format !== PRINT_BUNDLE_FORMAT) {
    throw new Error('Ce fichier n’est pas une sauvegarde Mockz Print.');
  }
  if (typeof obj.version !== 'number' || obj.version > PRINT_BUNDLE_VERSION) {
    throw new Error('Cette sauvegarde vient d’une version plus récente de Mockz Print.');
  }
  const project = obj.project as Partial<ProjectData> | undefined;
  if (!project || !project.settings || !Array.isArray(project.pages) || project.pages.length < 4) {
    throw new Error('La sauvegarde ne contient pas un projet Print valide.');
  }
  return project as ProjectData;
}

/** Importe un bundle Print sous un nouvel identifiant local. */
export function importPrintBundle(raw: string): { id: string; name: string } {
  const project = parsePrintBundle(raw);
  const newId = newPrintProjectId();
  const name =
    (typeof project.name === 'string' && project.name.trim()) || 'Projet importé';
  writePrintProjectLocal(newId, {
    settings: project.settings,
    pages: project.pages,
    comments: Array.isArray(project.comments) ? project.comments : [],
    batApproval: project.batApproval ?? null,
    ...(Array.isArray(project.batHistory) ? { batHistory: project.batHistory } : {}),
    meta: {
      id: newId,
      name,
      ...(project.clientName ? { clientName: project.clientName } : {}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  });
  return { id: newId, name };
}
