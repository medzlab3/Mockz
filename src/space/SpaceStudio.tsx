import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Cloud, Download, Redo2, Undo2 } from 'lucide-react';
import { useSpaceProject } from './state/projectStore';
import { useSpaceAssets } from './state/assetsStore';
import { SpaceCanvas, SpaceCanvasHandle } from './components/SpaceCanvas';
import { SpaceSidebar, SidebarTab } from './components/SpaceSidebar';
import { ViewsBar } from './components/ViewsBar';
import { TourHud } from './components/TourHud';
import { TourLiveState } from './scene/TourController';
import { SavedView } from './types';
import { getViewLabel, StudioView, ViewKind } from './geometry/views';
import { resolveVenue } from './geometry/room';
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
    undo,
    redo,
    canUndo,
    canRedo
  } = useSpaceProject();
  const { assetData, importFiles, removeAsset } = useSpaceAssets(
    project.assets,
    mutateProject
  );

  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('space');
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [tourState, setTourState] = useState<TourLiveState | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const venue = project.venue;
  const rv = resolveVenue(venue);
  const panelCount = totalPanelCount(project.runs);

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
    showToast(`Vue « ${view.name} » enregistrée`);
  }, [project.views, updateProject, showToast]);

  const handleApplySavedView = useCallback(
    (view: SavedView) => {
      canvasRef.current?.applyCameraPose(view.position, view.target, true);
      setViewKind('free');
      showToast(`Vue « ${view.name} »`);
    },
    [showToast]
  );

  const handleDeleteSavedView = useCallback(
    (id: string) => {
      updateProject({ views: project.views.filter((v) => v.id !== id) });
    },
    [project.views, updateProject]
  );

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
    const link = document.createElement('a');
    link.download = `mockz-espace-${Date.now()}.png`;
    link.href = dataUrl;
    link.click();
    showToast('Rendu PNG exporté');
  }, [showToast]);

  const handleSelectPanel = useCallback((id: string | null) => {
    setSelectedPanelId(id);
    if (id) setSidebarTab('panels');
  }, []);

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

  const iconBtn =
    'flex h-8 w-8 items-center justify-center rounded-xl border border-dark-700/60 bg-dark-800/70 text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:cursor-default disabled:opacity-30 disabled:hover:border-dark-700/60 disabled:hover:text-dark-300';

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-dark-950 font-sans text-dark-50">
      {toast && (
        <div className="fixed right-4 top-20 z-50 flex items-center gap-2 rounded-xl border border-emerald-400 bg-emerald-500/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl lg:right-6">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="z-20 flex h-14 flex-shrink-0 select-none items-center justify-between border-b border-dark-700/60 bg-dark-900/90 px-3 backdrop-blur-xl sm:h-16 sm:px-5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => {
              window.location.href = homeHref;
            }}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-gold-500 to-gold-400 text-dark-950 shadow-lg shadow-gold-500/20 transition-transform hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900 sm:h-10 sm:w-10"
            title="Retour à l'accueil — changer de studio"
            aria-label="Retour à l'accueil Mockz"
          >
            <Box className="h-4 w-4 text-dark-950 sm:h-5 sm:w-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-black tracking-tight text-dark-50 sm:text-lg">
                Mockz Espace
              </span>
              <span className="hidden rounded-full border border-gold-400/25 bg-gold-400/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-gold-400 sm:inline sm:text-[10px]">
                Vues &amp; parcours POV
              </span>
            </div>
            <p className="hidden text-[11px] text-dark-400 md:block">
              {tourState ? 'Parcours POV' : getViewLabel(viewKind)} · {fmt(rv.area, 1)} m² ·{' '}
              {dimsLabel}
              {panelCount > 0 ? ` · ${panelCount} panneaux` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            className={`${iconBtn} hidden sm:flex`}
            title="Annuler (⌘Z)"
            aria-label="Annuler"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            className={`${iconBtn} hidden sm:flex`}
            title="Rétablir (⇧⌘Z)"
            aria-label="Rétablir"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <span
            className="hidden items-center gap-1 rounded-full border border-dark-700/60 bg-dark-800 px-2.5 py-1 text-[10px] text-dark-400 lg:flex"
            title="Le brouillon est enregistré automatiquement sur cet appareil"
          >
            <Cloud className="h-3 w-3" />
            Brouillon enregistré
          </span>
          <button
            type="button"
            onClick={handleExport}
            className="flex items-center gap-1.5 rounded-xl bg-gold-400 px-3 py-2 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 sm:px-4"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exporter PNG</span>
            <span className="sm:hidden">PNG</span>
          </button>
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-hidden lg:flex-row">
        {/* Sidebar */}
        <aside className="custom-scrollbar max-h-[46vh] w-full flex-shrink-0 overflow-y-auto border-t border-dark-700/60 bg-dark-900/70 lg:h-full lg:max-h-none lg:w-[370px] lg:border-r lg:border-t-0">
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
            onSelectPanel={setSelectedPanelId}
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
            tour={project.tour}
            ambience={project.ambience}
            assetData={assetData}
            selectedPanelId={selectedPanelId}
            onSelectPanel={handleSelectPanel}
            onDropFilesOnPanel={handleDropFilesOnPanel}
            onUserOrbit={() => setViewKind('free')}
            onTourState={setTourState}
          />

          {/* Dimensions badge */}
          <div className="pointer-events-none absolute left-3 top-3 z-10 hidden items-center gap-2 rounded-xl border border-dark-700/60 bg-dark-900/80 px-3 py-1.5 text-[10px] font-semibold text-dark-200 shadow-xl backdrop-blur-xl sm:left-4 sm:top-4 sm:flex sm:text-[11px]">
            <span className="text-gold-400">{fmt(rv.area, 1)} m²</span>
            <span className="h-3 w-px bg-dark-700" />
            <span>{dimsLabel}</span>
            <span className="hidden h-3 w-px bg-dark-700 sm:block" />
            <span className="hidden text-dark-400 sm:block">H {fmt(rv.wallHeight, 2)} m</span>
          </div>

          {/* Vues */}
          {!tourState && (
            <div className="absolute right-3 top-3 z-10 sm:right-4 sm:top-4">
              <ViewsBar
                active={viewKind}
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
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden items-center gap-2 rounded-xl border border-dark-700/50 bg-dark-900/70 px-3 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:flex">
                Cliquez un panneau pour l'éditer · Glissez pour orbiter · Déposez une image sur
                un panneau
              </div>
              <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-xl border border-dark-700/50 bg-dark-900/70 px-2.5 py-1.5 text-[10px] text-dark-400 backdrop-blur-md sm:hidden">
                Glissez pour explorer
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
};

export default SpaceStudio;
