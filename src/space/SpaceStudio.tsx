import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Crosshair,
  Eye,
  FolderOpen,
  Gauge,
  Images,
  Keyboard,
  Loader2,
  Magnet,
  Redo2,
  Share2,
  SlidersHorizontal,
  Undo2,
  X
} from 'lucide-react';
import '../styles/space-shell.css';
import { useSpaceProject } from './state/projectStore';
import { useSpaceAssets } from './state/assetsStore';
import { useWorkspaceCloudSync } from './state/useWorkspaceSync';
import { SpaceCanvas, SpaceCanvasHandle } from './components/SpaceCanvas';
import { MultiViewStage, MultiViewStageHandle } from './components/MultiViewStage';
import {
  MULTI_LAYOUTS,
  defaultMultiView,
  loadMultiView,
  panesForLayout,
  saveMultiView,
  type MultiViewState
} from './multiView';
import { SetupWizard } from './components/SetupWizard';
import { PanelsPanel } from './components/PanelsPanel';
import { ElementsPanel, SelectedElement } from './components/ElementsPanel';
import { AssetsPanel } from './components/AssetsPanel';
import { PresentPanel } from './components/PresentPanel';
import { ViewsBar } from './components/ViewsBar';
import { TourHud } from './components/TourHud';
import { TourLiveState } from './scene/TourController';
import { StudioView, ViewKind } from './geometry/views';
import { DRONE_TOTAL_SECONDS, droneFlightSettings } from './geometry/drone';
import { IMMERSION_TOTAL_SECONDS, immersionFlightSettings } from './geometry/immersion';
import { resolveVenue } from './geometry/room';
import { prepareTourPlayerData } from './geometry/tourMath';
import { clampPlacement, entranceCarpetPlacement, freeSpot } from './geometry/placement';
import {
  SceneEntity,
  SpaceComment,
  SpaceCommentPin,
  SpaceShareRef,
  SavedView,
  Ambience,
  FurnitureKind
} from './types';
import { SpaceShareModal } from './components/SpaceShareModal';
import { VideoExportModal, VideoPlan } from './components/VideoExportModal';
import { ImageExportModal } from './components/ImageExportModal';
import { CommandPalette, Command } from './components/CommandPalette';
import { createFurnitureItem, createFreePanelItem, FURNITURE_ORDER, FURNITURE_SPECS } from './furniture';
import { KIND_SEARCH_KEYWORDS } from './furnitureSearch';
import { pushRecentKind } from './libraryPrefs';
import { clampToVenue, snapPlacement } from './snap';
import { applyMarqueeSelection, marqueeModeFor } from './marquee';
import { lockedGroupIds } from './groups';
import { brandNewFurniture } from './brand';
import { layerLocksFurniture, layerLocksPanel, withLayerFlags, withPanelLayerFlags } from './layers';
import { useModalFocus } from '../utils/useModalFocus';
import { makeId } from './utils/format';
import { VideoExportOptions, videoAspect } from './video/exportSettings';
import { FlightSettings } from './components/FlightSettings';
import { ThemeToggle } from '../components/ThemeToggle';
import { QualityMode, readQuality, saveQuality } from './performance';
import { isKindUnlocked, packForKind } from './contentPacks';
import {
  pasteIntoProject,
  readClipboard,
  writeClipboard,
  type ClipboardPayload
} from './clipboard';
import {
  diffProjectVersions,
  getVersion,
  listVersions,
  saveVersion,
  type VersionDiff
} from './versions';
import { buildSceneClipboard, pasteSceneAt, previewScenePaste } from './sceneClipboard';
import { effectiveEntitlements, watermarkFor } from '../utils/plan';
import { addDiscreetWatermark } from '../utils/watermark';
import { buildLocalPreviewUrl } from './cloud/snapshot';
import {
  assignAssetsFromPanel,
  findPanelInRuns,
  totalPanelCount
} from './geometry/panels';

type StudioStep = 'espace' | 'habiller' | 'amenager' | 'presenter';

const STUDIO_STEPS: Array<{ id: StudioStep; num: string; label: string }> = [
  { id: 'espace', num: '01', label: 'Espace' },
  { id: 'habiller', num: '02', label: 'Habiller' },
  { id: 'amenager', num: '03', label: 'Aménager' },
  { id: 'presenter', num: '04', label: 'Présenter' }
];

const fmt = (value: number, decimals = 2) =>
  value.toLocaleString('fr-FR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
    useGrouping: false
  });

/**
 * Mockz Espace — Phase 2 : pièce 3D, entrée designée, panneaux &
 * visuels transparents, bibliothèque d'assets, dépôt direct en 3D.
 */
