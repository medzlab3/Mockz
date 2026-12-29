import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X
} from 'lucide-react';
import {
  AssetMeta,
  Panel,
  PanelRun,
  PanelShapeKind,
  PanelVisual,
  SpaceProject,
  WallId
} from '../types';
import {
  PANEL_SHAPE_COUNT_LABELS,
  PANEL_SHAPE_COUNT_MAX,
  PANEL_SHAPE_COUNT_MIN,
  PANEL_SHAPE_DEFAULT_COUNT,
  PANEL_SHAPE_LABELS,
  PANEL_SHAPE_ORDER,
  PANEL_SHAPE_STRENGTH_DEFAULT,
  PANEL_SHAPE_STRENGTH_MAX,
  PANEL_SHAPE_STRENGTH_MIN
} from '../geometry/panelShapes';
import {
  getVenueWallIds,
  LIMITS,
  resolveVenue,
  sanitizeVenue
} from '../geometry/room';
import {
  autoFillRun,
  findPanelInRuns,
  fitRunsToVenue,
  getPanelVisual,
  layoutRun,
  makePanelVisual,
  movePanelInRuns,
  redistributeRun,
  removePanelFromRuns,
  rescaleRunForSpans,
  resizePanelWidthWithPush,
  setAllPanelsHeight,
  setRunPanelCount,
  tileRunByWidth,
  updatePanelInRuns,
  type PanelFace
} from '../geometry/panels';
import {
  PANEL_MATERIALS,
  PANEL_MATERIAL_ORDER,
  PANEL_TRIMS,
  PANEL_TRIM_ORDER
} from '../panelMaterials';
import { DEMO_VENUE, buildDemoVisuals } from '../demo';
import { NumberField, fmtNumber } from './NumberField';
import { CHECKER_STYLE, getWallLabel, WALL_ORDER_RECT } from './uiStyles';
import { AssetPickerModal } from './AssetPickerModal';
import { ConfirmDialog } from './ConfirmDialog';
import { Collapsible } from './Collapsible';
import { SidebarHeader } from './SidebarHeader';

interface PanelsPanelProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  selectedPanelId: string | null;
  onSelectPanel: (id: string | null) => void;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

const chipClass = (active: boolean) =>
  `rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
    active
      ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
      : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
  }`;

