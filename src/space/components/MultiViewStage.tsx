import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState
} from 'react';
import { ZoomIn, ZoomOut, Camera } from 'lucide-react';
import { SpaceCanvas, SpaceCanvasHandle } from './SpaceCanvas';
import type {
  AnnexSpace,
  Ambience,
  DroneFlightSettings,
  FreePanelItem,
  FurnitureItem,
  ImmersionFlightSettings,
  PanelRun,
  SafetyMarker,
  SpaceZone,
  Stand,
  Tour,
  VenueSpec,
  SavedView
} from '../types';
import {
  layoutFor,
  panesForLayout,
  zoomPose,
  type MultiViewPaneConfig,
  type MultiViewState
} from '../multiView';
import type { ViewKind } from '../geometry/views';

export interface MultiViewCanvasProps {
  venue: VenueSpec;
  runs: PanelRun[];
  stands: Stand[];
  furniture: FurnitureItem[];
  freePanels: FreePanelItem[];
  annexes?: AnnexSpace[];
  zones?: SpaceZone[];
  safety?: SafetyMarker[];
  activeSpaceId?: string | null;
  droneSettings?: DroneFlightSettings;
  immersionSettings?: ImmersionFlightSettings;
  tour: Tour;
  ambience: Ambience;
  assetData: Record<string, string>;
  economy?: boolean;
}

export interface MultiViewStageHandle {
  /** Assemble les fenêtres en une seule image PNG de la taille demandée. */
  exportImage: (width: number, height: number) => Promise<string | null>;
}

interface MultiViewStageProps {
  state: MultiViewState;
  activePaneId: string;
  onActivePane: (id: string) => void;
  onChange: (next: MultiViewState) => void;
  savedViews: SavedView[];
  canvasProps: MultiViewCanvasProps;
  onActiveHandle: (handle: SpaceCanvasHandle | null) => void;
}

