import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ambience,
  createDefaultSpaceProject,
  DEFAULT_TOUR,
  DEFAULT_VENUE,
  DoorSpec,
  SpaceProject,
  VenueSpec
} from '../types';
import { resolveVenue, sanitizeVenue } from '../geometry/room';
import { fitRunsToVenue, normalizeRunsForVenue } from '../geometry/panels';
import { sanitizeBrand } from '../brand';
import { sanitizeLayers } from '../layers';
import { sanitizePlanBackground, sanitizeSafety, sanitizeZones } from '../planData';

// ─────────────────────────────────────────────────────────────
//  Brouillon local Mockz Espace (Phase 1)
//  localStorage : projet JSON (quelques Ko) — les images pleine
//  résolution vivront en IndexedDB à la phase 2.
// ─────────────────────────────────────────────────────────────

const ACTIVE_ID_KEY = 'mockz_space_active_project_id';
const INDEX_KEY = 'mockz_space_projects_index_v1';
const draftKey = (id: string) => `mockz_space_${id}`;

const RESERVED_KEYS = new Set([
  ACTIVE_ID_KEY,
  INDEX_KEY,
  'mockz_space_workspace_v1',
  'mockz_space_uploaded_assets_v1',
  'mockz_space_deleted_ids_v1'
]);

export interface SpaceProjectSummary {
  id: string;
  name: string;
  clientName?: string;
  updatedAt: string;
  createdAt: string;
  area: number;
  shape: SpaceProject['venue']['shape'];
  panels: number;
  elements: number;
}

function makeSpaceId(): string {
  return `spc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function newSpaceProjectId(): string {
  return makeSpaceId();
}

function summaryOf(project: SpaceProject, createdAt?: string): SpaceProjectSummary {
  const panels = (project.runs || []).reduce((sum, run) => sum + (run.panels?.length || 0), 0);
  const elements =
    (project.furniture?.length || 0) + (project.freePanels?.length || 0) + (project.stands?.length || 0);
  return {
    id: project.id,
    name: project.name || 'Sans titre',
    ...(project.clientName ? { clientName: project.clientName } : {}),
    updatedAt: project.updatedAt || new Date().toISOString(),
    createdAt: createdAt || new Date().toISOString(),
    area: project.venue?.area || 0,
    shape: project.venue?.shape || 'rect',
    panels,
    elements
  };
}

export function summarizeSpaceProject(project: SpaceProject): SpaceProjectSummary {
  return summaryOf(project);
}

function readIndex(): SpaceProjectSummary[] {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SpaceProjectSummary =>
        !!item && typeof item === 'object' && typeof item.id === 'string'
    );
  } catch {
    return [];
  }
}

function writeIndex(list: SpaceProjectSummary[]): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(list));
  } catch {
    /* quota ou mode privé */
  }
}

function scanDraftSummaries(): SpaceProjectSummary[] {
  const out: SpaceProjectSummary[] = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || RESERVED_KEYS.has(key) || !key.startsWith('mockz_space_')) continue;
      const id = key.slice('mockz_space_'.length);
      if (!id || id.startsWith('projects_index')) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as Partial<SpaceProject>;
        if (!parsed || !parsed.venue) continue;
        const base = createDefaultSpaceProject(id);
        out.push(summaryOf({ ...base, ...parsed, id } as SpaceProject));
      } catch {
        /* entrée illisible */
      }
    }
  } catch {
    /* stockage indisponible */
  }
  return out;
}

/** Liste tous les projets enregistrés sur cet appareil (index + brouillons existants). */
export function listSpaceProjects(): SpaceProjectSummary[] {
  const map = new Map<string, SpaceProjectSummary>();
  for (const s of readIndex()) map.set(s.id, s);
  for (const s of scanDraftSummaries()) {
    const prev = map.get(s.id);
    if (!prev || s.updatedAt > prev.updatedAt) map.set(s.id, { ...s, createdAt: prev?.createdAt || s.createdAt });
  }
  const sorted = Array.from(map.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  writeIndex(sorted);
  return sorted;
}

/** Crée un nouveau projet local vide et l'enregistre immédiatement. */
export function createSpaceProject(name = 'Nouveau projet', clientName = ''): SpaceProject {
  const id = makeSpaceId();
  const project = createDefaultSpaceProject(id);
  project.name = name.trim() || 'Nouveau projet';
  if (clientName.trim()) project.clientName = clientName.trim();
  project.updatedAt = new Date().toISOString();
  saveDraft(project);
  try {
    localStorage.setItem(ACTIVE_ID_KEY, id);
  } catch {
    /* ignore */
  }
  return project;
}

export function deleteSpaceProject(id: string): void {
  try {
    localStorage.removeItem(draftKey(id));
    const active = localStorage.getItem(ACTIVE_ID_KEY);
    if (active === id) localStorage.removeItem(ACTIVE_ID_KEY);
  } catch {
    /* ignore */
  }
  writeIndex(readIndex().filter((item) => item.id !== id));
}

export function renameSpaceProject(id: string, name: string): string | null {
  const clean = name.trim();
  if (!clean) return null;
  const draft = loadDraft(id);
  if (!draft) return null;
  const next = { ...draft, name: clean, updatedAt: new Date().toISOString() };
  saveDraft(next);
  return clean;
}

export function updateSpaceProjectClient(id: string, clientName: string): void {
  const draft = loadDraft(id);
  if (!draft) return;
  const clean = clientName.trim();
  const next: SpaceProject = {
    ...draft,
    ...(clean ? { clientName: clean } : { clientName: undefined }),
    updatedAt: new Date().toISOString()
  };
  saveDraft(next);
}

/** Duplique un projet (sans lien de publication ni commentaires). */
export function duplicateSpaceProject(id: string): string | null {
  const draft = loadDraft(id);
  if (!draft) return null;
  const newId = makeSpaceId();
  const copy: SpaceProject = {
    ...JSON.parse(JSON.stringify(draft)),
    id: newId,
    name: `${draft.name || 'Projet'} (copie)`,
    updatedAt: new Date().toISOString(),
    share: undefined
  };
  saveDraft(copy);
  return newId;
}

export function getOrCreateSpaceProjectId(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('p');
    if (fromUrl) {
      localStorage.setItem(ACTIVE_ID_KEY, fromUrl);
      return fromUrl;
    }
    const saved = localStorage.getItem(ACTIVE_ID_KEY);
    if (saved) return saved;
  } catch {
    /* stockage indisponible */
  }
  const id = `spc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    localStorage.setItem(ACTIVE_ID_KEY, id);
  } catch {
    /* ignore */
  }
  return id;
}

