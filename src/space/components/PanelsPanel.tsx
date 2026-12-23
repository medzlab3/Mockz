import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Layers,
  Minus,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X
} from 'lucide-react';
import { AssetMeta, Panel, PanelRun, PanelVisual, SpaceProject, WallId } from '../types';
import { getWallIdsForShape, LIMITS, resolveVenue, sanitizeVenue } from '../geometry/room';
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
import { CHECKER_STYLE, WALL_LABELS, WALL_ORDER_RECT } from './uiStyles';
import { AssetPickerModal } from './AssetPickerModal';
import { Collapsible } from './Collapsible';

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
  const [sizeScope, setSizeScope] = useState<'wall' | 'all'>('wall');

  const rv = resolveVenue(project.venue);
  const isCircle = rv.shape === 'circle';
  const wall: WallId = isCircle ? 'circle' : activeWall === 'circle' ? 's' : activeWall;
  const walls: WallId[] = isCircle ? ['circle'] : WALL_ORDER_RECT;

  useEffect(() => {
    if (isCircle && activeWall !== 'circle') setActiveWall('circle');
    else if (!isCircle && activeWall === 'circle') setActiveWall('s');
  }, [isCircle, activeWall]);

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

  const run = project.runs.find((r) => r.wall === wall) ?? null;
  const layout = run ? layoutRun(rv, run) : null;
  const allWallIds = getWallIdsForShape(rv.shape);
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
      const walls2: WallId[] = rv2.shape === 'circle' ? ['circle'] : [...WALL_ORDER_RECT];
      const existing = new Map(prev.runs.map((r) => [r.wall, r]));
      const runs = walls2.map(
        (w) =>
          existing.get(w) ??
          autoFillRun(rv2, w, {
            targetWidth: 1,
            height: 1,
            margin: 0.1,
            pillar: false,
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
            pillar: false,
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

  const patchRun = (patch: Partial<PanelRun>) => {
    mutateProject((prev) => ({
      ...prev,
      runs: prev.runs.map((r) => (r.wall === wall ? { ...r, ...patch } : r))
    }));
  };

  /** Murs de la pièce masqués / affichés en un seul clic — quelle que soit la forme. */
  const toggleAllWalls = () => {
    mutateProject((prev) => {
      const ids = getWallIdsForShape(prev.venue.shape);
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
          pillar: false,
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
      const firstId = runs[0]?.panels[0]?.id ?? null;
      if (firstId) onSelectPanel(firstId);
    } finally {
      setDemoBusy(false);
    }
  };

  const totalOnWall = run?.panels.length ?? 0;

  return (
    <div className="flex flex-col">
      {/* En-tête */}
      <div className="border-b border-dark-700/60 p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
              Habillage
            </span>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight text-dark-50">Panneaux</h2>
          </div>
          <button
            type="button"
            onClick={loadDemo}
            disabled={demoBusy}
            title="Charger un exemple visuel complet"
            className="mt-1 inline-flex flex-shrink-0 items-center gap-1 rounded-lg border border-gold-400/30 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3" />
            {demoBusy ? '…' : 'Démo'}
          </button>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-dark-400">
          Panneaux éditables double-face (intérieur / extérieur), visuels et transparence.
          Cliquez un panneau en 3D ou ci-dessous.
        </p>
      </div>

      <div className="space-y-4 p-5">
        {project.runs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-dark-600 bg-dark-950/40 p-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-gold-400/20 bg-gold-400/10 text-gold-400">
              <Layers className="h-5 w-5" />
            </div>
            <p className="mt-3 text-sm font-bold text-dark-100">
              Aucun panneau pour l'instant
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-dark-400">
              Créez automatiquement des panneaux de 1 m × 1 m sur tous les murs (la porte et son
              entrée sont respectées), puis ajustez chaque panneau.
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
              onClick={loadDemo}
              className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-dark-700/70 bg-dark-900 px-4 py-2 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {demoBusy ? 'Chargement de la démo…' : 'Charger une démo visuelle'}
            </button>
          </div>
        ) : (
          <>
            {/* Murs */}
            <div>
              <span className="text-[10px] font-semibold text-dark-500">
                {isCircle ? 'Mur de la pièce' : 'Mur'}
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {walls.map((w) => {
                  const wallRun = project.runs.find((r) => r.wall === w);
                  const active = wall === w;
                  const hidden = project.venue.hiddenWalls.includes(w);
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setActiveWall(w)}
                      aria-pressed={active}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                          : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      {WALL_LABELS[w]}
                      {wallRun && (
                        <span className="rounded bg-dark-950/60 px-1 font-mono text-[9px] opacity-80">
                          {wallRun.panels.length}
                        </span>
                      )}
                      {hidden && <span className="h-1.5 w-1.5 rounded-full bg-dark-500" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Murs de la pièce : un seul clic masque / affiche tous les murs (toutes formes) */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-dark-700/60 bg-dark-950/40 px-3 py-2">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-dark-300">
                  Murs de la pièce
                </span>
                <p className="text-[9px] leading-snug text-dark-500">
                  {allWallsHidden
                    ? 'Masqués : les panneaux font le mur (tailles conservées).'
                    : 'Un clic masque tous les murs, quelle que soit la forme.'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleAllWalls}
                aria-pressed={allWallsHidden}
                className={`flex-shrink-0 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                  allWallsHidden
                    ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                    : 'border-dark-600 bg-dark-900 text-dark-300 hover:text-dark-100'
                }`}
              >
                {allWallsHidden ? 'Masqués' : 'Visibles'}
              </button>
            </div>

            {!run ? (
              <div className="rounded-2xl border border-dashed border-dark-600 bg-dark-950/40 p-4 text-center">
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
                {/* Stats */}
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-semibold text-dark-300">
                    {totalOnWall} panneau{totalOnWall > 1 ? 'x' : ''}
                  </span>
                  <span className="font-mono text-dark-500">
                    {fmtNumber(layout?.used ?? 0, 2)} / {fmtNumber(layout?.usable ?? 0, 2)} m
                  </span>
                </div>

                {/* Débordement (sécurité — ne devrait plus arriver) */}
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

                {/* Bande de panneaux */}
                <div className="custom-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                  {(layout?.placed ?? []).map((placed) => {
                    const p = placed.panel;
                    const active = p.id === selectedPanelId;
                    const thumbVisual = p.visual ?? p.outerVisual ?? null;
                    const dataUrl = thumbVisual ? assetData[thumbVisual.assetId] : undefined;
                    return (
                      <div key={p.id} className="relative h-[108px] w-[80px] flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => onSelectPanel(p.id)}
                          title={`Panneau ${placed.index + 1} · ${fmtNumber(p.width * 100, 0)} × ${fmtNumber(p.height * 100, 0)} cm`}
                          className={`flex h-full w-full flex-col rounded-xl border p-1.5 text-left transition-all ${
                            active
                              ? 'border-gold-400 bg-gold-400/10 shadow-lg shadow-gold-500/10'
                              : placed.overflow
                                ? 'border-red-500/50 bg-dark-950/50'
                                : 'border-dark-700/70 bg-dark-950/50 hover:border-dark-500'
                          }`}
                        >
                          <div
                            className="relative h-[72px] w-full overflow-hidden rounded-lg"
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
                          <div className="mt-1 flex items-center justify-between px-0.5 text-[9px] font-mono">
                            <span className={active ? 'text-gold-400' : 'text-dark-400'}>
                              #{placed.index + 1}
                            </span>
                            <span className="text-dark-500">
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
                          className="absolute right-0.5 top-0.5 z-10 flex h-5 w-5 items-center justify-center rounded-full border border-dark-700 bg-dark-950/90 text-dark-300 shadow transition-colors hover:border-red-500/50 hover:text-red-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={addPanel}
                    title="Ajouter un panneau"
                    className="flex h-[108px] w-[80px] flex-shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-dark-600 bg-dark-950/30 text-[10px] font-semibold text-dark-400 transition-colors hover:border-gold-400/50 hover:text-gold-400"
                  >
                    <Plus className="h-4 w-4" />
                    Ajouter
                  </button>
                </div>

                {/* Taille générale */}
                <Collapsible
                  title="Taille générale"
                  summary={`${fmtNumber((layout?.placed[0]?.panel.width ?? 1) * 100, 0)} × ${fmtNumber((layout?.placed[0]?.panel.height ?? 1) * 100, 0)} cm · ${sizeScope === 'all' ? 'tous les murs' : WALL_LABELS[wall]}`}
                >
                  <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-dark-700/60 bg-dark-950/50 p-1">
                    {(
                      [
                        ['wall', WALL_LABELS[wall]],
                        ['all', 'Tous les murs']
                      ] as const
                    ).map(([scope, label]) => (
                      <button
                        key={scope}
                        type="button"
                        onClick={() => setSizeScope(scope)}
                        aria-pressed={sizeScope === scope}
                        className={`rounded-lg px-2 py-1.5 text-[10px] font-bold transition-colors ${
                          sizeScope === scope
                            ? 'bg-gold-400 text-dark-950'
                            : 'text-dark-300 hover:bg-dark-800 hover:text-dark-100'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5">
                    <span className="text-[10px] font-semibold text-dark-500">
                      Nombre de panneaux {sizeScope === 'all' ? '(chaque mur)' : '(ce mur)'}
                    </span>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => changeAllCounts(-1)}
                        disabled={totalOnWall <= 1}
                        title="Retirer un panneau"
                        aria-label="Retirer un panneau"
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-dark-700/70 bg-dark-900 text-dark-200 transition-colors hover:border-red-500/40 hover:text-red-400 disabled:cursor-default disabled:opacity-30"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-0 flex-1 rounded-xl border border-dark-700/70 bg-dark-950/60 px-3 py-2 text-center font-mono text-sm font-bold text-dark-50">
                        {totalOnWall}
                      </span>
                      <button
                        type="button"
                        onClick={() => changeAllCounts(1)}
                        title="Ajouter un panneau"
                        aria-label="Ajouter un panneau"
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-gold-400/40 bg-gold-400/10 text-gold-400 transition-colors hover:bg-gold-400/20"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <NumberField
                      label="Largeur des panneaux"
                      value={(layout?.placed[0]?.panel.width ?? 1) * 100}
                      onChange={applyAllWidths}
                      min={LIMITS.panelSizeMin * 100}
                      max={LIMITS.panelWidthMax * 100}
                      unit="cm"
                      decimals={0}
                    />
                    <NumberField
                      label="Hauteur de tous"
                      value={(layout?.placed[0]?.panel.height ?? 1) * 100}
                      onChange={applyAllHeights}
                      min={LIMITS.panelSizeMin * 100}
                      max={LIMITS.panelHeightMax * 100}
                      unit="cm"
                      decimals={0}
                    />
                  </div>
                  <p className="mt-1.5 text-[9px] leading-snug text-dark-500">
                    <span className="font-semibold text-dark-400">Largeur :</span> chaque panneau
                    vise cette largeur, le nombre s'adapte et le dernier panneau complète
                    exactement le mur — les panneaux en trop sont retirés.{' '}
                    <span className="font-semibold text-dark-400">Nombre :</span> largeurs
                    réparties également. <span className="font-semibold text-dark-400">Hauteur :</span>{' '}
                    libre de 5 cm à 15 m. Appliqué à{' '}
                    {sizeScope === 'all' ? 'tous les murs' : `ce mur (${WALL_LABELS[wall]})`}.
                  </p>
                </Collapsible>

                {/* Réglages du mur */}
                <Collapsible
                  title="Réglages du mur"
                  summary={`Piliers ${run.pillar ? `${fmtNumber(run.pillarWidth * 100, 0)} cm` : 'non'} · ${fmtNumber(layout?.usable ?? 0, 2)} m utiles`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-dark-300">
                      Piliers entre panneaux
                    </span>
                    <button
                      type="button"
                      onClick={() => patchRun({ pillar: !run.pillar })}
                      aria-pressed={run.pillar}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-colors ${
                        run.pillar
                          ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                          : 'border-dark-600 bg-dark-900 text-dark-300 hover:text-dark-100'
                      }`}
                    >
                      {run.pillar ? 'Oui' : 'Non'}
                    </button>
                  </div>

                  {run.pillar && (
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

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={redistribute}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-900 px-3 py-2 text-[11px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      Répartir sur le mur
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRunForWall(wall)}
                      title="Retirer les panneaux de ce mur"
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-dark-700/70 bg-dark-900 px-3 py-2 text-[11px] font-semibold text-dark-300 transition-colors hover:border-red-500/40 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </Collapsible>

                {/* Inspecteur du panneau sélectionné */}
                {selectedPanel && (
                  <div className="rounded-2xl border border-gold-400/30 bg-dark-100/[0.03] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-dark-50">
                          Panneau {selectedIndex + 1}
                        </span>
                        <span className="text-[10px] text-dark-500">{WALL_LABELS[wall]}</span>
                        {selectedPlaced?.overflow && (
                          <span className="rounded-full border border-red-500/40 bg-red-500/10 px-1.5 py-0.5 text-[9px] font-bold text-red-300">
                            déborde
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveSelected(-1)}
                          disabled={selectedIndex <= 0}
                          title="Déplacer avant"
                          className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSelected(1)}
                          disabled={!run || selectedIndex >= run.panels.length - 1}
                          title="Déplacer après"
                          className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelected}
                          title="Supprimer le panneau"
                          className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2.5">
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
                    <p className="mt-1 text-[9px] leading-snug text-dark-500">
                      Élargir un panneau pousse les suivants ; s'il manque de place, ils se
                      compriment pour rester dans le mur. La hauteur est libre (5 cm → 15 m),
                      même au-delà du mur.
                    </p>

                    <div className="mt-3">
                      <Collapsible
                        title="Matériau & bords"
                        summary={`${PANEL_MATERIALS[selectedPanel.material].label} · ${
                          selectedPanel.trim === 'none'
                            ? 'sans bord'
                            : `bords ${PANEL_TRIMS[selectedPanel.trim].label.toLowerCase()}`
                        }`}
                      >
                        <span className="text-[10px] font-semibold text-dark-500">Matériau</span>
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
                          <span className="text-[10px] font-semibold text-dark-500">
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
                    </div>

                    {/* Face du panneau : intérieure / extérieure */}
                    <div className="mt-4">
                      <span className="text-[10px] font-semibold text-dark-500">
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
                      <span className="text-[10px] font-semibold text-dark-500">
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
                            <p className="text-[9px] text-dark-500">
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
                          <span className="text-[10px] font-semibold text-dark-500">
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
                          <span className="text-[10px] font-semibold text-dark-500">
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
                                <span className="mt-0.5 block text-[9px] leading-snug text-dark-500">
                                  {hint}
                                </span>
                              </button>
                            ))}
                          </div>
                          {activeAsset?.hasAlpha && (
                            <p className="mt-1.5 text-[9px] text-gold-400/80">
                              Ce visuel contient de la transparence (PNG/SVG alpha).
                            </p>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}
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
      {importing && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-dark-700 bg-dark-900/95 px-4 py-2 text-xs font-semibold text-gold-400 shadow-2xl">
          Import du visuel…
        </div>
      )}
    </div>
  );
};

export default PanelsPanel;
