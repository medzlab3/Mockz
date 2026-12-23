import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  Cloud,
  Download,
  Eye,
  Film,
  FolderOpen,
  Loader2,
  Redo2,
  Share2,
  Undo2
} from 'lucide-react';
import { useSpaceProject } from './state/projectStore';
import { useSpaceAssets } from './state/assetsStore';
import { useWorkspaceCloudSync } from './state/useWorkspaceSync';
import { SpaceCanvas, SpaceCanvasHandle } from './components/SpaceCanvas';
import { SpaceSidebar, SidebarTab } from './components/SpaceSidebar';
import { ViewsBar } from './components/ViewsBar';
import { TourHud } from './components/TourHud';
import { TourLiveState } from './scene/TourController';
import { getViewLabel, StudioView, ViewKind } from './geometry/views';
import { resolveVenue } from './geometry/room';
import {
  SceneEntity,
  SpaceComment,
  SpaceCommentPin,
  SpaceShareRef,
  SavedView
} from './types';
import { SpaceShareModal } from './components/SpaceShareModal';
import { SelectedElement } from './components/ElementsPanel';
import { VideoExportModal, VideoPlan } from './components/VideoExportModal';
import { buildLocalPreviewUrl } from './cloud/snapshot';
import {
  assignAssetsFromPanel,
  findPanelInRuns,
  totalPanelCount
} from './geometry/panels';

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

  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('space');
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [tourState, setTourState] = useState<TourLiveState | null>(null);
  const [activeSavedId, setActiveSavedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [feedbackComments, setFeedbackComments] = useState<SpaceComment[]>([]);
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);

  const venue = project.venue;
  const rv = resolveVenue(venue);
  const panelCount = totalPanelCount(project.runs);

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

  // Si le panneau sélectionné disparaît (suppression, undo, changement de forme)
  useEffect(() => {
    if (selectedPanelId && !findPanelInRuns(project.runs, selectedPanelId)) {
      setSelectedPanelId(null);
    }
  }, [project.runs, selectedPanelId]);

  // Si l'élément sélectionné est supprimé ou annulé
  useEffect(() => {
    if (!selectedElement) return;
    const list =
      selectedElement.type === 'furniture' ? project.furniture : project.freePanels;
    if (!list?.some((x) => x.id === selectedElement.id)) setSelectedElement(null);
  }, [project.furniture, project.freePanels, selectedElement]);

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
      setSidebarTab('tour');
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

  const handleExport = useCallback(() => {
    const dataUrl = canvasRef.current?.exportImage('png');
    if (!dataUrl) return;
    const slug = (project.name || 'vue')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase()
      .slice(0, 40);
    const link = document.createElement('a');
    link.download = `mockz-espace-${slug || 'vue'}.png`;
    link.href = dataUrl;
    link.click();
    showToast('Rendu PNG exporté');
  }, [project.name, showToast]);

  const handleSelectPanel = useCallback((id: string | null) => {
    setSelectedPanelId(id);
    if (id) {
      setSelectedElement(null);
      setSidebarTab('panels');
    }
  }, []);

  const handleSelectElement = useCallback((el: SelectedElement | null) => {
    setSelectedElement(el);
    if (el) {
      setSelectedPanelId(null);
      setSidebarTab('elements');
    }
  }, []);

  const handleSelectEntity = useCallback((ent: SceneEntity | null) => {
    if (!ent) {
      setSelectedPanelId(null);
      setSelectedElement(null);
      return;
    }
    if (ent.type === 'panel') {
      setSelectedPanelId(ent.id);
      setSelectedElement(null);
      setSidebarTab('panels');
    } else {
      setSelectedElement({ type: ent.type, id: ent.id });
      setSelectedPanelId(null);
      setSidebarTab('elements');
    }
  }, []);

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

  // ── Export vidéo (une suite de vues) ──────────────────────
  const videoPlans = useMemo<VideoPlan[]>(() => {
    const presets: Array<{ kind: ViewKind; label: string }> = [
      { kind: 'perspective', label: 'Perspective' },
      { kind: 'entrance', label: 'Entrée' },
      { kind: 'face', label: 'Façade' },
      { kind: 'back', label: 'Dos' },
      { kind: 'top', label: 'Vue de haut' }
    ];
    const out: VideoPlan[] = presets.map((p) => ({
      id: `preset:${p.kind}`,
      label: p.label,
      detail: 'Vue automatique',
      preset: p.kind
    }));
    for (const v of project.views) {
      out.push({
        id: `view:${v.id}`,
        label: v.name,
        detail: 'Vue enregistrée',
        viewId: v.id
      });
    }
    return out;
  }, [project.views]);

  const handleExportVideo = useCallback(
    async (
      selectedPlans: VideoPlan[],
      seconds: number,
      onProgress: (p: number) => void
    ): Promise<Blob> => {
      const handle = canvasRef.current;
      if (!handle) throw new Error('Vue 3D indisponible.');
      const poses: Array<{
        position: [number, number, number];
        target: [number, number, number];
      }> = [];
      for (const plan of selectedPlans) {
        if (plan.preset) {
          const pose = handle.getViewPose(plan.preset);
          if (pose) poses.push({ position: pose.position, target: pose.target });
        } else if (plan.viewId) {
          const v = project.views.find((x) => x.id === plan.viewId);
          if (v) poses.push({ position: v.position, target: v.target });
        }
      }
      if (poses.length === 0) throw new Error('Aucune vue sélectionnée.');
      const blob = await handle.exportVideo({
        poses,
        secondsPerView: seconds,
        onProgress
      });
      showToast('Vidéo exportée');
      return blob;
    },
    [project.views, showToast]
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
        setSidebarTab('panels');
        showToast(
          metas.length > 1
            ? `${metas.length} visuels déposés à partir de ce panneau`
            : face === 'outer'
              ? 'Visuel déposé sur la face extérieure'
              : 'Visuel déposé sur la face intérieure'
        );
      } else {
        setSidebarTab('assets');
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
    <div className="flex h-full w-full flex-col overflow-hidden bg-dark-950 font-sans text-dark-50">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed left-1/2 top-[68px] z-50 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-gold-400/25 bg-dark-850/95 px-3.5 py-2 text-[11px] font-semibold text-dark-100 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-gold-400 text-dark-950">
            <Check className="h-2.5 w-2.5" strokeWidth={3} />
          </span>
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="z-20 flex h-14 flex-shrink-0 select-none items-center justify-between gap-3 border-b border-dark-800/80 bg-dark-900/90 px-3 backdrop-blur-xl sm:h-16 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              window.location.href = homeHref;
            }}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-lg shadow-gold-500/20 transition-transform hover:scale-105 active:scale-95"
            title="Retour à l'accueil — changer de studio"
            aria-label="Retour à l'accueil Mockz"
          >
            <Box className="h-4 w-4 text-dark-950" />
          </button>
          <a
            href={`${homeHref}?app=space`}
            className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-dark-800 bg-dark-900/60 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 sm:hidden"
            title="Mes projets — changer de client"
            aria-label="Mes projets"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </a>
          <div className="min-w-0" title={project.clientName ? `${project.name} · ${project.clientName}` : project.name}>
            <div className="flex items-baseline gap-2">
              <span className="truncate text-[17px] font-black leading-tight tracking-tight text-dark-50">
                Mockz Espace
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-[0.16em] text-dark-400 sm:inline">
                Studio 3D
              </span>
            </div>
            <p className="mt-0.5 hidden truncate text-[11px] leading-tight text-dark-400 sm:block">
              <span className="font-semibold text-dark-200">{project.name}</span>
              {project.clientName ? ` · ${project.clientName}` : ''} ·{' '}
              {tourState ? 'Parcours POV' : getViewLabel(viewKind)} · {fmt(rv.area, 1)} m² ·{' '}
              {dimsLabel}
              {panelCount > 0 ? ` · ${panelCount} panneaux` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1 sm:gap-1.5">
          <a
            href={`${homeHref}?app=space`}
            title="Mes projets — changer de client"
            aria-label="Mes projets"
            className="hidden h-9 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-2.5 text-xs font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 sm:flex"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Mes projets</span>
          </a>
          <div className="hidden items-center gap-0.5 rounded-xl border border-dark-800 bg-dark-900/60 p-0.5 sm:flex">
            <button
              type="button"
              onClick={undo}
              disabled={!canUndo}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-dark-300 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-dark-300"
              title="Annuler (⌘Z)"
              aria-label="Annuler"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={redo}
              disabled={!canRedo}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-dark-300 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:cursor-default disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-dark-300"
              title="Rétablir (⇧⌘Z)"
              aria-label="Rétablir"
            >
              <Redo2 className="h-3.5 w-3.5" />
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
                `Espace cloud « ${cloudSync.profile.name} » — cliquer pour synchroniser`
              }
              className={`hidden items-center gap-1.5 px-1 text-[10px] font-medium transition-colors xl:flex ${
                cloudSync.status === 'error'
                  ? 'text-amber-300 hover:text-amber-200'
                  : 'text-dark-400 hover:text-gold-400'
              }`}
            >
              {cloudSync.status === 'syncing' ? (
                <Loader2 className="h-3 w-3 animate-spin text-gold-400" />
              ) : cloudSync.status === 'error' ? (
                <Cloud className="h-3 w-3" />
              ) : (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
              )}
              {cloudSync.status === 'syncing'
                ? 'Synchro cloud…'
                : cloudSync.status === 'error'
                  ? 'Cloud en attente'
                  : 'Cloud à jour'}
            </button>
          ) : (
            <span
              className="hidden items-center gap-1.5 px-1 text-[10px] font-medium text-dark-400 xl:flex"
              title="Le brouillon est enregistré automatiquement sur cet appareil"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400/80" />
              Enregistré
            </span>
          )}
          <button
            type="button"
            onClick={handlePreviewClient}
            title="Aperçu client (brouillon local, sans publier)"
            aria-label="Aperçu client du brouillon"
            className="hidden h-9 w-9 items-center justify-center rounded-xl border border-dark-800 bg-dark-900/60 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 sm:flex"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setVideoOpen(true)}
            title="Exporter une vidéo (plusieurs vues)"
            aria-label="Exporter une vidéo"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-dark-800 bg-dark-900/60 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
          >
            <Film className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExport}
            title="Exporter la vue en PNG"
            aria-label="Exporter PNG"
            className="flex h-9 items-center gap-1.5 rounded-xl border border-dark-800 bg-dark-900/60 px-2.5 text-xs font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 md:px-3"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Exporter PNG</span>
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            title="Publier & partager le lien client"
            className="flex h-9 items-center gap-1.5 rounded-xl bg-gold-400 px-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 sm:px-4"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Partager</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-hidden lg:flex-row">
        {/* Sidebar */}
        <aside className="custom-scrollbar max-h-[46vh] w-full flex-shrink-0 overflow-y-auto border-t border-dark-800/80 bg-dark-900/70 lg:h-full lg:max-h-none lg:w-[372px] lg:border-r lg:border-t-0">
          <SpaceSidebar
            tab={sidebarTab}
            onTabChange={setSidebarTab}
            project={project}
            updateVenue={updateVenue}
            replaceVenue={replaceVenue}
            updateProject={updateProject}
            mutateProject={mutateProject}
            assetData={assetData}
            importFiles={importFiles}
            removeAsset={removeAsset}
            selectedPanelId={selectedPanelId}
            onSelectPanel={handleSelectPanel}
            selectedElement={selectedElement}
            onSelectElement={handleSelectElement}
            onStartTour={handleStartTour}
            onStopTour={handleStopTour}
            tourActive={!!tourState}
            onApplyView={handleApplySavedView}
          />
        </aside>

        {/* Canvas 3D */}
        <main className="relative min-h-0 flex-1">
          <SpaceCanvas
            ref={canvasRef}
            venue={venue}
            runs={project.runs}
            stands={project.stands}
            furniture={project.furniture}
            freePanels={project.freePanels}
            tour={project.tour}
            ambience={project.ambience}
            assetData={assetData}
            commentsPins={feedbackPins}
            selectedPanelId={selectedPanelId}
            selectedEntityId={selectedElement?.id ?? selectedPanelId}
            onSelectPanel={handleSelectPanel}
            onSelectEntity={handleSelectEntity}
            onMoveEntity={handleMoveEntity}
            onEntityDragStart={handleEntityDragStart}
            onDropFilesOnPanel={handleDropFilesOnPanel}
            onUserOrbit={() => {
              setViewKind('free');
              setActiveSavedId(null);
            }}
            onTourState={setTourState}
          />

          {/* Dimensions badge */}
          {!tourState && (
            <div className="pointer-events-none absolute left-3 top-3 z-10 hidden items-center gap-2 rounded-xl border border-dark-800/80 bg-dark-900/80 px-2.5 py-1.5 text-[10px] font-medium text-dark-300 shadow-lg backdrop-blur-xl sm:left-4 sm:top-4 sm:flex">
              <span className="font-mono font-bold text-gold-400">{fmt(rv.area, 1)} m²</span>
              <span className="h-3 w-px bg-dark-700" />
              <span className="font-mono text-dark-200">{dimsLabel}</span>
              <span className="h-3 w-px bg-dark-700" />
              <span className="font-mono text-dark-400">H {fmt(rv.wallHeight, 2)} m</span>
            </div>
          )}

          {/* Vues */}
          {!tourState && (
            <div className="absolute right-3 top-3 z-10 sm:right-4 sm:top-4">
              <ViewsBar
                active={viewKind}
                activeSavedId={activeSavedId}
                onChange={handleSetView}
                savedViews={project.views}
                onApplySaved={handleApplySavedView}
                onDeleteSaved={handleDeleteSavedView}
                onSaveCurrent={handleSaveView}
              />
            </div>
          )}

          {/* HUD Parcours POV */}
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

          {/* Hint */}
          {!tourState && (
            <>
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-1.5 rounded-full border border-dark-800/70 bg-dark-900/75 px-3 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:flex">
                <span className="font-semibold text-dark-300">Clic</span> sélectionner
                <span className="text-dark-600">·</span>
                <span className="font-semibold text-dark-300">Glisser</span> orbiter
                <span className="text-dark-600">·</span>
                <span className="font-semibold text-dark-300">Molette</span> zoomer
              </div>
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-full border border-dark-800/70 bg-dark-900/75 px-3 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:hidden">
                Glissez pour explorer
              </div>
            </>
          )}
        </main>
      </div>

      <SpaceShareModal
        open={shareOpen}
        project={project}
        assetData={assetData}
        onClose={() => setShareOpen(false)}
        onPublished={handlePublished}
        onFeedback={setFeedbackComments}
        onPreview={handlePreviewClient}
        onRenameProject={setProjectName}
      />

      <VideoExportModal
        open={videoOpen}
        plans={videoPlans}
        onClose={() => setVideoOpen(false)}
        onExport={handleExportVideo}
      />
    </div>
  );
};

export default SpaceStudio;
