import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Eye,
  FolderOpen,
  Images,
  Loader2,
  Redo2,
  Share2,
  Undo2,
  X
} from 'lucide-react';
import '../styles/space-shell.css';
import { useSpaceProject } from './state/projectStore';
import { useSpaceAssets } from './state/assetsStore';
import { useWorkspaceCloudSync } from './state/useWorkspaceSync';
import { SpaceCanvas, SpaceCanvasHandle } from './components/SpaceCanvas';
import { SetupWizard } from './components/SetupWizard';
import { PanelsPanel } from './components/PanelsPanel';
import { ElementsPanel, SelectedElement } from './components/ElementsPanel';
import { AssetsPanel } from './components/AssetsPanel';
import { PresentPanel } from './components/PresentPanel';
import { ViewsBar } from './components/ViewsBar';
import { TourHud } from './components/TourHud';
import { TourLiveState } from './scene/TourController';
import { StudioView, ViewKind } from './geometry/views';
import { resolveVenue } from './geometry/room';
import {
  SceneEntity,
  SpaceComment,
  SpaceCommentPin,
  SpaceShareRef,
  SavedView
} from './types';
import { SpaceShareModal } from './components/SpaceShareModal';
import { VideoExportModal, VideoPlan } from './components/VideoExportModal';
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

  const canvasRef = useRef<SpaceCanvasHandle>(null);
  const [viewKind, setViewKind] = useState<StudioView>('perspective');
  const [step, setStep] = useState<StudioStep>('espace');
  const [libraryOpen, setLibraryOpen] = useState(false);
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
      setStep('habiller');
    }
  }, []);

  const handleSelectElement = useCallback((el: SelectedElement | null) => {
    setSelectedElement(el);
    if (el) {
      setSelectedPanelId(null);
      setStep('amenager');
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
      setStep('habiller');
    } else {
      setSelectedElement({ type: ent.type, id: ent.id });
      setSelectedPanelId(null);
      setStep('amenager');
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

        <main className="mz-stage" aria-label="Scène 3D">
          <SpaceCanvas
            ref={canvasRef}
            venue={venue}
            runs={project.runs}
            stands={project.stands}
            furniture={project.furniture}
            freePanels={project.freePanels}
            annexes={project.annexes}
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

          {!tourState && (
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
            <div className="mz-hint">
              <b>Clic</b> sélectionner
              <span className="mz-hint-sep">·</span>
              <b>Glisser</b> orbiter
              <span className="mz-hint-sep">·</span>
              <b>Molette</b> zoomer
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
                  onExportPng={handleExport}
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