export function normalizeSpaceProject(
  parsed: Partial<SpaceProject> | null | undefined,
  projectId: string
): SpaceProject | null {
  try {
    const base = createDefaultSpaceProject(projectId);
    if (!parsed || typeof parsed !== 'object' || !parsed.venue) return null;

    const rawVenue = parsed.venue as unknown as Partial<VenueSpec> & { door?: DoorSpec };
    const rawDoors =
      Array.isArray(rawVenue.doors) && rawVenue.doors.length > 0
        ? rawVenue.doors
        : rawVenue.door
          ? [rawVenue.door]
          : DEFAULT_VENUE.doors;
    const mergedVenue: VenueSpec = sanitizeVenue({
      ...DEFAULT_VENUE,
      ...rawVenue,
      doors: rawDoors
    } as VenueSpec);

    return {
      ...base,
      ...parsed,
      id: projectId,
      venue: mergedVenue,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name : base.name,
      tour: parsed.tour ? { ...DEFAULT_TOUR, ...parsed.tour } : base.tour,
      ambience: (['studio', 'gallery', 'night', 'day'] as Ambience[]).includes(parsed.ambience as Ambience)
        ? (parsed.ambience as Ambience)
        : 'studio',
      runs: Array.isArray(parsed.runs)
        ? fitRunsToVenue(normalizeRunsForVenue(parsed.runs, mergedVenue), resolveVenue(mergedVenue))
        : [],
      stands: Array.isArray(parsed.stands) ? parsed.stands : [],
      furniture: Array.isArray(parsed.furniture) ? parsed.furniture : [],
      freePanels: Array.isArray(parsed.freePanels) ? parsed.freePanels : [],
      views: Array.isArray(parsed.views) ? parsed.views : [],
      assets: Array.isArray(parsed.assets) ? parsed.assets : [],
      zones: sanitizeZones(parsed.zones),
      safety: sanitizeSafety(parsed.safety),
      planBackground: sanitizePlanBackground(parsed.planBackground),
      ...(parsed.brand ? { brand: sanitizeBrand(parsed.brand) } : {}),
      ...(parsed.layers ? { layers: sanitizeLayers(parsed.layers) } : {})
    };
  } catch {
    return null;
  }
}

export function loadDraft(projectId: string): SpaceProject | null {
  try {
    const raw = localStorage.getItem(draftKey(projectId));
    if (!raw) return null;
    return normalizeSpaceProject(JSON.parse(raw) as Partial<SpaceProject>, projectId);
  } catch {
    return null;
  }
}