export const SpaceStudio: React.FC = () => {
  const {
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
    canUndo,
    canRedo
  } = useSpaceProject();
  const { assetData, importFiles, removeAsset } = useSpaceAssets(
    project.assets,
    mutateProject
  );
  const cloudSync = useWorkspaceCloudSync(project);

  const canvasRef = useRef<SpaceCanvasHandle | null>(null);
  const multiRef = useRef<MultiViewStageHandle>(null);
  const [multiView, setMultiView] = useState<MultiViewState>(() => loadMultiView(project.id));
  const [activePaneId, setActivePaneId] = useState('pane-1');
  useEffect(() => {
    setMultiView(loadMultiView(project.id));
    setActivePaneId(panesForLayout(loadMultiView(project.id))[0]?.id ?? 'pane-1');
  }, [project.id]);
  useEffect(() => {
    saveMultiView(project.id, multiView);
  }, [project.id, multiView]);
  useEffect(() => {
    if (!multiView.enabled) return;
    const panes = panesForLayout(multiView);
    if (!panes.some((p) => p.id === activePaneId)) setActivePaneId(panes[0]?.id ?? 'pane-1');
  }, [multiView, activePaneId]);
  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [step, setStep] = useState<StudioStep>('espace');
  const deleteSelectedRef = useRef<() => void>(() => {});
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [tourState, setTourState] = useState<TourLiveState | null>(null);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [feedbackComments, setFeedbackComments] = useState<SpaceComment[]>([]);
  const [selectedElements, setSelectedElements] = useState<SelectedElement[]>([]);
  const [videoOpen, setVideoOpen] = useState(false);
  const [imageOpen, setImageOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pendingPaste, setPendingPaste] = useState<ClipboardPayload | null>(null);
  const [pastePoint, setPastePoint] = useState<{ x: number; z: number } | null>(null);
  const [exportWithoutFigures, setExportWithoutFigures] = useState(false);
  const [compareCard, setCompareCard] = useState<{
    name: string;
    createdAt: string;
    diff: VersionDiff;
  } | null>(null);
  const [quality, setQuality] = useState<QualityMode>(() => readQuality());
  const toggleQuality = () => {
    const next: QualityMode = quality === 'eco' ? 'standard' : 'eco';
    setQuality(next);
    saveQuality(next);
  };
  const [magnet, setMagnet] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mockz-space-magnet') !== '0';
    } catch {
      return true;
    }
  });
  const [flightPanelOpen, setFlightPanelOpen] = useState(false);
  const [followSelection, setFollowSelection] = useState(true);
  const [activeSpaceId, setActiveSpaceId] = useState<string>('main');
  const selectedElement = selectedElements.length === 1 ? selectedElements[0] : null;

  const venue = project.venue;
  const rv = resolveVenue(venue);
  const panelCount = totalPanelCount(project.runs);
  // Calques : la scène et les interactions reçoivent les drapeaux fusionnés (calque + élément).
  const layeredFurniture = useMemo(
    () => withLayerFlags(project.furniture ?? [], project.layers),
    [project.furniture, project.layers]
  );
  const layeredFreePanels = useMemo(
    () => withPanelLayerFlags(project.freePanels ?? [], project.layers),
    [project.freePanels, project.layers]
  );

  // Épingles des retours client chargés depuis le partage (numérotation = ordre des commentaires)
  const feedbackPins = useMemo<SpaceCommentPin[]>(() => {
    const list: SpaceCommentPin[] = [];
    feedbackComments.forEach((c, index) => {
      if (c.target.kind === 'panel') {
        list.push({
          id: c.id,
          number: index + 1,
          anchor: c.target.anchor,
          resolved: c.resolved
        });
      }
    });
    return list;
  }, [feedbackComments]);

  const homeHref = typeof window !== 'undefined' ? window.location.pathname : '/';

  useEffect(() => {
    if (viewKind !== 'drone' && viewKind !== 'immersion') setFlightPanelOpen(false);
  }, [viewKind]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  // Fermer la bibliothèque avec Échap
  useEffect(() => {
    if (!libraryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLibraryOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [libraryOpen]);

  // Si le panneau sélectionné disparaît (suppression, undo, changement de forme)
  useEffect(() => {
    if (selectedPanelId && !findPanelInRuns(project.runs, selectedPanelId)) {
      setSelectedPanelId(null);
    }
  }, [project.runs, selectedPanelId]);

  // Si des éléments sélectionnés disparaissent (suppression, undo, changement)
  useEffect(() => {
    setSelectedElements((prev) => {
      if (prev.length === 0) return prev;
      const next = prev.filter((el) => {
        const list = el.type === 'furniture' ? project.furniture : project.freePanels;
        return !!list?.some((x) => x.id === el.id);
      });
      return next.length === prev.length ? prev : next;
    });
  }, [project.furniture, project.freePanels]);

  useEffect(() => {
    if (activeSpaceId === 'main') return;
    if (!project.annexes?.some((a) => a.id === activeSpaceId)) setActiveSpaceId('main');
  }, [project.annexes, activeSpaceId]);

  // Raccourcis annuler / rétablir
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const key = e.key.toLowerCase();
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (key === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const handleSetView = useCallback((kind: ViewKind) => {
    setActiveSavedId(null);
    setViewKind(kind);
    canvasRef.current?.setView(kind, true);
  }, []);

  // ── Vues enregistrées ─────────────────────────────────────
  const handleSaveView = useCallback(() => {
    const pose = canvasRef.current?.getCameraPose();
    if (!pose) return;
    const view: SavedView = {
      id: `view-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      name: `Vue ${project.views.length + 1}`,
      position: pose.position,
      target: pose.target
    };
    updateProject({ views: [...project.views, view] });
    setActiveSavedId(view.id);
    showToast(`Vue « ${view.name} » enregistrée`);
  }, [project.views, updateProject, showToast]);

  const handleApplySavedView = useCallback(
    (view: SavedView) => {
      canvasRef.current?.applyCameraPose(view.position, view.target, true);
      setViewKind('free');
      setActiveSavedId(view.id);
      showToast(`Vue « ${view.name} »`);
    },
    [showToast]
  );

  const handleDeleteSavedView = useCallback(
    (id: string) => {
      updateProject({ views: project.views.filter((v) => v.id !== id) });
      setActiveSavedId((cur) => (cur === id ? null : cur));
    },
    [project.views, updateProject]
  );

  const handlePublished = useCallback(
    (ref: SpaceShareRef) => {
      setShareInfo(ref);
      showToast(`Espace publié · v${ref.version}`);
    },
    [setShareInfo, showToast]
  );

  const handlePreviewClient = useCallback(() => {
    const url = buildLocalPreviewUrl(window.location.origin, window.location.pathname, project.id);
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    if (!win) window.location.href = url;
  }, [project.id]);

  // ── Parcours POV ──────────────────────────────────────────
  const handleStartTour = useCallback(() => {
    if (project.tour.waypoints.length === 0) {
      setStep('presenter');
      showToast('Ajoutez au moins un point au parcours');
      return;
    }
    const ok = canvasRef.current?.startTour();
    if (ok) setViewKind('free');
  }, [project.tour.waypoints.length, showToast]);

  const handleStopTour = useCallback(() => {
    canvasRef.current?.stopTour();
    setTourState(null);
  }, []);

  // Clavier en mode parcours : Espace = play/pause, ←/→ = points, Échap = quitter
  useEffect(() => {
    if (!tourState) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        canvasRef.current?.tourControl('toggle');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        canvasRef.current?.tourControl('next');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        canvasRef.current?.tourControl('prev');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleStopTour();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tourState, handleStopTour]);

  const handleExportImage = useCallback(
    async ({ width, height }: { width: number; height: number }) => {
      const hideFigures =
        project.hideFiguresOnExport === true &&
        (project.furniture ?? []).some((f) => f.kind === 'figure');
      if (hideFigures) {
        setExportWithoutFigures(true);
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolve, 90)));
        });
      }
      let dataUrl = multiView.enabled
        ? await multiRef.current?.exportImage(width, height)
        : canvasRef.current?.exportImage('png', { width, height });
      if (hideFigures) setExportWithoutFigures(false);
      if (!dataUrl) return false;
      const mark = watermarkFor(effectiveEntitlements());
      if (mark) {
        dataUrl = await addDiscreetWatermark(dataUrl, mark, {
          logoDataUrl: project.brand?.logoDataUrl ?? null
        });
      }
      const slug = (project.name || 'vue')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .toLowerCase()
        .slice(0, 40);
      const link = document.createElement('a');
      link.download = `mockz-espace-${slug || 'vue'}-${width}x${height}.png`;
      link.href = dataUrl;
      link.click();
      showToast(`Image ${width} × ${height} px exportée`);
      return true;
    },
    [project.name, project.brand, project.hideFiguresOnExport, project.furniture, multiView.enabled, showToast]
  );

  // ── Raccourcis d'édition : dupliquer (⌘D) et pivoter (R) la sélection ──
  const duplicateSelectedElements = useCallback(() => {
    if (selectedElements.length === 0) return;
    const ids = new Set(selectedElements.map((el) => el.id));
    const round = (v: number) => Math.round(v * 100) / 100;
    const dupFurniture = (project.furniture ?? [])
      .filter((f) => ids.has(f.id))
      .map((f) => ({ ...f, id: makeId('fur'), x: round(f.x + 0.4), z: round(f.z + 0.4) }));
    const dupFree = (project.freePanels ?? [])
      .filter((f) => ids.has(f.id))
      .map((f) => ({ ...f, id: makeId('fpl'), x: round(f.x + 0.4), z: round(f.z + 0.4) }));
    if (dupFurniture.length === 0 && dupFree.length === 0) return;
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), ...dupFurniture],
      freePanels: [...(prev.freePanels ?? []), ...dupFree]
    }));
    setSelectedElements([
      ...dupFurniture.map((f) => ({ type: 'furniture' as const, id: f.id })),
      ...dupFree.map((f) => ({ type: 'freePanel' as const, id: f.id }))
    ]);
  }, [selectedElements, project.furniture, project.freePanels, mutateProject]);

  const rotateSelectedElements = useCallback(() => {
    if (selectedElements.length === 0) return;
    const ids = new Set(selectedElements.map((el) => el.id));
    const turn = (r: number) => (r + Math.PI / 2) % (Math.PI * 2);
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        ids.has(f.id) ? { ...f, rotation: turn(f.rotation) } : f
      ),
      freePanels: (prev.freePanels ?? []).map((f) =>
        ids.has(f.id) ? { ...f, rotation: turn(f.rotation) } : f
      )
    }));
  }, [selectedElements, mutateProject]);

  // ── Palette de commandes (⌘/Ctrl + K) ─────────────────────
  const addFurnitureFromPalette = useCallback(
    (kind: FurnitureKind) => {
      if (!isKindUnlocked(kind, effectiveEntitlements())) {
        const pack = packForKind(kind);
        showToast(
          `${FURNITURE_SPECS[kind].label} : pack « ${pack?.name ?? 'premium'} » — débloquez-le dans Offre & packs.`
        );
        return;
      }
      const id = makeId('fur');
      const spec = FURNITURE_SPECS[kind];
      let x: number;
      let z: number;
      let rotation = 0;
      if (kind === 'carpet') {
        const spot = entranceCarpetPlacement(
          project.venue,
          spec.defaults.depth,
          spec.defaults.width
        );
        x = spot.x;
        z = spot.z;
        rotation = spot.rotation;
      } else {
        const spot = freeSpot(project, spec.defaults.width, spec.defaults.depth);
        x = spot.x;
        z = spot.z;
      }
      const item = brandNewFurniture(project, createFurnitureItem(kind, id, x, z, rotation));
      mutateProject((prev) => ({ ...prev, furniture: [...(prev.furniture ?? []), item] }));
      pushRecentKind(kind);
      setSelectedElements([{ type: 'furniture', id }]);
      setSelectedPanelId(null);
      setStep('amenager');
      showToast(`${spec.label} ajouté`);
    },
    [project, mutateProject, showToast]
  );

  /** Dépôt d'un élément de la bibliothèque sur la scène 3D, à la position du pointeur. */
  const handleDropLibrary = useCallback(
    (kind: string, clientX: number, clientY: number) => {
      const rv = resolveVenue(venue);
      const floor = canvasRef.current?.getFloorPoint(clientX, clientY) ?? { x: 0, z: 0 };
      const dropSpot = (w: number, d: number) => clampToVenue(rv, floor.x, floor.z, w, d);
      if (kind === 'freePanel') {
        const id = makeId('fpl');
        const clamped = dropSpot(1.2, 0.3);
        const snapped = snapPlacement(rv, clamped.x, clamped.z, 1.2, 0.3, magnet);
        const item = createFreePanelItem(id, snapped.x, snapped.z, 0);
        mutateProject((prev) => ({ ...prev, freePanels: [...(prev.freePanels ?? []), item] }));
        setSelectedElements([{ type: 'freePanel', id }]);
        setSelectedPanelId(null);
        setStep('amenager');
        showToast('Panneau libre déposé');
        return;
      }
      const spec = FURNITURE_SPECS[kind as FurnitureKind];
      if (!spec) return;
      if (!isKindUnlocked(kind as FurnitureKind, effectiveEntitlements())) {
        const pack = packForKind(kind as FurnitureKind);
        showToast(
          `${spec.label} : pack « ${pack?.name ?? 'premium'} » — débloquez-le dans Offre & packs.`
        );
        return;
      }
      const id = makeId('fur');
      const clampedDrop = dropSpot(spec.defaults.width, spec.defaults.depth);
      const snapped = snapPlacement(
        rv,
        clampedDrop.x,
        clampedDrop.z,
        spec.defaults.width,
        spec.defaults.depth,
        magnet
      );
      const item = brandNewFurniture(
        project,
        createFurnitureItem(kind as FurnitureKind, id, snapped.x, snapped.z, 0)
      );
      mutateProject((prev) => ({ ...prev, furniture: [...(prev.furniture ?? []), item] }));
      pushRecentKind(kind);
      setSelectedElements([{ type: 'furniture', id }]);
      setSelectedPanelId(null);
      setStep('amenager');
      showToast(`${spec.label} déposé`);
    },
    [project, magnet, mutateProject, showToast]
  );

  const addFreePanelFromPalette = useCallback(() => {
    const id = makeId('fpl');
    const spot = freeSpot(project, 1.2, 0.3);
    const item = createFreePanelItem(id, spot.x, spot.z, 0);
    mutateProject((prev) => ({ ...prev, freePanels: [...(prev.freePanels ?? []), item] }));
    setSelectedElements([{ type: 'freePanel', id }]);
    setSelectedPanelId(null);
    setStep('amenager');
    showToast('Panneau libre ajouté');
  }, [project, mutateProject, showToast]);

  const confirmScenePaste = (at?: { x: number; z: number }) => {
    if (!pendingPaste) return;
    const res = pasteSceneAt(project, pendingPaste, at ?? pastePoint ?? { x: 0, z: 0 });
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), ...res.furniture],
      freePanels: [...(prev.freePanels ?? []), ...res.freePanels],
      zones: [...(prev.zones ?? []), ...res.zones],
      assets: res.assets
    }));
    setPendingPaste(null);
    setPastePoint(null);
    showToast(`Scène collée : ${res.added} élément${res.added > 1 ? 's' : ''}`);
  };

  const paletteCommands = useMemo<Command[]>(() => {
    const list: Command[] = [];
    const stepHints: Record<StudioStep, string> = {
      espace: '1',
      habiller: '2',
      amenager: '3',
      presenter: '4'
    };
    STUDIO_STEPS.forEach((s) => {
      list.push({
        id: `step-${s.id}`,
        group: 'Étapes',
        label: `Aller à ${s.label}`,
        hint: stepHints[s.id],
        keywords: `etape ${s.label}`,
        run: () => setStep(s.id)
      });
    });
    const paletteViews: Array<[ViewKind, string, string]> = [
      ['perspective', 'Perspective', 'vue 3d isometrique'],
      ['face', 'Face', 'front facade'],
      ['entrance', 'Entrée', 'door porte'],
      ['back', 'Dos', 'arriere'],
      ['top', 'Haut', 'plan dessus'],
      ['drone', 'Drone', 'vol aérien'],
      ['immersion', 'Immersion', 'visite interieur']
    ];
    paletteViews.forEach(([kind, label, kw]) => {
      list.push({
        id: `view-${kind}`,
        group: 'Vues',
        label: `Vue ${label}`,
        keywords: kw,
        run: () => handleSetView(kind)
      });
    });
    project.views.forEach((view) => {
      list.push({
        id: `saved-${view.id}`,
        group: 'Vues enregistrées',
        label: `Vue enregistrée « ${view.name} »`,
        run: () => handleApplySavedView(view)
      });
    });
    (
      [
        ['studio', 'Studio'],
        ['gallery', 'Galerie'],
        ['night', 'Nuit']
      ] as Array<[Ambience, string]>
    ).forEach(([id, label]) => {
      list.push({
        id: `amb-${id}`,
        group: 'Ambiances',
        label: `Ambiance ${label}`,
        keywords: 'ambiance lumiere decor',
        run: () => {
          updateProject({ ambience: id });
          showToast(`Ambiance ${label}`);
        }
      });
    });
    if (canUndo) {
      list.push({ id: 'act-undo', group: 'Actions', label: 'Annuler', hint: '⌘Z', run: undo });
    }
    if (canRedo) {
      list.push({ id: 'act-redo', group: 'Actions', label: 'Rétablir', hint: '⇧⌘Z', run: redo });
    }
    if (selectedElements.length > 0 || selectedPanelId) {
      list.push({
        id: 'act-clear-sel',
        group: 'Actions',
        label: 'Tout désélectionner',
        hint: 'Échap',
        keywords: 'deselectionner vider selection',
        run: () => {
          setSelectedElements([]);
          setSelectedPanelId(null);
        }
      });
    }
    if (selectedElements.length > 0) {
      list.push({
        id: 'act-dup',
        group: 'Actions',
        label: 'Dupliquer la sélection',
        hint: '⌘D',
        run: duplicateSelectedElements
      });
      list.push({
        id: 'act-rot',
        group: 'Actions',
        label: 'Pivoter la sélection',
        hint: 'R',
        run: rotateSelectedElements
      });
      list.push({
        id: 'act-remove',
        group: 'Actions',
        label: 'Retirer la sélection',
        hint: 'Suppr',
        keywords: 'supprimer retirer effacer',
        run: () => deleteSelectedRef.current()
      });
      list.push({
        id: 'act-frame',
        group: 'Actions',
        label: 'Cadrer la sélection',
        hint: 'F',
        keywords: 'zoom centrer orbite',
        run: () => canvasRef.current?.focusSelection(true)
      });
    }
    const stepIndex = STUDIO_STEPS.findIndex((s) => s.id === step);
    const nextStep = STUDIO_STEPS[Math.min(STUDIO_STEPS.length - 1, stepIndex + 1)];
    const prevStep = STUDIO_STEPS[Math.max(0, stepIndex - 1)];
    if (nextStep && nextStep.id !== step) {
      list.push({
        id: 'nav-next-step',
        group: 'Étapes',
        label: `Étape suivante : ${nextStep.label}`,
        keywords: 'navigation etape suivant',
        run: () => setStep(nextStep.id)
      });
    }
    if (prevStep && prevStep.id !== step) {
      list.push({
        id: 'nav-prev-step',
        group: 'Étapes',
        label: `Étape précédente : ${prevStep.label}`,
        keywords: 'navigation etape precedent',
        run: () => setStep(prevStep.id)
      });
    }
    list.push({
      id: 'act-saveview',
      group: 'Actions',
      label: 'Enregistrer la vue actuelle',
      keywords: 'vue camera snapshot',
      run: handleSaveView
    });
    list.push({
      id: 'act-image',
      group: 'Actions',
      label: 'Exporter une image…',
      keywords: 'png export capture',
      run: () => setImageOpen(true)
    });
    list.push({
      id: 'act-video',
      group: 'Actions',
      label: 'Exporter une vidéo…',
      keywords: 'mp4 webm export',
      run: () => setVideoOpen(true)
    });
    list.push({
      id: 'act-share',
      group: 'Actions',
      label: 'Partager…',
      keywords: 'lien client publier',
      run: () => setShareOpen(true)
    });
    list.push({
      id: 'act-assets',
      group: 'Actions',
      label: 'Bibliothèque de visuels',
      keywords: 'assets images logos',
      run: () => setLibraryOpen(true)
    });
    list.push({
      id: 'act-help',
      group: 'Actions',
      label: 'Aide et raccourcis clavier',
      hint: '?',
      run: () => setHelpOpen(true)
    });
    FURNITURE_ORDER.forEach((kind) => {
      const spec = FURNITURE_SPECS[kind];
      list.push({
        id: `add-${kind}`,
        group: 'Ajouter un élément',
        label: `Ajouter : ${spec.label}`,
        hint: spec.label,
        keywords: `${spec.hint} ${KIND_SEARCH_KEYWORDS[kind] ?? ''}`,
        run: () => addFurnitureFromPalette(kind)
      });
    });
    list.push({
      id: 'add-free-panel',
      group: 'Ajouter un élément',
      label: 'Ajouter : Panneau libre',
      keywords: 'panneau libre cloison stand separateur',
      run: addFreePanelFromPalette
    });
    list.push({
      id: 'scene-copy',
      group: 'Actions',
      label: 'Copier toute la scène',
      keywords: 'presse-papiers dupliquer transfert autre projet',
      run: () => {
        const payload = buildSceneClipboard(project);
        if (!payload) {
          showToast('La scène est vide : rien à copier');
          return;
        }
        writeClipboard(payload);
        showToast(`Scène copiée : ${payload.items.length} éléments`);
      }
    });
    const sceneClip = readClipboard();
    if (sceneClip) {
      const pv = previewScenePaste(sceneClip, { x: 0, z: 0 });
      list.push({
        id: 'scene-paste',
        group: 'Actions',
        label: `Coller la scène « ${pv.sourceName} » (${pv.count} él. · ${pv.width.toFixed(1)} × ${pv.depth.toFixed(1)} m)`,
        keywords: 'coller presse-papiers transfert scene',
        run: () => setPendingPaste(sceneClip)
      });
    }

    return list;
  }, [
    project.views,
    updateProject,
    handleSetView,
    handleApplySavedView,
    handleSaveView,
    undo,
    redo,
    canUndo,
    canRedo,
    selectedElements,
    selectedPanelId,
    step,
    duplicateSelectedElements,
    rotateSelectedElements,
    addFurnitureFromPalette,
    addFreePanelFromPalette,
    showToast
  ]);

  const helpRef = useRef<HTMLDivElement>(null);
  useModalFocus(helpRef, helpOpen, { onEscape: () => setHelpOpen(false) });

  const quickSaveVersion = useCallback(() => {
    try {
      const v = saveVersion(project, '', null);
      showToast(`Version « ${v.name} » enregistrée`);
      window.dispatchEvent(new CustomEvent('mockz:versions-updated'));
    } catch {
      showToast('Enregistrement de version impossible');
    }
  }, [project, showToast]);

  const pasteClipboardSelection = useCallback(() => {
    const payload = readClipboard();
    if (!payload) {
      showToast('Presse-papiers vide');
      return;
    }
    const res = pasteIntoProject(project, payload);
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), ...res.furniture],
      freePanels: [...(prev.freePanels ?? []), ...res.freePanels],
      zones: [...(prev.zones ?? []), ...res.zones],
      assets: res.assets
    }));
    showToast(`Collé : ${res.added} élément${res.added > 1 ? 's' : ''}`);
  }, [project, mutateProject, showToast]);

  const compareLatestVersion = useCallback(() => {
    if (compareCard) {
      setCompareCard(null);
      return;
    }
    const versions = listVersions(project.id);
    if (versions.length === 0) {
      showToast('Aucune version enregistrée à comparer');
      return;
    }
    const latest = versions[0];
    const ver = getVersion(project.id, latest.id);
    if (!ver) return;
    setCompareCard({
      name: latest.name,
      createdAt: latest.createdAt,
      diff: diffProjectVersions(ver.project, project)
    });
  }, [project, compareCard, showToast]);

  // Raccourcis généraux : étapes (1 à 4), aide (?), dupliquer (⌘D), pivoter (R), version (⌘S), coller (⌘⇧V), comparer (V).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tourState) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        quickSaveVersion();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboardSelection();
        return;
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (e.key === '?' && !mod) {
        e.preventDefault();
        setHelpOpen(true);
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        if (selectedElements.length === 0) return;
        e.preventDefault();
        duplicateSelectedElements();
        return;
      }
      if (!mod && !e.altKey && e.key.toLowerCase() === 'r') {
        if (selectedElements.length === 0) return;
        e.preventDefault();
        rotateSelectedElements();
        return;
      }
      if (!mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        compareLatestVersion();
        return;
      }
      if (!mod && !e.altKey && !e.shiftKey && ['1', '2', '3', '4'].includes(e.key)) {
        const item = STUDIO_STEPS[Number(e.key) - 1];
        if (item) {
          e.preventDefault();
          setStep(item.id);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    tourState,
    selectedElements,
    duplicateSelectedElements,
    rotateSelectedElements,
    quickSaveVersion,
    pasteClipboardSelection,
    compareLatestVersion
  ]);

  const handleSelectPanel = useCallback((id: string | null) => {
    setSelectedPanelId(id);
    if (id) {
      setSelectedElements([]);
      setStep('habiller');
    }
  }, []);

  /** Changer d'espace de travail (pièce principale ou annexe) recentre aussi
   * l'orbite sur cet espace : on libère la sélection d'un élément ou panneau. */
  const handleActiveSpaceChange = useCallback((id: string) => {
    setActiveSpaceId(id);
    setSelectedElements([]);
    setSelectedPanelId(null);
    setActiveSavedId(null);
  }, []);

  /** Membres du même groupe qu'un élément (sélection et déplacement ensemble). */
  const expandGroup = useCallback(
    (el: SelectedElement): SelectedElement[] => {
      const src =
        el.type === 'furniture' ? project.furniture ?? [] : project.freePanels ?? [];
      const hit = (src as Array<{ id: string; groupId?: string | null }>).find(
        (x) => x.id === el.id
      );
      const gid = hit?.groupId ?? null;
      if (!gid) return [el];
      const members: SelectedElement[] = [
        ...(project.furniture ?? [])
          .filter((f) => f.groupId === gid)
          .map((f) => ({ type: 'furniture' as const, id: f.id })),
        ...(project.freePanels ?? [])
          .filter((f) => f.groupId === gid)
          .map((f) => ({ type: 'freePanel' as const, id: f.id }))
      ];
      return members.length > 0 ? members : [el];
    },
    [project.furniture, project.freePanels]
  );

  const handleSelectElement = useCallback(
    (el: SelectedElement | null) => {
      setSelectedElements(el ? expandGroup(el) : []);
      if (el) {
        setSelectedPanelId(null);
        setStep('amenager');
      }
    },
    [expandGroup]
  );

  /** Sélection par rectangle : remplacement, union (Maj/Ctrl) ou soustraction (Alt). */
  const handleSelectEntities = useCallback(
    (
      ents: Array<{ type: 'furniture' | 'freePanel'; id: string }>,
      additive = false,
      subtract = false
    ) => {
      setSelectedPanelId(null);
      setSelectedElements((prev) =>
        applyMarqueeSelection(prev, ents, marqueeModeFor(additive, subtract)) as SelectedElement[]
      );
      setStep('amenager');
    },
    []
  );

  const handleSelectEntity = useCallback(
    (ent: SceneEntity | null, additive = false) => {
      if (!ent) {
        if (additive) return;
        setSelectedPanelId(null);
        setSelectedElements([]);
        return;
      }
      if (ent.type === 'panel') {
        setSelectedPanelId(ent.id);
        setSelectedElements([]);
        setStep('habiller');
        return;
      }
      if (ent.type === 'annex') {
        setActiveSpaceId(ent.id);
        setSelectedPanelId(null);
        setSelectedElements([]);
        setStep('espace');
        return;
      }
      setSelectedPanelId(null);
      setSelectedElements((prev) => {
        if (additive) {
          const exists = prev.some((el) => el.type === ent.type && el.id === ent.id);
          return exists
            ? prev.filter((el) => !(el.type === ent.type && el.id === ent.id))
            : [...prev, { type: ent.type, id: ent.id }];
        }
        return expandGroup({ type: ent.type, id: ent.id });
      });
      setStep('amenager');
    },
    [expandGroup]
  );

  const handleMoveEntity = useCallback(
    (type: 'furniture' | 'freePanel', id: string, x: number, z: number) => {
      mutateProjectLive((prev) =>
        type === 'furniture'
          ? {
              ...prev,
              furniture: (prev.furniture ?? []).map((f) =>
                f.id === id ? { ...f, x, z } : f
              )
            }
          : {
              ...prev,
              freePanels: (prev.freePanels ?? []).map((f) =>
                f.id === id ? { ...f, x, z } : f
              )
            }
      );
    },
    [mutateProjectLive]
  );

  const handleEntityDragStart = useCallback(() => {
    beginTransaction();
  }, [beginTransaction]);

  const handleMoveEntities = useCallback(
    (moves: Array<{ type: 'furniture' | 'freePanel'; id: string; x: number; z: number }>) => {
      if (moves.length === 0) return;
      const fMap = new Map<string, { x: number; z: number }>();
      const pMap = new Map<string, { x: number; z: number }>();
      for (const m of moves) {
        if (m.type === 'furniture') fMap.set(m.id, { x: m.x, z: m.z });
        else pMap.set(m.id, { x: m.x, z: m.z });
      }
      mutateProjectLive((prev) => ({
        ...prev,
        furniture: (prev.furniture ?? []).map((f) => {
          const pos = fMap.get(f.id);
          return pos ? { ...f, x: pos.x, z: pos.z } : f;
        }),
        freePanels: (prev.freePanels ?? []).map((f) => {
          const pos = pMap.get(f.id);
          return pos ? { ...f, x: pos.x, z: pos.z } : f;
        })
      }));
    },
    [mutateProjectLive]
  );

  const deleteSelectedElements = useCallback(() => {
    if (selectedElements.length === 0) return;
    // Les éléments verrouillés ne partent pas (à déverrouiller d'abord).
    const lockedIds = new Set<string>([
      ...(project.furniture ?? [])
        .filter((f) => layerLocksFurniture(f, project.layers))
        .map((f) => f.id),
      ...(project.freePanels ?? [])
        .filter((f) => layerLocksPanel(f, project.layers))
        .map((f) => f.id)
    ]);
    const groupLocked = lockedGroupIds(project, selectedElements.map((el) => el.id));
    const removable = selectedElements.filter((el) => !lockedIds.has(el.id) && !groupLocked.has(el.id));
    if (removable.length === 0) {
      showToast('Sélection verrouillée : déverrouillez-la pour la retirer');
      return;
    }
    const fIds = new Set(removable.filter((el) => el.type === 'furniture').map((el) => el.id));
    const pIds = new Set(removable.filter((el) => el.type === 'freePanel').map((el) => el.id));
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).filter((f) => !fIds.has(f.id)),
      freePanels: (prev.freePanels ?? []).filter((p) => !pIds.has(p.id))
    }));
    const count = removable.length;
    setSelectedElements([]);
    showToast(
      count > 1 ? `${count} éléments retirés de l’espace` : 'Élément retiré de l’espace'
    );
  }, [selectedElements, project.furniture, project.freePanels, project.layers, mutateProject, showToast]);

  deleteSelectedRef.current = deleteSelectedElements;

  const nudgeSelectedElements = useCallback(
    (dx: number, dz: number) => {
      if (selectedElements.length === 0) return;
      const venueSpec = venue;
      const resolved = resolveVenue(venueSpec);
      const ids = new Set(selectedElements.map((el) => el.id));
      mutateProject((prev) => ({
        ...prev,
        furniture: (prev.furniture ?? []).map((f) => {
          if (!ids.has(f.id) || layerLocksFurniture(f, prev.layers)) return f;
          const bounded = clampPlacement(resolved, f.x + dx, f.z + dz);
          return { ...f, x: Math.round(bounded.x * 100) / 100, z: Math.round(bounded.z * 100) / 100 };
        }),
        freePanels: (prev.freePanels ?? []).map((f) => {
          if (!ids.has(f.id) || layerLocksPanel(f, prev.layers)) return f;
          const bounded = clampPlacement(resolved, f.x + dx, f.z + dz);
          return { ...f, x: Math.round(bounded.x * 100) / 100, z: Math.round(bounded.z * 100) / 100 };
        })
      }));
    },
    [selectedElements, venue, mutateProject]
  );

  // Raccourcis 3D : flèches pour déplacer, Suppr / Retour arrière pour retirer, F pour cadrer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tourState) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (selectedElements.length === 0 && !selectedPanelId) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedElements.length === 0) return;
        e.preventDefault();
        deleteSelectedElements();
        return;
      }
      if (e.key.toLowerCase() === 'f' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        canvasRef.current?.focusSelection(true);
        return;
      }
      if (selectedElements.length === 0) return;
      const step = e.shiftKey ? 0.5 : 0.1;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgeSelectedElements(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgeSelectedElements(step, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudgeSelectedElements(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudgeSelectedElements(0, step);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    selectedElements,
    selectedPanelId,
    tourState,
    deleteSelectedElements,
    nudgeSelectedElements
  ]);

  // ── Export vidéo (une suite de vues) ──────────────────────
  const videoPlans = useMemo<VideoPlan[]>(() => {
    const presets: Array<{ kind: ViewKind; label: string }> = [
      { kind: 'perspective', label: 'Perspective' },
      { kind: 'entrance', label: 'Entrée' },
      { kind: 'face', label: 'Façade' },
      { kind: 'back', label: 'Dos' },
      { kind: 'top', label: 'Vue de haut' }
    ];
    const droneSec = droneFlightSettings(project.droneSettings);
    const immersionSec = immersionFlightSettings(project.immersionSettings);
    const tourData =
      project.tour.waypoints.length > 0
        ? prepareTourPlayerData(
            project.tour.waypoints,
            resolveVenue(project.venue),
            project.runs,
            project.stands,
            project.tour.eyeHeight,
            project.tour.speed,
            project.tour.fov,
            project.tour.lookAhead
          )
        : null;
    const tourDuration = tourData ? Math.max(2, tourData.total) : 0;
    const out: VideoPlan[] = [
      {
        id: 'preset:drone',
        label: 'Vue drone',
        detail: `Vol cinématique : orbite 360°, travelling entrée et côté · ${Math.round(
          droneSec.duration
        )} s`,
        preset: 'drone',
        drone: true,
        durationSec: droneSec.duration
      },
      {
        id: 'preset:immersion',
        label: 'Vue immersion',
        detail: `Vol bas à ${immersionSec.height ?? 1.9} m entre les éléments de l’espace sélectionné · ${Math.round(
          immersionSec.duration
        )} s`,
        preset: 'immersion',
        immersion: true,
        durationSec: immersionSec.duration
      },
      ...(tourData
        ? [
            {
              id: 'tour:pov',
              label: 'Parcours POV',
              detail: `${tourData.waypointCount} point${
                tourData.waypointCount > 1 ? 's' : ''
              } de passage · caméra à ${tourData.eyeHeight.toFixed(2).replace('.', ',')} m · ${Math.round(
                tourDuration
              )} s`,
              tour: true,
              durationSec: tourDuration
            } satisfies VideoPlan
          ]
        : []),
      ...presets.map((p) => ({
        id: `preset:${p.kind}`,
        label: p.label,
        detail: 'Vue automatique',
        preset: p.kind
      }))
    ];
    for (const v of project.views) {
      out.push({
        id: `view:${v.id}`,
        label: v.name,
        detail: 'Vue enregistrée',
        viewId: v.id
      });
    }
    return out;
  }, [
    project.views,
    project.droneSettings,
    project.immersionSettings,
    project.tour,
    project.venue,
    project.runs,
    project.stands
  ]);

  const handleExportVideo = useCallback(
    async (
      selectedPlans: VideoPlan[],
      seconds: number,
      onProgress: (p: number) => void,
      options: VideoExportOptions
    ): Promise<Blob> => {
      const handle = canvasRef.current;
      if (!handle) throw new Error('Vue 3D indisponible.');
      const hideFigures =
        project.hideFiguresOnExport === true &&
        (project.furniture ?? []).some((f) => f.kind === 'figure');
      if (hideFigures) {
        setExportWithoutFigures(true);
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => window.setTimeout(resolve, 140)));
        });
      }
      const targetAspect = videoAspect(options);
      const poses: Array<{
        position: [number, number, number];
        target: [number, number, number];
        drone?: boolean;
        immersion?: boolean;
        tour?: boolean;
        /** Vue cadrée pour le format de sortie (paysage ou portrait). */
        fit?: boolean;
        duration?: number;
      }> = [];
      for (const plan of selectedPlans) {
        if (plan.drone) {
          poses.push({
            position: [0, 0, 0],
            target: [0, 0, 0],
            drone: true,
            duration: plan.durationSec ?? DRONE_TOTAL_SECONDS
          });
        } else if (plan.immersion) {
          poses.push({
            position: [0, 0, 0],
            target: [0, 0, 0],
            immersion: true,
            duration: plan.durationSec ?? IMMERSION_TOTAL_SECONDS
          });
        } else if (plan.tour) {
          poses.push({
            position: [0, 0, 0],
            target: [0, 0, 0],
            tour: true,
            duration: plan.durationSec
          });
        } else if (plan.preset) {
          const pose = handle.getViewPose(plan.preset, targetAspect);
          if (pose) {
            poses.push({ position: pose.position, target: pose.target, fit: true });
          }
        } else if (plan.viewId) {
          const v = project.views.find((x) => x.id === plan.viewId);
          if (v) poses.push({ position: v.position, target: v.target });
        }
      }
      if (poses.length === 0) {
        if (hideFigures) setExportWithoutFigures(false);
        throw new Error('Aucune vue sélectionnée.');
      }
      try {
        const blob = await handle.exportVideo({
          poses,
          secondsPerView: seconds,
          onProgress,
          ...options
        });
        showToast('Vidéo exportée');
        return blob;
      } finally {
        if (hideFigures) setExportWithoutFigures(false);
      }
    },
    [project.views, project.hideFiguresOnExport, project.furniture, showToast]
  );

  const handleDropFilesOnPanel = useCallback(
    async (panelId: string | null, files: File[], face: 'inner' | 'outer') => {
      const metas = await importFiles(files);
      if (metas.length === 0) {
        showToast('Aucun visuel importable dans ce fichier');
        return;
      }
      if (panelId) {
        const ids = metas.map((m) => m.id);
        mutateProject((prev) => ({
          ...prev,
          runs: assignAssetsFromPanel(prev.runs, panelId, ids, face)
        }));
        setSelectedPanelId(panelId);
        setStep('habiller');
        showToast(
          metas.length > 1
            ? `${metas.length} visuels déposés à partir de ce panneau`
            : face === 'outer'
              ? 'Visuel déposé sur la face extérieure'
              : 'Visuel déposé sur la face intérieure'
        );
      } else {
        setLibraryOpen(true);
        showToast(
          metas.length > 1
            ? `${metas.length} visuels importés dans la bibliothèque`
            : 'Visuel importé dans la bibliothèque'
        );
      }
    },
    [importFiles, mutateProject, showToast]
  );

  const dimsLabel =
    venue.shape === 'circle'
      ? `Ø ${fmt(rv.radius * 2, 2)} m`
      : `${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m`;

  return (
    <div className="space-shell flex h-full w-full flex-col overflow-hidden">
      {pendingPaste && (() => {
        const pv = previewScenePaste(pendingPaste, { x: 0, z: 0 });
        return (
          <div
            role="dialog"
            aria-label="Aperçu du collage"
            className="fixed left-1/2 top-20 z-50 w-[min(92vw,340px)] -translate-x-1/2 rounded-2xl border border-gold-400/40 bg-dark-900/95 px-4 py-3 text-dark-100 shadow-2xl shadow-black/50"
          >
            <p className="text-[11px] font-bold text-gold-400">
              Coller la scène « {pv.sourceName} »
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-dark-300">
              {pv.count} élément{pv.count > 1 ? 's' : ''} · {pv.width.toFixed(1).replace('.', ',')} ×{' '}
              {pv.depth.toFixed(1).replace('.', ',')} m · cliquez dans la scène pour choisir
              l’emplacement{pastePoint ? ` (${pastePoint.x.toFixed(1).replace('.', ',')} ; ${pastePoint.z.toFixed(1).replace('.', ',')} m)` : ''}
            </p>
            <div className="mt-2 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setPendingPaste(null)}
                className="h-8 rounded-lg border border-dark-700 px-2.5 text-[10px] font-semibold text-dark-300 hover:text-dark-100"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => confirmScenePaste()}
                className="h-8 rounded-lg bg-gold-400 px-2.5 text-[10px] font-bold text-dark-950"
              >
                Coller au centre
              </button>
            </div>
          </div>
        );
      })()}

      {compareCard && (
        <div
          role="dialog"
          aria-label="Comparaison avec la dernière version"
          className="fixed left-1/2 top-20 z-50 w-[min(92vw,380px)] -translate-x-1/2 rounded-2xl border border-gold-400/40 bg-dark-900/95 px-4 py-3 text-dark-100 shadow-2xl shadow-black/50"
        >
          <p className="text-[11px] font-bold text-gold-400">
            Comparaison avec « {compareCard.name} » (avant → maintenant)
          </p>
          <ul className="mt-1.5 space-y-1 text-[10px] text-dark-300">
            {(
              [
                ['Mobilier', compareCard.diff.furniture],
                ['Panneaux libres', compareCard.diff.freePanels],
                ['Zones', compareCard.diff.zones],
                ['Panneaux muraux', compareCard.diff.panels]
              ] as const
            ).map(([label, d]) => (
              <li key={label} className="flex items-center justify-between gap-2">
                <span>{label}</span>
                <span className="font-mono text-dark-200">
                  +{d.added} / −{d.removed} / ~{d.modified}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => setCompareCard(null)}
              className="h-8 rounded-lg border border-dark-700 px-2.5 text-[10px] font-semibold text-dark-300 hover:text-dark-100"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {toast && (
        <div role="status" aria-live="polite" className="mz-toast">
          <span className="mz-toast-dot" aria-hidden="true">
            <Check strokeWidth={3} />
          </span>
          {toast}
        </div>
      )}

      {/* Barre supérieure */}
      <header className="mz-topbar">
        <button
          type="button"
          onClick={() => {
            window.location.href = homeHref;
          }}
          className="mz-logo"
          title="Retour à l'accueil, changer de studio"
          aria-label="Retour à l'accueil Mockz"
        >
          <span aria-hidden="true">M</span>
        </button>
        <div className="mz-brand">
          <span className="mz-wordmark">Mockz</span>
          <span className="mz-product">Espace</span>
        </div>
        <div
          className="mz-proj"
          title={project.clientName ? `${project.name} · ${project.clientName}` : project.name}
        >
          <span className="mz-proj-name">{project.name}</span>
          <span className="mz-proj-meta">
            {project.clientName ? `${project.clientName} · ` : ''}
            {fmt(rv.area, 1)} m² · {dimsLabel}
            {panelCount > 0 ? ` · ${panelCount} panneaux` : ''}
          </span>
        </div>

        <div className="mz-top-actions">
          <a
            href={`${homeHref}?app=space`}
            className="mz-project-link"
            title="Mes projets, changer de client"
            aria-label="Mes projets"
          >
            <FolderOpen aria-hidden="true" />
            <span>Mes projets</span>
          </a>

          <div className="mz-hist">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="mz-icon-btn"
              title="Annuler (⌘Z)"
              aria-label="Annuler"
            >
              <Undo2 aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="mz-icon-btn"
              title="Rétablir (⇧⌘Z)"
              aria-label="Rétablir"
            >
              <Redo2 aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !magnet;
                setMagnet(next);
                try {
                  localStorage.setItem('mockz-space-magnet', next ? '1' : '0');
                } catch {
                  /* stockage indisponible */
                }
                showToast(next ? 'Aimant activé : grille 25 cm, murs, centre' : 'Aimant désactivé');
              }}
              className="mz-icon-btn"
              aria-pressed={magnet}
              title={`Aimant ${magnet ? 'activé' : 'désactivé'} : grille 25 cm, murs, centre de l’espace`}
              aria-label="Aimantation du placement"
            >
              <Magnet aria-hidden="true" />
            </button>
          </div>

          {cloudSync.profile ? (
            <button
              type="button"
              onClick={() => {
                void cloudSync.syncNow();
              }}
              title={
                cloudSync.error ||
                `Espace cloud « ${cloudSync.profile.name} », cliquer pour synchroniser`
              }
              className="mz-cloud"
            >
              {cloudSync.status === 'syncing' ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : cloudSync.status === 'error' ? (
                <Cloud aria-hidden="true" />
              ) : (
                <span className="mz-cloud-dot" aria-hidden="true" />
              )}
              {cloudSync.status === 'syncing'
                ? 'Synchro cloud…'
                : cloudSync.status === 'error'
                  ? 'Cloud en attente'
                  : 'Cloud à jour'}
            </button>
          ) : (
            <span
              className="mz-cloud"
              title="Le brouillon est enregistré automatiquement sur cet appareil"
            >
              <span className="mz-cloud-dot" aria-hidden="true" />
              Enregistré
            </span>
          )}

          <button
            type="button"
            onClick={toggleQuality}
            aria-pressed={quality === 'eco'}
            className="mz-icon-btn mz-hide-sm"
            title={quality === 'eco' ? 'Mode économie activé' : 'Mode économie (résolution réduite, ombres simplifiées)'}
            aria-label="Mode économie"
          >
            <Gauge aria-hidden="true" />
          </button>
          <ThemeToggle className="mz-icon-btn mz-hide-sm" />
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="mz-icon-btn mz-hide-sm"
            title="Raccourcis clavier"
            aria-label="Raccourcis clavier"
          >
            <Keyboard aria-hidden="true" />
          </button>
          {/* À l'étape Présenter, le hub porte déjà ces trois actions :
              la barre ne les répète pas. */}
          {step !== 'presenter' && (
            <>
              <button
                type="button"
                onClick={() => setLibraryOpen(true)}
                className="mz-icon-btn mz-hide-sm"
                title="Bibliothèque de visuels"
                aria-label="Bibliothèque de visuels"
              >
                <Images aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handlePreviewClient}
                title="Aperçu client du brouillon, sans publier"
                aria-label="Aperçu client du brouillon"
                className="mz-icon-btn mz-hide-sm"
              >
                <Eye aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title="Publier et partager le lien client"
                className="mz-primary"
              >
                <Share2 aria-hidden="true" />
                Partager
              </button>
            </>
          )}
        </div>
      </header>

      {/* Coque : rail des temps, scène, inspecteur */}
      <div className="mz-shell-body">
        <nav className="mz-rail" aria-label="Étapes du studio">
          {STUDIO_STEPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="mz-step"
              aria-current={step === item.id ? 'step' : undefined}
              aria-label={`Étape ${Number(item.num)} sur 4, ${item.label}`}
              onClick={() => setStep(item.id)}
            >
              <span className="mz-step-num" aria-hidden="true">
                {item.num}
              </span>
              <span className="mz-step-label">{item.label}</span>
            </button>
          ))}
        </nav>

        <main
        className="mz-stage"
        aria-label="Scène 3D"
        onPointerDownCapture={(e) => {
          if (!pendingPaste) return;
          const target = e.target as HTMLElement | null;
          if (target?.closest('button, select, input, textarea, [role="dialog"]')) return;
          const pt = canvasRef.current?.getFloorPoint(e.clientX, e.clientY);
          if (!pt) return;
          setPastePoint(pt);
          confirmScenePaste(pt);
        }}
      >
          <div className="sr-only" role="status" aria-live="polite">
            {selectedElements.length > 0
              ? `${selectedElements.length} élément${selectedElements.length > 1 ? 's' : ''} sélectionné${selectedElements.length > 1 ? 's' : ''}`
              : ''}
          </div>
          {multiView.enabled ? (
            <MultiViewStage
              ref={multiRef}
              state={multiView}
              activePaneId={activePaneId}
              onActivePane={setActivePaneId}
              onChange={setMultiView}
              savedViews={project.views}
              onActiveHandle={(handle) => {
                canvasRef.current = handle;
              }}
              canvasProps={{
                venue,
                runs: project.runs,
                stands: project.stands,
                furniture: exportWithoutFigures
                  ? layeredFurniture.filter((f) => f.kind !== 'figure')
                  : layeredFurniture,
                freePanels: layeredFreePanels,
                annexes: project.annexes,
                zones: project.zones ?? [],
                safety: project.safety ?? [],
                activeSpaceId,
                droneSettings: project.droneSettings,
                immersionSettings: project.immersionSettings,
                tour: project.tour,
                ambience: project.ambience,
                assetData,
                economy: quality === 'eco'
              }}
            />
          ) : (
          <SpaceCanvas
            ref={canvasRef}
            economy={quality === 'eco'}
            venue={venue}
            runs={project.runs}
            stands={project.stands}
            furniture={exportWithoutFigures ? layeredFurniture.filter((f) => f.kind !== 'figure') : layeredFurniture}
            freePanels={layeredFreePanels}
            annexes={project.annexes}
            zones={project.zones ?? []}
            safety={project.safety ?? []}
            activeSpaceId={activeSpaceId}
            droneSettings={project.droneSettings}
            immersionSettings={project.immersionSettings}
            tour={project.tour}
            ambience={project.ambience}
            assetData={assetData}
            commentsPins={feedbackPins}
            selectedPanelId={selectedPanelId}
            selectedEntityId={selectedElements.length === 1 ? selectedElements[0].id : null}
            selectedEntityIds={selectedElements.map((el) => el.id)}
            followSelection={followSelection}
            onSelectPanel={handleSelectPanel}
            onSelectEntity={handleSelectEntity}
            onMoveEntity={handleMoveEntity}
            onMoveEntities={handleMoveEntities}
            onEntityDragStart={handleEntityDragStart}
            snapEnabled={magnet}
            onSelectEntities={handleSelectEntities}
            onDropLibrary={handleDropLibrary}
            onDropFilesOnPanel={handleDropFilesOnPanel}
            onUserOrbit={() => {
              setViewKind('free');
              setActiveSavedId(null);
            }}
            onTourState={setTourState}
          />
          )}

          {flightPanelOpen && (viewKind === 'drone' || viewKind === 'immersion') && (
            <div className="mz-flight-float" role="dialog" aria-label="Réglages du vol">
              <div className="mz-flight-float-head">
                <span>
                  <b>{viewKind === 'drone' ? 'Réglages de la vue drone' : 'Réglages de la vue immersion'}</b>
                  <small>Appliqués en direct au vol en cours</small>
                </span>
                <button
                  type="button"
                  className="mz-flight-close"
                  aria-label="Fermer les réglages du vol"
                  onClick={() => setFlightPanelOpen(false)}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <FlightSettings
                project={project}
                mutateProject={mutateProject}
                compact
                focus={viewKind}
              />
            </div>
          )}

          {!tourState && !multiView.enabled && (
            <div className="mz-dims">
              <span className="mz-dims-area">{fmt(rv.area, 1)} m²</span>
              <span className="mz-dims-sep" aria-hidden="true" />
              <span>{dimsLabel}</span>
              <span className="mz-dims-sep" aria-hidden="true" />
              <span>H {fmt(rv.wallHeight, 2)} m</span>
            </div>
          )}

          {!tourState && (
            <div className="mz-viewswrap">
              {multiView.enabled ? (
                <div
                  className="pointer-events-auto flex max-w-[calc(100vw-16px)] items-center gap-1 overflow-x-auto rounded-2xl border border-dark-800/80 bg-dark-900/90 p-1 shadow-xl shadow-black/40 backdrop-blur-xl"
                  role="toolbar"
                  aria-label="Disposition multi-vues"
                >
                  {MULTI_LAYOUTS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      aria-pressed={multiView.layout === l.id}
                      onClick={() => setMultiView((prev) => ({ ...prev, layout: l.id }))}
                      className={`h-8 flex-shrink-0 rounded-xl px-2.5 text-[11px] font-semibold transition-colors ${
                        multiView.layout === l.id
                          ? 'bg-gold-400 text-dark-950'
                          : 'text-dark-300 hover:bg-dark-800'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                  <span className="mx-0.5 h-5 w-px flex-shrink-0 bg-dark-700" aria-hidden="true" />
                  <span className="hidden flex-shrink-0 px-1 text-[10px] text-dark-400 sm:inline">
                    Image : toutes les vues · Vidéo : vue active
                  </span>
                  <button
                    type="button"
                    onClick={() => setMultiView((prev) => ({ ...prev, enabled: false }))}
                    className="h-8 flex-shrink-0 rounded-xl border border-dark-700/70 px-2.5 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    Vue unique
                  </button>
                </div>
              ) : (
                <>
                  <ViewsBar
                    active={viewKind}
                    activeSavedId={activeSavedId}
                    onChange={handleSetView}
                    savedViews={project.views}
                    onApplySaved={handleApplySavedView}
                    onDeleteSaved={handleDeleteSavedView}
                    onSaveCurrent={handleSaveView}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...defaultMultiView(), ...multiView, enabled: true };
                      setMultiView(next);
                      setActivePaneId(panesForLayout(next)[0]?.id ?? 'pane-1');
                    }}
                    aria-label="Multi-vues"
                    title="Multi-vues : 2 à 6 fenêtres indépendantes pour zoomer chaque zone"
                    className="pointer-events-auto h-10 flex-shrink-0 rounded-2xl border border-dark-800/80 bg-dark-900/90 px-3 text-[11px] font-bold text-gold-400 shadow-xl shadow-black/40 backdrop-blur-xl transition-colors hover:border-gold-400/50 hover:bg-dark-800"
                  >
                    Multi-vues
                  </button>
                </>
              )}
            </div>
          )}

          {tourState && (
            <TourHud
              state={tourState}
              onToggle={() => {
                if (tourState.phase === 'done') canvasRef.current?.tourControl('replay');
                else canvasRef.current?.tourControl('toggle');
              }}
              onPrev={() => canvasRef.current?.tourControl('prev')}
              onNext={() => canvasRef.current?.tourControl('next')}
              onExit={handleStopTour}
              onReplay={() => canvasRef.current?.tourControl('replay')}
            />
          )}

          {!tourState && (
            <div className="mz-camtools">
              {(viewKind === 'drone' || viewKind === 'immersion') && (
                <button
                  type="button"
                  className={`mz-camtool${flightPanelOpen ? ' is-on' : ''}`}
                  aria-pressed={flightPanelOpen}
                  onClick={() => setFlightPanelOpen((v) => !v)}
                  title="Régler l’élévation, la distance, la hauteur, le parcours et la durée du vol"
                >
                  <SlidersHorizontal aria-hidden="true" />
                  <span>Réglages du vol</span>
                </button>
              )}
              {viewKind !== 'drone' && viewKind !== 'immersion' && (
                <>
                  <button
                    type="button"
                    className={`mz-camtool${followSelection ? ' is-on' : ''}`}
                    aria-pressed={followSelection}
                    onClick={() => setFollowSelection((v) => !v)}
                    title="Orbiter et zoomer autour du panneau ou de l’élément sélectionné. Touche F : cadrer la sélection."
                  >
                    <Crosshair aria-hidden="true" />
                    <span>Orbite sélection</span>
                  </button>
                  {(selectedElements.length > 0 || !!selectedPanelId) && (
                    <button
                      type="button"
                      className="mz-camtool"
                      onClick={() => canvasRef.current?.focusSelection(true)}
                      title="Cadrer la sélection (F)"
                    >
                      <span>Cadrer</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {!tourState && (
            <div className="mz-hint">
              {viewKind === 'drone' || viewKind === 'immersion' ? (
                <>
                  <b>{viewKind === 'drone' ? 'Vue drone' : 'Vue immersion'}</b>
                  <span className="mz-hint-sep">·</span>
                  <b>Glisser</b> sur la scène pour reprendre la main
                </>
              ) : selectedElements.length > 0 ? (
                <>
                  <b>
                    {selectedElements.length} élément{selectedElements.length > 1 ? 's' : ''}{' '}
                    sélectionné{selectedElements.length > 1 ? 's' : ''}
                  </b>
                  <span className="mz-hint-sep">·</span>
                  <b>Flèches</b> déplacer
                  <span className="mz-hint-sep">·</span>
                  <b>Suppr</b> retirer
                  <span className="mz-hint-sep">·</span>
                  <b>Maj/Ctrl + clic</b> ajouter
                  <span className="mz-hint-sep">·</span>
                  <b>F</b> cadrer
                </>
              ) : selectedPanelId ? (
                <>
                  <b>Panneau sélectionné</b>
                  <span className="mz-hint-sep">·</span>
                  <b>F</b> cadrer
                  <span className="mz-hint-sep">·</span>
                  <b>Glisser</b> orbiter autour du panneau
                  <span className="mz-hint-sep">·</span>
                  <b>Molette</b> zoomer
                  <span className="mz-hint-sep">·</span>
                  <b>Clic droit</b> déplacer la vue
                </>
              ) : (
                <>
                  <b>Clic</b> sélectionner
                  <span className="mz-hint-sep">·</span>
                  <b>Maj/Ctrl + clic</b> multiple
                  <span className="mz-hint-sep">·</span>
                  <b>Glisser</b> orbiter, clic molette aussi
                  <span className="mz-hint-sep">·</span>
                  <b>Clic droit</b> déplacer la vue
                  <span className="mz-hint-sep">·</span>
                  <b>Molette</b> zoomer
                </>
              )}
            </div>
          )}
        </main>

        <aside className="mz-inspector" aria-label="Inspecteur de l'étape en cours">
          <div className="mz-inspector-scroll custom-scrollbar">
            <div className="mz-inspector-inner" key={step}>
              {step === 'espace' && (
                <SetupWizard
                  venue={project.venue}
                  annexes={project.annexes ?? []}
                  ambience={project.ambience}
                  assets={project.assets}
                  assetData={assetData}
                  importFiles={importFiles}
                  activeSpaceId={activeSpaceId}
                  onActiveSpaceChange={handleActiveSpaceChange}
                  onVenue={updateVenue}
                  onAnnexes={(annexes) => updateProject({ annexes })}
                  onReplaceVenue={replaceVenue}
                  onAmbience={(ambience) => updateProject({ ambience })}
                />
              )}
              {step === 'habiller' && (
                <PanelsPanel
                  project={project}
                  mutateProject={mutateProject}
                  assetData={assetData}
                  importFiles={importFiles}
                  selectedPanelId={selectedPanelId}
                  onSelectPanel={handleSelectPanel}
                />
              )}
              {step === 'amenager' && (
                <ElementsPanel
                  project={project}
                  mutateProject={mutateProject}
                  assetData={assetData}
                  importFiles={importFiles}
                  selectedElement={selectedElement}
                  selectedElements={selectedElements}
                  activeSpaceId={activeSpaceId}
                  onActiveSpaceChange={handleActiveSpaceChange}
                  onSelectElement={handleSelectElement}
                />
              )}
              {step === 'presenter' && (
                <PresentPanel
                  project={project}
                  mutateProject={mutateProject}
                  onStartTour={handleStartTour}
                  onStopTour={handleStopTour}
                  tourActive={!!tourState}
                  onApplyView={handleApplySavedView}
                  onShare={() => setShareOpen(true)}
                  onPreview={handlePreviewClient}
                  onExportPng={() => setImageOpen(true)}
                  onExportVideo={() => setVideoOpen(true)}
                  onOpenLibrary={() => setLibraryOpen(true)}
                />
              )}
            </div>
          </div>
        </aside>
      </div>

      {libraryOpen && (
        <div
          className="mz-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setLibraryOpen(false);
          }}
        >
          <div
            className="mz-modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Bibliothèque de visuels"
          >
            <button
              type="button"
              className="mz-icon-btn mz-modal-close"
              aria-label="Fermer la bibliothèque"
              onClick={() => setLibraryOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
            <div className="mz-modal-body">
              <AssetsPanel
                project={project}
                mutateProject={mutateProject}
                assetData={assetData}
                importFiles={importFiles}
                removeAsset={removeAsset}
                selectedPanelId={selectedPanelId}
              />
            </div>
          </div>
        </div>
      )}

      {helpOpen && (
        <div
          className="mz-modal-backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setHelpOpen(false);
          }}
        >
          <div
            ref={helpRef}
            className="mz-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mz-help-title"
            style={{ maxWidth: 460 }}
          >
            <button
              type="button"
              className="mz-icon-btn mz-modal-close"
              aria-label="Fermer l’aide"
              onClick={() => setHelpOpen(false)}
            >
              <X aria-hidden="true" />
            </button>
            <div className="mz-modal-body mz-help-body">
              <span className="mz-eyebrow">Aide</span>
              <h2
                id="mz-help-title"
                style={{
                  margin: '6px 0 12px',
                  fontFamily: 'var(--mz-serif)',
                  fontWeight: 500,
                  fontSize: 24,
                  color: 'var(--mz-ink)'
                }}
              >
                Raccourcis clavier
              </h2>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
                {[
                  ['Flèches', 'déplacer l’élément sélectionné de 10 cm'],
                  ['Maj + flèches', 'déplacer de 50 cm'],
                  ['Maj + glisser', 'sélectionner par rectangle'],
                  ['R', 'pivoter la sélection d’un quart de tour'],
                  ['⌘D', 'dupliquer la sélection'],
                  ['⌘S', 'enregistrer une version'],
                  ['⌘⇧V', 'coller la sélection copiée'],
                  ['V', 'comparer à la dernière version'],
                  ['F', 'cadrer la sélection'],
                  ['Suppr', 'retirer la sélection'],
                  ['Maj + Entrée', 'palette : enchaîner sans fermer'],
                  ['⌘Z', 'annuler'],
                  ['1 à 4', 'changer d’étape'],
                  ['⌘K', 'palette de commandes'],
                  ['Échap', 'quitter la vue ou la sélection'],
                  ['?', 'afficher cette aide']
                ].map(([key, label]) => (
                  <li
                    key={key}
                    style={{
                      display: 'flex',
                      alignItems: 'baseline',
                      gap: 12,
                      fontSize: 11.5,
                      color: 'var(--mz-muted)'
                    }}
                  >
                    <kbd
                      style={{
                        flex: 'none',
                        minWidth: 88,
                        padding: '3px 8px',
                        borderRadius: 8,
                        border: '1px solid var(--mz-line-strong)',
                        background: 'var(--mz-well)',
                        fontFamily: 'var(--mz-mono)',
                        fontSize: 10.5,
                        color: 'var(--mz-ink)',
                        textAlign: 'center'
                      }}
                    >
                      {key}
                    </kbd>
                    <span>{label}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <CommandPalette
        open={paletteOpen}
        commands={paletteCommands}
        onClose={() => setPaletteOpen(false)}
      />

      <SpaceShareModal
        open={shareOpen}
        project={project}
        assetData={assetData}
        onClose={() => setShareOpen(false)}
        onPublished={handlePublished}
        onFeedback={setFeedbackComments}
        onPreview={handlePreviewClient}
        onRenameProject={setProjectName}
        onPatchProject={(patch) =>
          mutateProject((prev) => ({
            ...prev,
            ...patch,
            updatedAt: new Date().toISOString()
          }))
        }
      />

      <VideoExportModal
        open={videoOpen}
        plans={videoPlans}
        onClose={() => setVideoOpen(false)}
        onExport={handleExportVideo}
      />

      <ImageExportModal
        open={imageOpen}
        onClose={() => setImageOpen(false)}
        onExport={handleExportImage}
      />
    </div>
  );
};

export default SpaceStudio;
