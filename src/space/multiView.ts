// Multi-vues : configurations des fenêtres (2, 4 ou 6), zoom et persistance.
import type { ViewKind } from './geometry/views';

export type MultiViewLayoutId = '2' | '4' | '6';

export interface MultiViewLayout {
  id: MultiViewLayoutId;
  label: string;
  cols: number;
  rows: number;
  count: number;
}

export const MULTI_LAYOUTS: MultiViewLayout[] = [
  { id: '2', label: '2 vues', cols: 2, rows: 1, count: 2 },
  { id: '4', label: '4 vues', cols: 2, rows: 2, count: 4 },
  { id: '6', label: '6 vues', cols: 3, rows: 2, count: 6 }
];

export interface PanePose {
  position: [number, number, number];
  target: [number, number, number];
}

export interface MultiViewPaneConfig {
  id: string;
  /** Vue prédéfinie appliquée à la fenêtre (si aucune pose ni vue enregistrée). */
  preset?: ViewKind;
  /** Vue enregistrée du projet (préférée au preset si renseignée). */
  viewId?: string;
  /** Pose libre capturée (zoom / orientation personnalisés). */
  pose?: PanePose;
}

export interface MultiViewState {
  enabled: boolean;
  layout: MultiViewLayoutId;
  panes: MultiViewPaneConfig[];
}

export const DEFAULT_PANES: MultiViewPaneConfig[] = [
  { id: 'pane-1', preset: 'perspective' },
  { id: 'pane-2', preset: 'face' },
  { id: 'pane-3', preset: 'top' },
  { id: 'pane-4', preset: 'entrance' },
  { id: 'pane-5', preset: 'back' },
  { id: 'pane-6', preset: 'drone' }
];

export function defaultMultiView(): MultiViewState {
  return {
    enabled: false,
    layout: '4',
    panes: DEFAULT_PANES.map((p) => ({ ...p }))
  };
}

export function layoutFor(id: string): MultiViewLayout {
  return MULTI_LAYOUTS.find((l) => l.id === id) ?? MULTI_LAYOUTS[1];
}

/** Fenêtres effectives pour la mise en page courante (complétées par les défauts). */
export function panesForLayout(state: MultiViewState): MultiViewPaneConfig[] {
  const { count } = layoutFor(state.layout);
  const panes = [...(state.panes ?? [])];
  for (let i = panes.length; i < count; i += 1) {
    panes.push({ ...DEFAULT_PANES[i % DEFAULT_PANES.length], id: `pane-${i + 1}` });
  }
  return panes.slice(0, count);
}

const PRESET_KINDS: ViewKind[] = ['perspective', 'top', 'face', 'entrance', 'back', 'drone', 'immersion'];

export function normalizeMultiView(raw: unknown): MultiViewState {
  const fallback = defaultMultiView();
  if (!raw || typeof raw !== 'object') return fallback;
  const src = raw as Partial<MultiViewState>;
  const layout = MULTI_LAYOUTS.some((l) => l.id === src.layout)
    ? (src.layout as MultiViewLayoutId)
    : fallback.layout;
  const panes: MultiViewPaneConfig[] = [];
  for (const p of Array.isArray(src.panes) ? src.panes.slice(0, 6) : []) {
    if (!p || typeof p !== 'object') continue;
    const id = typeof p.id === 'string' && p.id ? p.id.slice(0, 24) : `pane-${panes.length + 1}`;
    const next: MultiViewPaneConfig = { id };
    if (typeof p.preset === 'string' && PRESET_KINDS.includes(p.preset as ViewKind)) {
      next.preset = p.preset as ViewKind;
    }
    if (typeof p.viewId === 'string' && p.viewId) next.viewId = p.viewId.slice(0, 60);
    const pose = p.pose;
    if (
      pose &&
      Array.isArray(pose.position) &&
      pose.position.length === 3 &&
      pose.position.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      Array.isArray(pose.target) &&
      pose.target.length === 3 &&
      pose.target.every((n) => typeof n === 'number' && Number.isFinite(n))
    ) {
      next.pose = {
        position: [pose.position[0], pose.position[1], pose.position[2]],
        target: [pose.target[0], pose.target[1], pose.target[2]]
      };
    }
    if (!next.preset && !next.viewId && !next.pose) next.preset = 'perspective';
    panes.push(next);
  }
  const filled = panes.length > 0 ? panes : fallback.panes.map((p) => ({ ...p }));
  for (let i = filled.length; i < 6; i += 1) {
    filled.push({ ...DEFAULT_PANES[i] });
  }
  return { enabled: src.enabled === true, layout, panes: filled };
}

/** Rapproche ou éloigne la caméra du point visé (facteur < 1 : zoom avant). */
export function zoomPose(pose: PanePose, factor: number): PanePose {
  const p = pose.position;
  const t = pose.target;
  return {
    position: [
      Math.round((t[0] + (p[0] - t[0]) * factor) * 1000) / 1000,
      Math.round((t[1] + (p[1] - t[1]) * factor) * 1000) / 1000,
      Math.round((t[2] + (p[2] - t[2]) * factor) * 1000) / 1000
    ],
    target: [t[0], t[1], t[2]]
  };
}

const KEY_PREFIX = 'mockz_multiview_';

export function multiViewStorageKey(projectId: string): string {
  return `${KEY_PREFIX}${projectId}`;
}

export function loadMultiView(projectId: string): MultiViewState {
  try {
    const raw = localStorage.getItem(multiViewStorageKey(projectId));
    return raw ? normalizeMultiView(JSON.parse(raw)) : defaultMultiView();
  } catch {
    return defaultMultiView();
  }
}

export function saveMultiView(projectId: string, state: MultiViewState): void {
  try {
    localStorage.setItem(multiViewStorageKey(projectId), JSON.stringify(state));
  } catch {
    /* ignore */
  }
}