export function saveDraft(project: SpaceProject): void {
  try {
    localStorage.setItem(draftKey(project.id), JSON.stringify(project));
    const previous = readIndex().find((item) => item.id === project.id);
    const list = readIndex().filter((item) => item.id !== project.id);
    const summary = summaryOf(project, previous?.createdAt);
    list.push(summary);
    writeIndex(list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
  } catch {
    /* quota ou mode privé : le brouillon reste en mémoire */
  }
}

export interface SpaceProjectStore {
  project: SpaceProject;
  updateProject: (patch: Partial<SpaceProject>) => void;
  updateVenue: (patch: Partial<VenueSpec>) => void;
  replaceVenue: (venue: VenueSpec) => void;
  mutateProject: (updater: (project: SpaceProject) => SpaceProject) => void;
  /** Ouvre une transaction d'historique (glisser-déposer) : un seul undo pour tout le geste. */
  beginTransaction: () => void;
  /** Met à jour le projet sans nouvelle entrée d'historique (mouvements en cours). */
  mutateProjectLive: (updater: (project: SpaceProject) => SpaceProject) => void;
  /** Met à jour le lien de publication sans créer d'entrée d'historique (undo). */
  setShareInfo: (share: SpaceProject['share']) => void;
  /** Renomme le projet sans empiler d'entrée d'historique (frappe au clavier). */
  setProjectName: (name: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

export function useSpaceProject(): SpaceProjectStore {
  const projectId = useMemo(() => getOrCreateSpaceProjectId(), []);
  const [project, setProject] = useState<SpaceProject>(
    () => loadDraft(projectId) ?? createDefaultSpaceProject(projectId)
  );
  const projectRef = useRef(project);
  const pastRef = useRef<SpaceProject[]>([]);
  const futureRef = useRef<SpaceProject[]>([]);
  const [, setHistoryTick] = useState(0);

  // L'URL porte toujours le projet et le module (liens partageables)
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (url.searchParams.get('app') !== 'space') {
        url.searchParams.set('app', 'space');
        changed = true;
      }
      if (url.searchParams.get('p') !== projectId) {
        url.searchParams.set('p', projectId);
        changed = true;
      }
      if (changed) window.history.replaceState({}, '', url.toString());
    } catch {
      /* ignore */
    }
  }, [projectId]);

  // Sauvegarde locale différée
  useEffect(() => {
    const timer = window.setTimeout(() => saveDraft(project), 250);
    return () => window.clearTimeout(timer);
  }, [project]);

  // Ne jamais perdre la dernière modification quand on change de page ou de projet
  useEffect(() => {
    const flush = () => saveDraft(projectRef.current);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const mutateProject = useCallback((updater: (p: SpaceProject) => SpaceProject) => {
    const prev = projectRef.current;
    const next = updater(prev);
    if (!next || next === prev) return;
    pastRef.current.push(prev);
    if (pastRef.current.length > 60) pastRef.current.shift();
    futureRef.current = [];
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    projectRef.current = stamped;
    setProject(stamped);
    setHistoryTick((t) => t + 1);
  }, []);

  const beginTransaction = useCallback(() => {
    pastRef.current.push(projectRef.current);
    if (pastRef.current.length > 60) pastRef.current.shift();
    futureRef.current = [];
    setHistoryTick((t) => t + 1);
  }, []);

  const mutateProjectLive = useCallback((updater: (p: SpaceProject) => SpaceProject) => {
    const prev = projectRef.current;
    const next = updater(prev);
    if (!next || next === prev) return;
    const stamped = { ...next, updatedAt: new Date().toISOString() };
    projectRef.current = stamped;
    setProject(stamped);
  }, []);

  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(projectRef.current);
    // Les infos de publication ne sont pas des éditions : on les conserve
    const restored: SpaceProject =
      prev.share || !projectRef.current.share
        ? prev
        : { ...prev, share: projectRef.current.share };
    projectRef.current = restored;
    setProject(restored);
    setHistoryTick((t) => t + 1);
  }, []);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(projectRef.current);
    const restored: SpaceProject =
      next.share || !projectRef.current.share
        ? next
        : { ...next, share: projectRef.current.share };
    projectRef.current = restored;
    setProject(restored);
    setHistoryTick((t) => t + 1);
  }, []);

  const setShareInfo = useCallback((share: SpaceProject['share']) => {
    const next: SpaceProject = { ...projectRef.current, share };
    projectRef.current = next;
    setProject(next);
  }, []);

  const setProjectName = useCallback((name: string) => {
    const next: SpaceProject = {
      ...projectRef.current,
      name: name.trim() ? name : projectRef.current.name
    };
    projectRef.current = next;
    setProject(next);
  }, []);

  const updateProject = useCallback(
    (patch: Partial<SpaceProject>) => {
      mutateProject((prev) => ({ ...prev, ...patch }));
    },
    [mutateProject]
  );

  const updateVenue = useCallback(
    (patch: Partial<VenueSpec>) => {
      mutateProject((prev) => {
        const merged: VenueSpec = { ...prev.venue, ...patch };
        const venue = sanitizeVenue(merged);
        const normalized = normalizeRunsForVenue(prev.runs, venue);
        return {
          ...prev,
          venue,
          runs: fitRunsToVenue(normalized, resolveVenue(venue))
        };
      });
    },
    [mutateProject]
  );

  const replaceVenue = useCallback(
    (venue: VenueSpec) => {
      mutateProject((prev) => {
        const nextVenue = sanitizeVenue(venue);
        const normalized = normalizeRunsForVenue(prev.runs, nextVenue);
        return {
          ...prev,
          venue: nextVenue,
          runs: fitRunsToVenue(normalized, resolveVenue(nextVenue))
        };
      });
    },
    [mutateProject]
  );

  return {
    project,
    updateProject,
    updateVenue,
    replaceVenue,
    mutateProject,
    beginTransaction,
    mutateProjectLive,
    setShareInfo,
    setProjectName,
    undo,
    redo,
    canUndo: pastRef.current.length > 0,
    canRedo: futureRef.current.length > 0
  };
}
