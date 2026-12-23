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

// ─────────────────────────────────────────────────────────────
//  Brouillon local Mockz Espace (Phase 1)
//  localStorage : projet JSON (quelques Ko) — les images pleine
//  résolution vivront en IndexedDB à la phase 2.
// ─────────────────────────────────────────────────────────────

const ACTIVE_ID_KEY = 'mockz_space_active_project_id';
const draftKey = (id: string) => `mockz_space_${id}`;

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

export function loadDraft(projectId: string): SpaceProject | null {
  try {
    const raw = localStorage.getItem(draftKey(projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SpaceProject>;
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
      ambience: (['studio', 'gallery', 'night'] as Ambience[]).includes(parsed.ambience as Ambience)
        ? (parsed.ambience as Ambience)
        : 'studio',
      runs: Array.isArray(parsed.runs)
        ? fitRunsToVenue(normalizeRunsForVenue(parsed.runs, mergedVenue), resolveVenue(mergedVenue))
        : [],
      stands: Array.isArray(parsed.stands) ? parsed.stands : [],
      furniture: Array.isArray(parsed.furniture) ? parsed.furniture : [],
      freePanels: Array.isArray(parsed.freePanels) ? parsed.freePanels : [],
      views: Array.isArray(parsed.views) ? parsed.views : [],
      assets: Array.isArray(parsed.assets) ? parsed.assets : []
    };
  } catch {
    return null;
  }
}

export function saveDraft(project: SpaceProject): void {
  try {
    localStorage.setItem(draftKey(project.id), JSON.stringify(project));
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