const PRESET_LABELS: Array<{ id: ViewKind; label: string }> = [
  { id: 'perspective', label: 'Perspective' },
  { id: 'face', label: 'Face' },
  { id: 'top', label: 'Haut' },
  { id: 'entrance', label: 'Entrée' },
  { id: 'back', label: 'Dos' },
  { id: 'drone', label: 'Drone' },
  { id: 'immersion', label: 'Immersion' }
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

interface PaneProps {
  pane: MultiViewPaneConfig;
  index: number;
  active: boolean;
  savedViews: SavedView[];
  canvasProps: MultiViewCanvasProps;
  onActivate: () => void;
  onPatch: (patch: Partial<MultiViewPaneConfig>) => void;
  registerHandle: (id: string, handle: SpaceCanvasHandle | null) => void;
}

const MultiPane: React.FC<PaneProps> = ({
  pane,
  index,
  active,
  savedViews,
  canvasProps,
  onActivate,
  onPatch,
  registerHandle
}) => {
  const ref = useRef<SpaceCanvasHandle | null>(null);
  const [ready, setReady] = useState(false);
  const setCanvasRef = useCallback(
    (h: SpaceCanvasHandle | null) => {
      ref.current = h;
      registerHandle(pane.id, h);
    },
    [pane.id, registerHandle]
  );

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 90);
    return () => window.clearTimeout(t);
  }, []);

  const selectValue = pane.viewId
    ? `saved:${pane.viewId}`
    : pane.pose
      ? 'pose'
      : `preset:${pane.preset ?? 'perspective'}`;

  useEffect(() => {
    if (!ready) return;
    const h = ref.current;
    if (!h) return;
    if (pane.pose) {
      h.applyCameraPose(pane.pose.position, pane.pose.target, false);
    } else if (pane.viewId) {
      const view = savedViews.find((v) => v.id === pane.viewId);
      if (view) h.applyCameraPose(view.position, view.target, false);
      else if (pane.preset) h.setView(pane.preset, false);
    } else if (pane.preset) {
      h.setView(pane.preset, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pane.preset, pane.viewId, pane.pose, savedViews]);

  const zoom = (factor: number) => {
    const h = ref.current;
    const current =
      h?.getCameraPose() ??
      pane.pose ??
      (pane.viewId ? savedViews.find((v) => v.id === pane.viewId) : undefined);
    if (!current || !('position' in current)) return;
    const next = zoomPose(
      { position: current.position, target: current.target },
      factor
    );
    onPatch({ pose: next, preset: undefined, viewId: undefined });
    h?.applyCameraPose(next.position, next.target, true);
  };

  const freeze = () => {
    const pose = ref.current?.getCameraPose();
    if (!pose) return;
    onPatch({ pose, preset: undefined, viewId: undefined });
  };

  return (
    <div
      className={`relative min-h-0 min-w-0 overflow-hidden rounded-xl border-2 bg-dark-950 transition-colors ${
        active ? 'border-gold-400/80' : 'border-dark-800/80'
      }`}
      onPointerDownCapture={() => onActivate()}
    >
      <SpaceCanvas
        ref={setCanvasRef}
        {...canvasProps}
        showPanelNumbers={false}
      />
      <div className="pointer-events-auto absolute left-1.5 right-1.5 top-1.5 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-dark-700/70 bg-dark-950/85 px-1.5 py-1 text-[10px] shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={onActivate}
          aria-pressed={active}
          title="Rendre cette fenêtre active (vidéo et commandes)"
          className={`flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[10px] font-bold ${
            active ? 'bg-gold-400 text-dark-950' : 'border border-dark-700 text-dark-300 hover:text-dark-100'
          }`}
        >
          {index + 1}
        </button>
        <select
          aria-label={`Vue de la fenêtre ${index + 1}`}
          value={selectValue}
          onChange={(e) => {
            const v = e.target.value;
            if (v.startsWith('preset:')) {
              onPatch({ preset: v.slice(7) as ViewKind, pose: undefined, viewId: undefined });
            } else if (v.startsWith('saved:')) {
              onPatch({ viewId: v.slice(6), pose: undefined, preset: undefined });
            }
          }}
          className="h-6 min-w-0 flex-1 rounded-md border border-dark-700/70 bg-dark-950/80 px-1.5 text-[10px] font-semibold text-dark-100 outline-none focus:border-gold-400/60"
        >
          {pane.pose && <option value="pose">Vue libre (zoom)</option>}
          {PRESET_LABELS.map((p) => (
            <option key={p.id} value={`preset:${p.id}`}>
              {p.label}
            </option>
          ))}
          {savedViews.map((v) => (
            <option key={v.id} value={`saved:${v.id}`}>
              ★ {v.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => zoom(0.78)}
          aria-label={`Zoomer la fenêtre ${index + 1}`}
          title="Zoomer"
          className="flex h-6 w-6 items-center justify-center rounded-md border border-dark-700/70 text-dark-300 hover:border-gold-400/50 hover:text-gold-400"
        >
          <ZoomIn className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => zoom(1.28)}
          aria-label={`Dézoomer la fenêtre ${index + 1}`}
          title="Dézoomer"
          className="flex h-6 w-6 items-center justify-center rounded-md border border-dark-700/70 text-dark-300 hover:border-gold-400/50 hover:text-gold-400"
        >
          <ZoomOut className="h-3 w-3" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={freeze}
          aria-label={`Figer la vue de la fenêtre ${index + 1}`}
          title="Mémoriser le cadrage actuel de cette fenêtre"
          className="flex h-6 w-6 items-center justify-center rounded-md border border-dark-700/70 text-dark-300 hover:border-gold-400/50 hover:text-gold-400"
        >
          <Camera className="h-3 w-3" aria-hidden="true" />
        </button>
        {active && (
          <span className="rounded-md bg-gold-400/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-gold-300">
            Active
          </span>
        )}
      </div>
    </div>
  );
};

/** Grille multi-vues : jusqu'à 6 fenêtres 3D indépendantes, composables en une image. */
export const MultiViewStage = forwardRef<MultiViewStageHandle, MultiViewStageProps>(
  function MultiViewStage(
    { state, activePaneId, onActivePane, onChange, savedViews, canvasProps, onActiveHandle },
    ref
  ) {
    const handles = useRef(new Map<string, SpaceCanvasHandle>());
    const [tick, setTick] = useState(0);
    const layout = layoutFor(state.layout);
    const panes = panesForLayout(state);

    const registerHandle = useCallback((id: string, handle: SpaceCanvasHandle | null) => {
      if (handle) handles.current.set(id, handle);
      else handles.current.delete(id);
      setTick((t) => t + 1);
    }, []);

    useEffect(() => {
      onActiveHandle(handles.current.get(activePaneId) ?? null);
    }, [activePaneId, tick, onActiveHandle]);

    useEffect(() => {
      return () => onActiveHandle(null);
    }, [onActiveHandle]);

    const patchPane = (id: string, patch: Partial<MultiViewPaneConfig>) => {
      onChange({
        ...state,
        panes: panesForLayout({ ...state, layout: '6' }).map((p) =>
          p.id === id ? { ...p, ...patch } : p
        )
      });
    };

    useImperativeHandle(ref, () => ({
      exportImage: async (width: number, height: number) => {
        const cols = layout.cols;
        const rows = layout.rows;
        const gap = Math.max(4, Math.round(Math.min(width, height) * 0.006));
        const cellW = Math.max(64, Math.floor((width - gap * (cols - 1)) / cols));
        const cellH = Math.max(64, Math.floor((height - gap * (rows - 1)) / rows));
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        const ctx = out.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#0c0a07';
        ctx.fillRect(0, 0, width, height);
        for (let i = 0; i < panes.length; i += 1) {
          const pane = panes[i];
          const handle = handles.current.get(pane.id);
          if (!handle) continue;
          const url = handle.exportImage('png', { width: cellW, height: cellH });
          if (!url) continue;
          const img = await loadImage(url);
          if (!img) continue;
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = col * (cellW + gap);
          const y = row * (cellH + gap);
          ctx.drawImage(img, x, y, cellW, cellH);
        }
        return out.toDataURL('image/png');
      }
    }));

    return (
      <div
        className="absolute inset-0 z-0 grid gap-1.5 bg-dark-950 p-1.5"
        style={{
          gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`
        }}
        role="group"
        aria-label={`Multi-vues : ${panes.length} fenêtres`}
      >
        {panes.map((pane, index) => (
          <MultiPane
            key={pane.id}
            pane={pane}
            index={index}
            active={pane.id === activePaneId}
            savedViews={savedViews}
            canvasProps={canvasProps}
            onActivate={() => onActivePane(pane.id)}
            onPatch={(patch) => patchPane(pane.id, patch)}
            registerHandle={registerHandle}
          />
        ))}
      </div>
    );
  }
);

export default MultiViewStage;
