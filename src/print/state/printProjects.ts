// ─────────────────────────────────────────────────────────────
//  Multi-projets Mockz Print : métadonnées locales + index
//  Les données lourdes restent dans les clés historiques
//  (mockz_settings_/mockz_pages_/mockz_comments_/mockz_bat_).
// ─────────────────────────────────────────────────────────────

import {
  BATApproval,
  BookSettings,
  ClientComment,
  PageFormat,
  PageSlot,
  ProjectData
} from '../../types';
import { generatePageSlots } from './pageSlots';

const INDEX_KEY = 'mockz_print_projects_index_v1';
const META_PREFIX = 'mockz_print_meta_';
const ACTIVE_KEY = 'mockz_active_project_id';

export interface PrintProjectMeta {
  id: string;
  name: string;
  clientName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrintProjectSummary {
  id: string;
  name: string;
  clientName?: string;
  format: PageFormat;
  pageCount: number;
  updatedAt: string;
  createdAt: string;
  commentsCount: number;
  batApproved: boolean;
}

export function newPrintProjectId(): string {
  return `prj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota ou mode privé */
  }
}

export function loadPrintMeta(id: string): PrintProjectMeta {
  const raw = readJson<Partial<PrintProjectMeta>>(`${META_PREFIX}${id}`);
  if (raw && typeof raw === 'object') {
    return {
      id,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Nouveau projet',
      ...(raw.clientName ? { clientName: raw.clientName } : {}),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString()
    };
  }
  return {
    id,
    name: 'Nouveau projet',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

/** Vrai si ce projet Print existe sur cet appareil (même sans données lourdes). */
export function hasLocalPrintProject(id: string): boolean {
  try {
    return (
      !!localStorage.getItem(`mockz_print_meta_${id}`) ||
      !!localStorage.getItem(`mockz_settings_${id}`)
    );
  } catch {
    return false;
  }
}

export function readPrintProject(id: string): ProjectData | null {
  const settings = readJson<BookSettings>(`mockz_settings_${id}`);
  const pages = readJson<PageSlot[]>(`mockz_pages_${id}`);
  if (!settings || !Array.isArray(pages)) return null;
  const comments = readJson<ClientComment[]>(`mockz_comments_${id}`) || [];
  const batApproval = readJson<BATApproval | null>(`mockz_bat_${id}`);
  const batHistory = readJson<BATApproval[]>(`mockz_bat_history_${id}`);
  const meta = loadPrintMeta(id);
  return {
    id,
    name: meta.name,
    ...(meta.clientName ? { clientName: meta.clientName } : {}),
    createdAt: meta.createdAt,
    settings,
    pages,
    comments,
    batApproval: batApproval || null,
    ...(Array.isArray(batHistory) && batHistory.length > 0 ? { batHistory } : {}),
    updatedAt: meta.updatedAt
  };
}

export function summarizePrintProject(meta: PrintProjectMeta, data?: ProjectData | null): PrintProjectSummary {
  const project = data ?? readPrintProject(meta.id);
  const settings = project?.settings;
  const pages = project?.pages ?? [];
  return {
    id: meta.id,
    name: meta.name || 'Projet Print',
    ...(meta.clientName ? { clientName: meta.clientName } : {}),
    format: settings?.format || 'a5',
    pageCount: settings?.pageCount || pages.length || 4,
    updatedAt: meta.updatedAt,
    createdAt: meta.createdAt,
    commentsCount: (project?.comments || []).filter((c) => !c.resolved).length,
    batApproved: !!project?.batApproval?.approved
  };
}

function readIndex(): PrintProjectSummary[] {
  const parsed = readJson<PrintProjectSummary[]>(INDEX_KEY);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((p) => !!p && typeof p.id === 'string');
}

function writeIndex(list: PrintProjectSummary[]): void {
  writeJson(INDEX_KEY, list);
}

function upsertSummary(summary: PrintProjectSummary): void {
  const list = readIndex().filter((p) => p.id !== summary.id);
  list.push(summary);
  writeIndex(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
}

export function savePrintMeta(meta: PrintProjectMeta): void {
  writeJson(`${META_PREFIX}${meta.id}`, meta);
  upsertSummary(summarizePrintProject(meta));
}

/** Met à jour les métadonnées + l'index depuis l'éditeur Print. */
export function touchPrintProject(input: {
  id: string;
  name: string;
  clientName?: string;
  createdAt?: string;
  settings: BookSettings;
  pages: PageSlot[];
  comments: ClientComment[];
  batApproval: BATApproval | null;
}): PrintProjectMeta {
  const previous = readJson<PrintProjectMeta>(`${META_PREFIX}${input.id}`);
  const meta: PrintProjectMeta = {
    id: input.id,
    name: input.name.trim() || previous?.name || 'Nouveau projet',
    ...(input.clientName?.trim() ? { clientName: input.clientName.trim() } : {}),
    createdAt: input.createdAt || previous?.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  writeJson(`${META_PREFIX}${input.id}`, meta);
  upsertSummary(
    summarizePrintProject(meta, {
      id: input.id,
      settings: input.settings,
      pages: input.pages,
      comments: input.comments,
      batApproval: input.batApproval,
      updatedAt: meta.updatedAt
    })
  );
  return meta;
}

/** Écrit un projet Print complet en local (import, synchro cloud, duplication). */
export function writePrintProjectLocal(
  id: string,
  data: Partial<ProjectData> & { meta?: Partial<PrintProjectMeta> }
): PrintProjectMeta {
  if (data.settings) writeJson(`mockz_settings_${id}`, data.settings);
  if (Array.isArray(data.pages)) writeJson(`mockz_pages_${id}`, data.pages);
  if (Array.isArray(data.comments)) writeJson(`mockz_comments_${id}`, data.comments);
  if (data.batApproval !== undefined) {
    try {
      if (data.batApproval) writeJson(`mockz_bat_${id}`, data.batApproval);
      else localStorage.removeItem(`mockz_bat_${id}`);
    } catch {
      /* ignore */
    }
  }
  if (data.batHistory !== undefined) {
    try {
      if (Array.isArray(data.batHistory) && data.batHistory.length > 0) {
        writeJson(`mockz_bat_history_${id}`, data.batHistory);
      } else {
        localStorage.removeItem(`mockz_bat_history_${id}`);
      }
    } catch {
      /* ignore */
    }
  }
  const existing = loadPrintMeta(id);
  const meta: PrintProjectMeta = {
    id,
    name: data.meta?.name || data.name || existing.name || 'Nouveau projet',
    ...((data.meta?.clientName ?? data.clientName ?? existing.clientName)
      ? { clientName: data.meta?.clientName ?? data.clientName ?? existing.clientName }
      : {}),
    createdAt: data.meta?.createdAt || data.createdAt || existing.createdAt,
    updatedAt:
      data.meta?.updatedAt || data.updatedAt || new Date().toISOString()
  };
  writeJson(`${META_PREFIX}${id}`, meta);
  upsertSummary(summarizePrintProject(meta));
  return meta;
}

/** Scanne les clés locales historiques pour retrouver d'anciens projets Print. */
function scanLocalPrintIds(): string[] {
  const ids: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key) continue;
      if (key.startsWith('mockz_settings_')) {
        const id = key.slice('mockz_settings_'.length);
        if (id) ids.push(id);
      }
    }
  } catch {
    /* stockage indisponible */
  }
  return ids;
}

export function listPrintProjects(): PrintProjectSummary[] {
  const map = new Map<string, PrintProjectSummary>();
  for (const s of readIndex()) map.set(s.id, s);
  for (const id of scanLocalPrintIds()) {
    const meta = loadPrintMeta(id);
    const summary = summarizePrintProject(meta);
    const prev = map.get(id);
    if (!prev || summary.updatedAt >= prev.updatedAt) map.set(id, summary);
  }
  // Nettoie les entrées d'index dont les données locales ont disparu
  for (const id of Array.from(map.keys())) {
    const hasSettings = !!localStorage.getItem(`mockz_settings_${id}`);
    const hasMeta = !!localStorage.getItem(`${META_PREFIX}${id}`);
    if (!hasSettings && !hasMeta) map.delete(id);
  }
  const sorted = Array.from(map.values()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  writeIndex(sorted);
  return sorted;
}

export function createPrintProject(name = 'Nouveau projet', clientName = ''): PrintProjectMeta {
  const id = newPrintProjectId();
  const now = new Date().toISOString();
  const meta: PrintProjectMeta = {
    id,
    name: name.trim() || 'Nouveau projet',
    ...(clientName.trim() ? { clientName: clientName.trim() } : {}),
    createdAt: now,
    updatedAt: now
  };
  writeJson(`${META_PREFIX}${id}`, meta);
  // Un nouveau projet démarre avec des pages vierges (l'exemple reste
  // disponible dans l'éditeur). Écrit ici pour que tout ancien projet sans
  // pages enregistrées garde son comportement d'origine.
  writeJson(`mockz_pages_${id}`, generatePageSlots(4));
  // Résumé initial sans données lourdes (l'éditeur génère les pages à l'ouverture)
  upsertSummary({
    id,
    name: meta.name,
    ...(meta.clientName ? { clientName: meta.clientName } : {}),
    format: 'a5',
    pageCount: 4,
    createdAt: now,
    updatedAt: now,
    commentsCount: 0,
    batApproved: false
  });
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    /* ignore */
  }
  return meta;
}

export function renamePrintProject(id: string, name: string, clientName = ''): PrintProjectMeta | null {
  const clean = name.trim();
  if (!clean) return null;
  const current = loadPrintMeta(id);
  const meta: PrintProjectMeta = {
    id,
    name: clean,
    ...(clientName.trim() ? { clientName: clientName.trim() } : {}),
    createdAt: current.createdAt,
    updatedAt: new Date().toISOString()
  };
  savePrintMeta(meta);
  return meta;
}

export function duplicatePrintProject(id: string): string | null {
  const data = readPrintProject(id);
  const meta = loadPrintMeta(id);
  const newId = newPrintProjectId();
  const now = new Date().toISOString();
  const copyMeta: PrintProjectMeta = {
    id: newId,
    name: `${meta.name || 'Projet'} (copie)`,
    ...(meta.clientName ? { clientName: meta.clientName } : {}),
    createdAt: now,
    updatedAt: now
  };
  writePrintProjectLocal(newId, {
    ...(data
      ? {
          settings: data.settings,
          pages: data.pages,
          comments: [],
          batApproval: null
        }
      : {}),
    meta: copyMeta
  });
  return newId;
}

export function deletePrintProject(id: string): void {
  try {
    localStorage.removeItem(`mockz_settings_${id}`);
    localStorage.removeItem(`mockz_pages_${id}`);
    localStorage.removeItem(`mockz_comments_${id}`);
    localStorage.removeItem(`mockz_bat_${id}`);
    localStorage.removeItem(`mockz_bat_history_${id}`);
    localStorage.removeItem(`${META_PREFIX}${id}`);
    if (localStorage.getItem(ACTIVE_KEY) === id) localStorage.removeItem(ACTIVE_KEY);
  } catch {
    /* ignore */
  }
  writeIndex(readIndex().filter((p) => p.id !== id));
}