export const PanelsPanel: React.FC<PanelsPanelProps> = ({
  project,
  mutateProject,
  assetData,
  importFiles,
  selectedPanelId,
  onSelectPanel
}) => {
  const [activeWall, setActiveWall] = useState<WallId>('n');
  const [activeFace, setActiveFace] = useState<PanelFace>('inner');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerFace, setPickerFace] = useState<PanelFace>('inner');
  const [importing, setImporting] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [demoConfirm, setDemoConfirm] = useState(false);
  const [sizeScope, setSizeScope] = useState<'wall' | 'all'>('wall');
  // Accordéon exclusif : une seule section ouverte sous la bande de panneaux
  const [openSection, setOpenSection] = useState<
    'size' | 'wall' | 'panel-size' | 'panel-material' | 'panel-visual' | null
  >(null);
  const toggleSection = (
    id: 'size' | 'wall' | 'panel-size' | 'panel-material' | 'panel-visual'
  ) => setOpenSection((prev) => (prev === id ? null : id));

  const rv = resolveVenue(project.venue);
  const isCircle = rv.shape === 'circle';
  const walls: WallId[] = isCircle
    ? ['circle']
    : rv.shape === 'polygon'
      ? getVenueWallIds(rv)
      : WALL_ORDER_RECT;
  const wall: WallId = walls.includes(activeWall) ? activeWall : walls[0] ?? 'n';

  useEffect(() => {
    if (!walls.includes(activeWall)) setActiveWall(walls[0] ?? 'n');
  }, [activeWall, isCircle, rv.shape, rv.polygonSides, rv.polygonPoints?.length]);

  // Si un panneau est sélectionné (3D ou liste), afficher son mur
  useEffect(() => {
    if (!selectedPanelId) return;
    const found = findPanelInRuns(project.runs, selectedPanelId);
    if (found && found.run.wall !== activeWall) setActiveWall(found.run.wall);
  }, [selectedPanelId, project.runs, activeWall]);

  // Revenir à la face intérieure quand on change de panneau
  useEffect(() => {
    setActiveFace('inner');
  }, [selectedPanelId]);

  // Sélectionner un panneau ouvre directement sa section Taille & forme
  useEffect(() => {
    if (selectedPanelId) setOpenSection('panel-size');
  }, [selectedPanelId]);

  // Garder la vignette du panneau sélectionné visible dans la bande horizontale
  useEffect(() => {
    if (!selectedPanelId) return;
    const el = document.querySelector(`[data-panel-card="${selectedPanelId}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    }
  }, [selectedPanelId, wall]);

  const run = project.runs.find((r) => r.wall === wall) ?? null;
  // Les piliers sont un réglage global : actifs par défaut, un seul interrupteur
  // pour tous les murs. allPillarsOn pilote l'état visuel du switch.
  const allPillarsOn = project.runs.length > 0 && project.runs.every((r) => r.pillar);
  const layout = run ? layoutRun(rv, run) : null;
  const allWallIds = getVenueWallIds(rv);
  const allWallsHidden =
    allWallIds.length > 0 && allWallIds.every((w) => project.venue.hiddenWalls.includes(w));
  const selectedInfo = selectedPanelId ? findPanelInRuns(project.runs, selectedPanelId) : null;
  const selectedPanel =
    selectedInfo && selectedInfo.run.wall === wall ? selectedInfo.panel : null;
  const selectedIndex =
    selectedInfo && selectedInfo.run.wall === wall ? selectedInfo.panelIndex : -1;
  const selectedPlaced = selectedPanel
    ? layout?.placed.find((p) => p.panel.id === selectedPanel.id)
    : undefined;

  const activeVisual = selectedPanel ? getPanelVisual(selectedPanel, activeFace) : null;
  const activeAsset = activeVisual
    ? project.assets.find((a) => a.id === activeVisual.assetId) ?? null
    : null;
  const activeAssetData = activeVisual ? assetData[activeVisual.assetId] : undefined;
  const innerHasVisual = !!selectedPanel?.visual?.assetId;
  const outerHasVisual = !!selectedPanel?.outerVisual?.assetId;

  // ── Actions ───────────────────────────────────────────────

  const dressAllWalls = () => {
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      const walls2: WallId[] =
        rv2.shape === 'circle'
          ? ['circle']
          : rv2.shape === 'polygon'
            ? getVenueWallIds(rv2)
            : [...WALL_ORDER_RECT];
      const existing = new Map(prev.runs.map((r) => [r.wall, r]));
      const runs = walls2.map(
        (w) =>
          existing.get(w) ??
          autoFillRun(rv2, w, {
            targetWidth: 1,
            height: 1,
            margin: 0.1,
            // Les piliers sont actifs par défaut entre les panneaux
            pillar: true,
            pillarWidth: 0.08,
            gap: 0.01
          })
      );
      return { ...prev, runs: fitRunsToVenue(runs, rv2) };
    });
  };

  const addRunForWall = (w: WallId) => {
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      if (prev.runs.some((r) => r.wall === w)) return prev;
      const fresh = fitRunsToVenue(
        [
          autoFillRun(rv2, w, {
            targetWidth: 1,
            height: 1,
            margin: 0.1,
            pillar: true,
            pillarWidth: 0.08,
            gap: 0.01
          })
        ],
        rv2
      )[0];
      return { ...prev, runs: [...prev.runs, fresh] };
    });
  };

  const removeRunForWall = (w: WallId) => {
    if (run && selectedPanelId && run.panels.some((p) => p.id === selectedPanelId)) {
      onSelectPanel(null);
    }
    mutateProject((prev) => ({ ...prev, runs: prev.runs.filter((r) => r.wall !== w) }));
  };

  /**
   * Piliers (activation + largeur) : réglage GLOBAL appliqué à tous les murs.
   * On re-scale les largeurs de chaque mur pour que les panneaux restent
   * jointifs (sans pilier) ou épousent exactement les piliers.
   */
  const patchRun = (patch: Partial<PanelRun>) => {
    if (patch.pillar === undefined && patch.pillarWidth === undefined) return;
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      return {
        ...prev,
        runs: prev.runs.map((r) => rescaleRunForSpans(rv2, { ...r, ...patch }))
      };
    });
  };

  /** Murs de la pièce masqués / affichés en un seul clic — quelle que soit la forme. */
  const toggleAllWalls = () => {
    mutateProject((prev) => {
      const ids = getVenueWallIds(prev.venue);
      const hiddenNow = ids.length > 0 && ids.every((w) => prev.venue.hiddenWalls.includes(w));
      return {
        ...prev,
        venue: sanitizeVenue({ ...prev.venue, hiddenWalls: hiddenNow ? [] : ids })
      };
    });
  };

  /**
   * Taille générale : largeur cible pour tous les panneaux. Le nombre s'adapte
   * pour couvrir le mur et le dernier panneau est ajusté (aucun débordement).
   */
  const applyAllWidths = (widthCm: number) => {
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      return {
        ...prev,
        runs: prev.runs.map((r) =>
          r.wall === wall || sizeScope === 'all'
            ? tileRunByWidth(rv2, r, widthCm / 100)
            : r
        )
      };
    });
  };

  /** Nombre de panneaux : ajoute ou retire, puis répartit les largeurs également. */
  const changeAllCounts = (delta: number) => {
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      return {
        ...prev,
        runs: prev.runs.map((r) =>
          r.wall === wall || sizeScope === 'all'
            ? setRunPanelCount(rv2, r, r.panels.length + delta)
            : r
        )
      };
    });
  };

  /** Taille générale : même hauteur pour tous les panneaux (mur courant ou tous les murs). */
  const applyAllHeights = (heightCm: number) => {
    mutateProject((prev) => ({
      ...prev,
      runs: prev.runs.map((r) =>
        r.wall === wall || sizeScope === 'all' ? setAllPanelsHeight(r, heightCm / 100) : r
      )
    }));
  };

  const redistribute = () => {
    mutateProject((prev) => ({
      ...prev,
      runs: prev.runs.map((r) => (r.wall === wall ? redistributeRun(rv, r) : r))
    }));
  };

  const addPanel = () => {
    if (!run) return;
    const next = setRunPanelCount(rv, run, run.panels.length + 1);
    if (next.panels.length <= run.panels.length) return;
    const added = next.panels[next.panels.length - 1];
    mutateProject((prev) => ({
      ...prev,
      runs: prev.runs.map((r) => (r.wall === wall ? next : r))
    }));
    onSelectPanel(added.id);
  };

  /** Retire un panneau précis (croix sur la vignette). */
  const removePanelById = (panelId: string) => {
    mutateProject((prev) => ({
      ...prev,
      runs: removePanelFromRuns(prev.runs, panelId)
    }));
    if (selectedPanelId === panelId) onSelectPanel(null);
  };

  const updateSelected = (patch: Partial<Panel>) => {
    if (!selectedPanelId) return;
    mutateProject((prev) => ({
      ...prev,
      runs: updatePanelInRuns(prev.runs, selectedPanelId, patch)
    }));
  };

  const resizeSelectedWidth = (widthCm: number) => {
    if (!selectedPanelId) return;
    mutateProject((prev) => {
      const rv2 = resolveVenue(prev.venue);
      return {
        ...prev,
        runs: prev.runs.map((r) =>
          r.wall === wall
            ? resizePanelWidthWithPush(rv2, r, selectedPanelId, widthCm / 100)
            : r
        )
      };
    });
  };

  const patchFaceVisual = (updater: (current: PanelVisual | null) => PanelVisual | null) => {
    if (!selectedPanel) return;
    const next = updater(getPanelVisual(selectedPanel, activeFace));
    updateSelected(activeFace === 'inner' ? { visual: next } : { outerVisual: next });
  };

  const deleteSelected = () => {
    if (!selectedPanelId) return;
    mutateProject((prev) => ({
      ...prev,
      runs: removePanelFromRuns(prev.runs, selectedPanelId)
    }));
    onSelectPanel(null);
  };

  const moveSelected = (dir: -1 | 1) => {
    if (!selectedPanelId) return;
    mutateProject((prev) => ({
      ...prev,
      runs: movePanelInRuns(prev.runs, selectedPanelId, dir)
    }));
  };

  const openPicker = () => {
    setPickerFace(activeFace);
    setPickerOpen(true);
  };

  const assignAssetToPickerFace = (assetId: string) => {
    if (!selectedPanel) return;
    const visual = makePanelVisual(assetId);
    updateSelected(pickerFace === 'inner' ? { visual } : { outerVisual: visual });
    setPickerOpen(false);
  };

  const handlePickerImport = async (files: File[]) => {
    setImporting(true);
    try {
      const metas = await importFiles(files);
      if (metas.length > 0) {
        assignAssetToPickerFace(metas[0].id);
      }
    } finally {
      setImporting(false);
    }
  };

  // ── Démo visuelle intégrée ────────────────────────────────

  const loadDemo = async () => {
    setDemoBusy(true);
    try {
      const files = buildDemoVisuals().map(
        (v) => new File([v.svg], v.name, { type: 'image/svg+xml' })
      );
      const metas = await importFiles(files);
      const ids = metas.map((m) => m.id);
      if (ids.length === 0) return;

      const venue2 = sanitizeVenue({
        ...DEMO_VENUE,
        doors: DEMO_VENUE.doors.map((d) => ({ ...d }))
      });
      const rv2 = resolveVenue(venue2);
      const demoWalls: WallId[] = ['n', 's', 'w', 'e'];
      let k = 0;
      const rawRuns = demoWalls.map((w) => {
        const auto = autoFillRun(rv2, w, {
          targetWidth: 1.2,
          height: 1,
          margin: 0.1,
          pillar: true,
          pillarWidth: 0.08,
          gap: 0.015
        });
        return {
          ...auto,
          panels: auto.panels.map((p, idx) => {
            const innerId = ids[k % ids.length];
            k++;
            const withInner: Panel = { ...p, visual: makePanelVisual(innerId) };
            // Démo double-face : des visuels côté extérieur (visibles en vues Face / Dos)
            if ((w === 'w' || w === 'e' || w === 'n') && idx % 2 === 0) {
              const outerId = ids[(k + 1) % ids.length];
              return { ...withInner, outerVisual: makePanelVisual(outerId) };
            }
            return withInner;
          })
        };
      });

      const runs = fitRunsToVenue(rawRuns, rv2);
      mutateProject((prev) => ({
        ...prev,
        venue: venue2,
        ambience: 'studio',
        runs
      }));
      setActiveWall('n');
      setActiveFace('inner');
      // Démo chargée : aucun panneau sélectionné, la caméra reste sur la vue
      // d'ensemble au lieu de suivre le panneau 1.
      onSelectPanel(null);
    } finally {
      setDemoBusy(false);
    }
  };

  const totalOnWall = run?.panels.length ?? 0;
  const totalPanels = project.runs.reduce((acc, r) => acc + r.panels.length, 0);

  return (
    <div className="flex flex-col">
      <SidebarHeader
        eyebrow="Habillage"
        title="Panneaux"
        meta={totalPanels > 0 ? `${totalPanels}` : undefined}
        description="Visuels double-face, tailles et matériaux · cliquez un panneau en 3D ou ci-dessous."
        action={
          totalPanels > 0 ? (
            <button
              type="button"
              onClick={() => setDemoConfirm(true)}
              disabled={demoBusy}
              title="Charger un exemple visuel complet"
              className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              {demoBusy ? '…' : 'Démo'}
            </button>
          ) : undefined
        }
      />

      <div className="pb-4">
        {project.runs.length === 0 ? (
          <div className="p-4">
          <div className="rounded-2xl border border-dashed border-dark-700/70 bg-dark-950/40 p-5 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-gold-400/20 bg-gold-400/10 text-gold-400">
              <Layers className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-dark-100">
              Aucun panneau pour l'instant
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-dark-400">
              Créez des panneaux de 1 m sur tous les murs (entrées respectées), puis ajustez
              chaque panneau.
            </p>
            <button
              type="button"
              onClick={dressAllWalls}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95"
            >
              <Layers className="h-3.5 w-3.5" />
              Habiller les murs
            </button>
            <button
              type="button"
              disabled={demoBusy}
              onClick={() => setDemoConfirm(true)}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-[11px] font-semibold text-dark-300 transition-colors hover:text-gold-400 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {demoBusy ? 'Chargement de la démo…' : 'Charger une démo visuelle'}
            </button>
          </div>
          </div>
        ) : (
          <>
            {/* Mur actif + état global des murs */}
            <div className="space-y-2 px-4 pt-4">
              {!isCircle && (
                <div className="grid grid-cols-4 gap-1 rounded-xl border border-dark-800/80 bg-dark-950/50 p-1">
                  {walls.map((w) => {
                    const wallRun = project.runs.find((r) => r.wall === w);
                    const active = wall === w;
                    return (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setActiveWall(w)}
                        aria-pressed={active}
                        className={`flex min-w-0 items-center justify-center gap-1 rounded-lg px-1 py-1.5 text-[10px] font-semibold transition-colors ${
                          active
                            ? 'bg-gold-400/15 text-gold-400 shadow-sm'
                            : 'text-dark-300 hover:bg-dark-800/70 hover:text-dark-100'
                        }`}
                      >
                        <span className="truncate">{getWallLabel(w)}</span>
                        {wallRun && (
                          <span className="font-mono text-[10px] opacity-70">
                            {wallRun.panels.length}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {run && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-[10px] text-dark-400">
                    <span className="truncate font-semibold text-dark-300">
                      {totalOnWall} panneau{totalOnWall > 1 ? 'x' : ''}
                    </span>
                    <span className="flex-shrink-0 font-mono">
                      {fmtNumber(layout?.used ?? 0, 2)} / {fmtNumber(layout?.usable ?? 0, 2)} m
                    </span>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={addPanel}
                      title="Ajouter un panneau"
                      aria-label="Ajouter un panneau"
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 bg-dark-900 text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={toggleAllWalls}
                      aria-pressed={allWallsHidden}
                      title={allWallsHidden ? 'Afficher tous les murs' : 'Masquer tous les murs'}
                      className={`flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[10px] font-bold transition-colors ${
                        allWallsHidden
                          ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                          : 'border-dark-700/70 bg-dark-900 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      {allWallsHidden ? (
                        <EyeOff className="h-3 w-3" />
                      ) : (
                        <Eye className="h-3 w-3" />
                      )}
                      {allWallsHidden ? 'Murs masqués' : 'Murs visibles'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!run ? (
              <div className="mx-4 mt-4 rounded-2xl border border-dashed border-dark-700/70 bg-dark-950/40 p-4 text-center">
                <p className="text-[11px] font-semibold text-dark-200">
                  Pas de panneaux sur ce mur
                </p>
                <button
                  type="button"
                  onClick={() => addRunForWall(wall)}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl border border-gold-400/40 bg-gold-400/10 px-3 py-2 text-[11px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter des panneaux sur ce mur
                </button>
              </div>
            ) : (
              <>
                {/* Débordement & bande de panneaux */}
                <div className="space-y-2 px-4 pt-3">
                  {layout && layout.overflow > 0.02 && (
                    <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-[10px] text-red-300">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                      <div className="flex-1">
                        <p className="font-semibold">
                          Débordement de {fmtNumber(layout.overflow, 2)} m sur ce mur.
                        </p>
                        <button
                          type="button"
                          onClick={redistribute}
                          className="mt-1 underline transition-colors hover:text-red-200"
                        >
                          Ajuster les largeurs automatiquement
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="relative">
                    <div className="custom-scrollbar flex gap-2 overflow-x-auto pb-1.5 pr-4">
                      {(layout?.placed ?? []).map((placed) => {
                        const p = placed.panel;
                        const active = p.id === selectedPanelId;
                        const thumbVisual = p.visual ?? p.outerVisual ?? null;
                        const dataUrl = thumbVisual ? assetData[thumbVisual.assetId] : undefined;
                        return (
                          <div
                            key={p.id}
                            data-panel-card={p.id}
                            className="group relative h-[104px] w-[76px] flex-shrink-0"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectPanel(p.id)}
                              title={`Panneau ${placed.index + 1} · ${fmtNumber(p.width * 100, 0)} × ${fmtNumber(p.height * 100, 0)} cm`}
                              className={`flex h-full w-full flex-col rounded-xl border p-1 text-left transition-colors ${
                                active
                                  ? 'border-gold-400/80 bg-gold-400/[0.08]'
                                  : placed.overflow
                                    ? 'border-red-500/50 bg-dark-950/50'
                                    : 'border-dark-800/80 bg-dark-950/50 hover:border-dark-600'
                              }`}
                            >
                              <div
                                className="relative h-[70px] w-full overflow-hidden rounded-lg"
                                style={CHECKER_STYLE}
                              >
                                {dataUrl ? (
                                  <img
                                    src={dataUrl}
                                    alt=""
                                    className="h-full w-full object-contain"
                                    draggable={false}
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-dark-600">
                                    <ImageIcon className="h-4 w-4" />
                                  </div>
                                )}
                                {p.outerVisual?.assetId && (
                                  <span
                                    className="absolute bottom-1 right-1 h-2 w-2 rounded-full border border-dark-950 bg-gold-400"
                                    title="Visuel face extérieure"
                                  />
                                )}
                              </div>
                              <div className="mt-1 flex items-center justify-between px-0.5 font-mono text-[10px]">
                                <span className={active ? 'text-gold-400' : 'text-dark-400'}>
                                  #{placed.index + 1}
                                </span>
                                <span className="text-dark-400">
                                  {fmtNumber(p.width * 100, 0)}×{fmtNumber(p.height * 100, 0)}
                                </span>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removePanelById(p.id);
                              }}
                              title={`Retirer le panneau ${placed.index + 1}`}
                              aria-label={`Retirer le panneau ${placed.index + 1}`}
                              className={`absolute right-0.5 top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-dark-700 bg-dark-950/90 text-dark-300 shadow transition-opacity hover:border-red-500/50 hover:text-red-400 focus-visible:opacity-100 ${
                                active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    {(layout?.placed.length ?? 0) > 4 && (
                      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-dark-900 to-transparent" />
                    )}
                  </div>
                </div>

                <div className="space-y-2 px-4 pt-3">
                {/* Taille des panneaux */}
                <Collapsible
                  title="Taille des panneaux"
                  open={openSection === 'size'}
                  onToggle={() => toggleSection('size')}
                  summary={`${fmtNumber((layout?.placed[0]?.panel.width ?? 1) * 100, 0)} × ${fmtNumber((layout?.placed[0]?.panel.height ?? 1) * 100, 0)} cm · ${
                    isCircle ? 'mur circulaire' : sizeScope === 'all' ? 'tous les murs' : getWallLabel(wall)
                  }`}
                >
                  {!isCircle && (
                    <div className="grid grid-cols-2 gap-0.5 rounded-lg border border-dark-800 bg-dark-950/50 p-0.5">
                      {(
                        [
                          ['wall', getWallLabel(wall)],
                          ['all', 'Tous les murs']
                        ] as const
                      ).map(([scope, label]) => (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => setSizeScope(scope)}
                          aria-pressed={sizeScope === scope}
                          className={`rounded-md px-2 py-1.5 text-[10px] font-bold transition-colors ${
                            sizeScope === scope
                              ? 'bg-gold-400/15 text-gold-400'
                              : 'text-dark-400 hover:bg-dark-800 hover:text-dark-100'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className={`grid grid-cols-2 gap-2.5 ${isCircle ? '' : 'mt-2.5'}`}>
                    <NumberField
                      label="Largeur"
                      value={(layout?.placed[0]?.panel.width ?? 1) * 100}
                      onChange={applyAllWidths}
                      min={LIMITS.panelSizeMin * 100}
                      max={LIMITS.panelWidthMax * 100}
                      unit="cm"
                      decimals={0}
                    />
                    <NumberField
                      label="Hauteur"
                      value={(layout?.placed[0]?.panel.height ?? 1) * 100}
                      onChange={applyAllHeights}
                      min={LIMITS.panelSizeMin * 100}
                      max={LIMITS.panelHeightMax * 100}
                      unit="cm"
                      decimals={0}
                    />
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-dark-400">
                      Nombre{sizeScope === 'all' && !isCircle ? ' par mur' : ''}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => changeAllCounts(-1)}
                        disabled={totalOnWall <= 1}
                        title="Retirer un panneau"
                        aria-label="Retirer un panneau"
                        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-800 bg-dark-900 text-dark-200 transition-colors hover:border-red-500/40 hover:text-red-400 disabled:cursor-default disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center font-mono text-[13px] font-bold text-dark-50">
                        {totalOnWall}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeAllCounts(1)}
                        title="Ajouter un panneau"
                        aria-label="Ajouter un panneau"
                        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-800 bg-dark-900 text-dark-200 transition-colors hover:border-gold-400/50 hover:text-gold-400"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={redistribute}
                        title="Répartir également sur le mur"
                        aria-label="Répartir également sur le mur"
                        className="ml-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-800 bg-dark-900 text-dark-400 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                    <span className="font-semibold text-dark-300">Largeur</span> : le dernier panneau
                    complète le mur.{' '}
                    <span className="font-semibold text-dark-300">Nombre</span> : largeurs égales.
                    Hauteur libre (5 cm – 15 m).
                  </p>
                </Collapsible>

                {/* Options du mur — piliers globaux (tous les murs) */}
                <Collapsible
                  title="Options du mur"
                  open={openSection === 'wall'}
                  onToggle={() => toggleSection('wall')}
                  summary={`Piliers ${
                    allPillarsOn
                      ? `${fmtNumber(run.pillarWidth * 100, 0)} cm · tous les murs`
                      : 'non'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <span className="block text-[11px] font-semibold text-dark-300">
                        Piliers sur tous les murs
                      </span>
                      <span className="mt-0.5 block text-[10px] leading-relaxed text-dark-400">
                        Centrés sur chaque jointure, dans la hauteur des deux panneaux.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={allPillarsOn}
                      aria-label="Piliers sur tous les murs"
                      onClick={() => patchRun({ pillar: !allPillarsOn })}
                      className={`relative mt-0.5 h-5 w-9 flex-shrink-0 rounded-full border transition-colors ${
                        allPillarsOn
                          ? 'border-gold-400/60 bg-gold-400/25'
                          : 'border-dark-700 bg-dark-900'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] h-3.5 w-3.5 rounded-full transition-all ${
                          allPillarsOn ? 'left-[18px] bg-gold-400' : 'left-[2px] bg-dark-400'
                        }`}
                      />
                    </button>
                  </div>

                  {allPillarsOn && (
                    <div className="mt-2.5">
                      <NumberField
                        label="Largeur des piliers"
                        value={run.pillarWidth * 100}
                        onChange={(v) => patchRun({ pillarWidth: Math.max(0.02, v / 100) })}
                        min={2}
                        max={30}
                        unit="cm"
                        decimals={0}
                      />
                    </div>
                  )}

                  <div className="mt-3 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeRunForWall(wall)}
                      title="Retirer tous les panneaux de ce mur"
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-semibold text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Vider ce mur
                    </button>
                  </div>
                </Collapsible>

                {/* Barre du panneau sélectionné */}
                {selectedPanel && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-gold-400/30 bg-gold-400/[0.05] px-3 py-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-xs font-bold text-dark-50">
                        Panneau {selectedIndex + 1}
                      </span>
                      <span className="truncate text-[10px] text-dark-400">
                        {getWallLabel(wall)} · {fmtNumber(selectedPanel.width * 100, 0)} ×{' '}
                        {fmtNumber(selectedPanel.height * 100, 0)} cm
                      </span>
                      {selectedPlaced?.overflow && (
                        <span className="rounded-full border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 text-[10px] font-bold text-red-300">
                          déborde
                        </span>
                      )}
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => moveSelected(-1)}
                        disabled={selectedIndex <= 0}
                        title="Déplacer avant"
                        aria-label="Déplacer le panneau avant"
                        className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveSelected(1)}
                        disabled={!run || selectedIndex >= run.panels.length - 1}
                        title="Déplacer après"
                        aria-label="Déplacer le panneau après"
                        className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={deleteSelected}
                        title="Supprimer le panneau"
                        aria-label="Supprimer le panneau"
                        className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Panneau : taille & forme */}
                {selectedPanel && (
                  <Collapsible
                    title={`Panneau ${selectedIndex + 1} · Taille & forme`}
                    summary={`${getWallLabel(wall)} · ${fmtNumber(selectedPanel.width * 100, 0)} × ${fmtNumber(selectedPanel.height * 100, 0)} cm`}
                    open={openSection === 'panel-size'}
                    onToggle={() => toggleSection('panel-size')}
                  >
                    <div className="grid grid-cols-2 gap-2.5">
                      <NumberField
                        label="Largeur"
                        value={selectedPanel.width * 100}
                        onChange={resizeSelectedWidth}
                        min={LIMITS.panelSizeMin * 100}
                        max={LIMITS.panelWidthMax * 100}
                        unit="cm"
                        decimals={0}
                      />
                      <NumberField
                        label="Hauteur"
                        value={selectedPanel.height * 100}
                        onChange={(v) => updateSelected({ height: round2(v / 100) })}
                        min={LIMITS.panelSizeMin * 100}
                        max={LIMITS.panelHeightMax * 100}
                        unit="cm"
                        decimals={0}
                      />
                    </div>
                    <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                      Élargir pousse les panneaux suivants du même mur ; la hauteur reste libre
                      (5 cm – 15 m), même au-delà du mur.
                    </p>

                    {/* Forme du panneau : droit, zigzag, courbe, vague, plié */}
                    <div className="mt-3">
                      <span className="text-[10px] font-semibold text-dark-400">
                        Forme du panneau</span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {PANEL_SHAPE_ORDER.map((s) => {
                          const current = selectedPanel.shape ?? 'flat';
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() =>
                                updateSelected({ shape: s as PanelShapeKind, shapeCount: undefined })
                              }
                              aria-pressed={current === s}
                              className={chipClass(current === s)}
                            >
                              {PANEL_SHAPE_LABELS[s]}
                            </button>
                          );
                        })}
                      </div>
                      {(selectedPanel.shape ?? 'flat') !== 'flat' && (
                        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                          <NumberField
                            label={PANEL_SHAPE_COUNT_LABELS[selectedPanel.shape ?? 'flat']}
                            value={
                              selectedPanel.shapeCount ??
                              PANEL_SHAPE_DEFAULT_COUNT[selectedPanel.shape ?? 'flat']
                            }
                            onChange={(v) =>
                              updateSelected({
                                shapeCount: Math.max(
                                  PANEL_SHAPE_COUNT_MIN,
                                  Math.min(PANEL_SHAPE_COUNT_MAX, Math.round(v))
                                )
                              })
                            }
                            min={PANEL_SHAPE_COUNT_MIN}
                            max={PANEL_SHAPE_COUNT_MAX}
                            unit=""
                            decimals={0}
                          />
                          <NumberField
                            label="Force"
                            value={
                              selectedPanel.shapeStrength ?? PANEL_SHAPE_STRENGTH_DEFAULT
                            }
                            onChange={(v) =>
                              updateSelected({
                                shapeStrength: Math.max(
                                  PANEL_SHAPE_STRENGTH_MIN,
                                  Math.min(PANEL_SHAPE_STRENGTH_MAX, v)
                                )
                              })
                            }
                            min={PANEL_SHAPE_STRENGTH_MIN}
                            max={PANEL_SHAPE_STRENGTH_MAX}
                            unit="×"
                            decimals={2}
                          />
                        </div>
                      )}
                      <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                        Droit, zigzag accordéon, courbe, vague ou plié : règle le nombre
                        d’ondulations et la force du relief. La largeur et les jointures avec les
                        panneaux voisins restent identiques.
                      </p>
                    </div>
                  </Collapsible>
                )}

                {selectedPanel && (
                  <Collapsible
                    title={`Panneau ${selectedIndex + 1} · Matériau & bords`}
                    summary={`${PANEL_MATERIALS[selectedPanel.material].label} · ${
                      selectedPanel.trim === 'none'
                        ? 'sans bord'
                        : `bords ${PANEL_TRIMS[selectedPanel.trim].label.toLowerCase()}`
                    }`}
                    open={openSection === 'panel-material'}
                    onToggle={() => toggleSection('panel-material')}
                  >
                        <span className="text-[10px] font-semibold text-dark-400">Matériau</span>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {PANEL_MATERIAL_ORDER.map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => updateSelected({ material: m })}
                              aria-pressed={selectedPanel.material === m}
                              className={chipClass(selectedPanel.material === m)}
                            >
                              {PANEL_MATERIALS[m].label}
                            </button>
                          ))}
                        </div>
                        <div className="mt-3">
                          <span className="text-[10px] font-semibold text-dark-400">
                            Bords du panneau
                          </span>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {PANEL_TRIM_ORDER.map((t) => (
                              <button
                                key={t}
                                type="button"
                                onClick={() => updateSelected({ trim: t })}
                                aria-pressed={selectedPanel.trim === t}
                                className={chipClass(selectedPanel.trim === t)}
                              >
                                {PANEL_TRIMS[t].label}
                              </button>
                            ))}
                          </div>
                        </div>
                  </Collapsible>
                )}

                {selectedPanel && (
                  <Collapsible
                    title={`Panneau ${selectedIndex + 1} · Visuel`}
                    summary={`${activeFace === 'inner' ? 'Face intérieure' : 'Face extérieure'} · ${
                      (activeFace === 'inner' ? innerHasVisual : outerHasVisual)
                        ? 'visuel appliqué'
                        : 'aucun visuel'
                    }`}
                    open={openSection === 'panel-visual'}
                    onToggle={() => toggleSection('panel-visual')}
                  >
                    {/* Face du panneau : intérieure / extérieure */}
                    <div>
                      <span className="text-[10px] font-semibold text-dark-400">
                        Face à habiller
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5 rounded-xl border border-dark-700/60 bg-dark-950/50 p-1">
                        {(
                          [
                            ['inner', 'Face intérieure', innerHasVisual],
                            ['outer', 'Face extérieure', outerHasVisual]
                          ] as const
                        ).map(([face, label, has]) => (
                          <button
                            key={face}
                            type="button"
                            onClick={() => setActiveFace(face)}
                            aria-pressed={activeFace === face}
                            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold transition-colors ${
                              activeFace === face
                                ? 'bg-gold-400 text-dark-950'
                                : 'text-dark-300 hover:bg-dark-800 hover:text-dark-100'
                            }`}
                          >
                            {label}
                            {has && (
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  activeFace === face ? 'bg-dark-950' : 'bg-gold-400'
                                }`}
                              />
                            )}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3">
                      <span className="text-[10px] font-semibold text-dark-400">
                        Visuel · {activeFace === 'inner' ? 'intérieur' : 'extérieur'}
                      </span>
                      {activeVisual && activeAsset ? (
                        <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-dark-700/70 bg-dark-950/60 p-2">
                          <div
                            className="h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg"
                            style={CHECKER_STYLE}
                          >
                            {activeAssetData && (
                              <img
                                src={activeAssetData}
                                alt=""
                                className="h-full w-full object-contain"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11px] font-semibold text-dark-200">
                              {activeAsset.name}
                            </p>
                            <p className="text-[10px] text-dark-400">
                              {activeAsset.width}×{activeAsset.height}
                              {activeAsset.hasAlpha ? ' · transparence' : ''}
                            </p>
                            <div className="mt-1.5 flex items-center gap-3">
                              <button
                                type="button"
                                onClick={openPicker}
                                className="text-[10px] font-semibold text-gold-400 transition-colors hover:text-gold-300"
                              >
                                Remplacer
                              </button>
                              <button
                                type="button"
                                onClick={() => patchFaceVisual(() => null)}
                                className="text-[10px] font-semibold text-dark-400 transition-colors hover:text-red-400"
                              >
                                Retirer
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={openPicker}
                          className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-dark-600 bg-dark-950/40 px-3 py-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
                        >
                          <ImageIcon className="h-4 w-4" />
                          Choisir un visuel
                        </button>
                      )}
                    </div>

                    {activeVisual && (
                      <>
                        <div className="mt-3">
                          <span className="text-[10px] font-semibold text-dark-400">
                            Ajustement
                          </span>
                          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                            {(
                              [
                                ['contain', 'Contenir'],
                                ['cover', 'Couvrir'],
                                ['fill', 'Remplir']
                              ] as const
                            ).map(([fit, label]) => (
                              <button
                                key={fit}
                                type="button"
                                onClick={() =>
                                  patchFaceVisual((v) => (v ? { ...v, fit } : v))
                                }
                                aria-pressed={activeVisual.fit === fit}
                                className={chipClass(activeVisual.fit === fit)}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="mt-3">
                          <span className="text-[10px] font-semibold text-dark-400">
                            Transparence
                          </span>
                          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                            {(
                              [
                                [
                                  'substrate',
                                  'Impression',
                                  'Le transparent laisse voir le support.'
                                ],
                                [
                                  'cutout',
                                  'Découpe',
                                  'Silhouette découpée : on voit à travers.'
                                ]
                              ] as const
                            ).map(([mode, label, hint]) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() =>
                                  patchFaceVisual((v) =>
                                    v ? { ...v, alphaMode: mode } : v
                                  )
                                }
                                aria-pressed={activeVisual.alphaMode === mode}
                                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                                  activeVisual.alphaMode === mode
                                    ? 'border-gold-400/60 bg-gold-400/10'
                                    : 'border-dark-700/70 bg-dark-950/50 hover:border-dark-500'
                                }`}
                              >
                                <span
                                  className={`block text-[10px] font-bold ${
                                    activeVisual.alphaMode === mode
                                      ? 'text-gold-400'
                                      : 'text-dark-200'
                                  }`}
                                >
                                  {label}
                                </span>
                                <span className="mt-0.5 block text-[10px] leading-snug text-dark-400">
                                  {hint}
                                </span>
                              </button>
                            ))}
                          </div>
                          {activeAsset?.hasAlpha && (
                            <p className="mt-1.5 text-[10px] text-gold-400/80">
                              Ce visuel contient de la transparence (PNG/SVG alpha).
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </Collapsible>
                )}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <AssetPickerModal
        open={pickerOpen && !!selectedPanel}
        assets={project.assets}
        assetData={assetData}
        onPick={assignAssetToPickerFace}
        onClose={() => setPickerOpen(false)}
        onImport={handlePickerImport}
      />
      <ConfirmDialog
        open={demoConfirm}
        title="Remplacer l’espace par la démo ?"
        description="La forme, les entrées, les panneaux et l’ambiance actuels seront remplacés par la démo visuelle. Vous pourrez annuler avec ⌘Z si besoin."
        cancelLabel="Garder mon espace"
        confirmLabel="Charger la démo"
        onConfirm={() => {
          void loadDemo();
        }}
        onClose={() => setDemoConfirm(false)}
      />
      {importing && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-dark-700 bg-dark-900/95 px-4 py-2 text-xs font-semibold text-gold-400 shadow-2xl">
          Import du visuel…
        </div>
      )}
    </div>
  );
};

export default PanelsPanel;
