import React, { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyEnd,
  AlignHorizontalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Copy,
  Download,
  FlipHorizontal2,
  FlipVertical2,
  Grid3X3,
  ImagePlus,
  Layers,
  Magnet,
  Minus,
  Plus,
  RotateCw,
  Route,
  Ruler,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';
import {
  AnnexSpace,
  FurnitureItem,
  FreePanelItem,
  FurnitureKind,
  PlanBackground,
  SafetyKind,
  SafetyMarker,
  SpaceProject,
  SpaceZone,
  TableShape
} from '../types';
import {
  createFurnitureItem,
  FURNITURE_SPECS
} from '../furniture';
import {
  getDoorPlacement,
  getDoorWorld,
  getRoomBounds,
  getVenueWallIds,
  getWallFrame,
  getWallLength,
  resolveVenue
} from '../geometry/room';
import { layoutRun } from '../geometry/panels';
import { getAnnexBounds, getSceneBounds, resolveAnnex } from '../geometry/annexes';
import { computePlanMetrics } from '../geometry/planMetrics';
import { furnitureShortLabel as itemShortLabel } from '../furnitureLabels';
import { furnitureLayer, isLayerLocked, isLayerVisible } from '../layers';
import { brandNewFurniture } from '../brand';
import {
  SAFETY_KINDS,
  ZONE_COLORS,
  ZONE_PRESETS,
  createSafetyMarker,
  createZone,
  safetyKindMeta,
  snapZoneToRoom
} from '../planData';
import {
  capacityForArea,
  normalizeStandingRatio,
  runSafetyChecks,
  safetySheetCsv,
  safetySummary
} from '../planSafety';
import {
  loadRepeatPrefs,
  mirrorItems,
  repeatCircular,
  repeatGrid,
  repeatLinear,
  repeatWithinBounds,
  saveRepeatPrefs,
  selectionCenter
} from '../repeat';
import { calibrateBackgroundAligned, createPlanBackground, fitBackgroundToBounds } from '../planBackground';
import { clearPlanBackgroundImage, loadPlanBackgroundImage, savePlanBackgroundImage } from '../planBgStore';
import { sanitizeBrand } from '../brand';
import { alignBoxesX, alignBoxesZ, distributeBoxes, type AlignBox, type AlignMode } from '../align';
import {
  downloadBytes,
  exportPlanDxf,
  exportPlanPdf,
  exportPlanSvg,
  loadPlanImageFile,
  planFileStem
} from '../planExportActions';
import { buildPlanSheet, sheetToSvg } from '../planExport';
import { nearbyObstacles, snapToNeighbors } from '../snap';
import { isGroupLocked } from '../groups';
import { FURNITURE_ORDER } from '../furniture';
import {
  DIM_UNITS,
  dimensionSummary,
  readDimUnit,
  saveDimUnit,
  type DimUnit
} from '../planDimensions';
import { flowCrossings, flowWarningMessage, makeFlowWaypoint } from '../planFlow';
import { isPdfFile, loadPlanPdfFile } from '../planPdf';
import { svgToPngBlob } from '../planPng';
import { makeId } from '../utils/format';
import { useModalFocus } from '../../utils/useModalFocus';
import { readClipboard } from '../clipboard';
import { pasteSceneAt } from '../sceneClipboard';

const W = 1000;
const H = 760;
/** Marge du plan : laisse la place aux cotes des murs (traits + libellés) autour de la pièce. */
const PAD = 50;

const normDeg = (deg: number) => ((deg % 360) + 360) % 360;
const round2 = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normDeg(a) - normDeg(b));
  return Math.min(d, 360 - d);
}

interface PlanSelection {
  type: 'furniture' | 'freePanel';
  id: string;
}

interface DragState {
  mode: 'move' | 'rotate';
  pointerId: number;
  type: 'furniture' | 'freePanel';
  id: string;
  offX: number;
  offZ: number;
  /** Positions de départ des éléments du groupe déplacé. */
  starts?: Array<{
    type: 'furniture' | 'freePanel';
    id: string;
    x: number;
    z: number;
  }>;
}

interface GridPreset {
  id: string;
  label: string;
  kind: FurnitureKind;
  overrides?: Partial<FurnitureItem>;
}

const GRID_PRESETS: GridPreset[] = [
  {
    id: 'round-table',
    label: 'Table ronde (sans chaises)',
    kind: 'table',
    overrides: {
      tableShape: 'round',
      chairs: 0,
      width: 1.2,
      depth: 1.2,
      height: 0.75,
      color: '#f4efe4',
      accent: '#1b1814'
    }
  },
  { id: 'table', label: 'Table & chaises', kind: 'table' },
  { id: 'buffet', label: 'Buffet', kind: 'buffet' },
  { id: 'barrier', label: 'Barrière avec visuels', kind: 'barrier' },
  { id: 'arche', label: 'Arche d’entrée', kind: 'arche' },
  { id: 'sign', label: 'Lettrage lumineux', kind: 'sign' },
  { id: 'star', label: 'Logo lumineux', kind: 'star' },
  { id: 'carpet', label: 'Tapis', kind: 'carpet' },
  { id: 'counter', label: 'Comptoir', kind: 'counter' },
  { id: 'kakemono', label: 'Kakémono', kind: 'kakemono' }
];

interface Plan2DModalProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  onClose: () => void;
  activeSpaceId?: string;
  onActiveSpaceChange?: (id: string) => void;
}

/**
 * Plan 2D de l'espace : déplacement à la souris avec grille, aimant
 * d'alignement (axes, murs, centres) et aimant de rotation (parallèles).
 * Le générateur de grille pose N éléments identiques en un geste.
 */
export const Plan2DModal: React.FC<Plan2DModalProps> = ({
  project,
  mutateProject,
  onClose,
  activeSpaceId = 'main',
  onActiveSpaceChange
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalFocus(dialogRef, true, { onEscape: onClose });
  const initial = useMemo(
    () => ({
      furn: (project.furniture ?? []).map((item) => ({ ...item })),
      free: (project.freePanels ?? []).map((item) => ({ ...item })),
      annexes: (project.annexes ?? []).map((item) => ({ ...item }))
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [furniture, setFurniture] = useState<FurnitureItem[]>(initial.furn);
  const [freePanels, setFreePanels] = useState<FreePanelItem[]>(initial.free);
  const [annexesLocal, setAnnexesLocal] = useState<AnnexSpace[]>(initial.annexes);
  const furnRef = useRef<FurnitureItem[]>(initial.furn);
  const freeRef = useRef<FreePanelItem[]>(initial.free);
  const annexRef = useRef<AnnexSpace[]>(initial.annexes);
  const [selectedAnnexId, setSelectedAnnexId] = useState<string | null>(
    activeSpaceId !== 'main' && initial.annexes.some((a) => a.id === activeSpaceId)
      ? activeSpaceId
      : null
  );
  const [gridSpaceId, setGridSpaceId] = useState<string>(
    activeSpaceId !== 'main' && initial.annexes.some((a) => a.id === activeSpaceId)
      ? activeSpaceId
      : 'main'
  );

  const [selected, setSelected] = useState<PlanSelection[]>([]);
  const [magnet, setMagnet] = useState(true);
  const [gridStep, setGridStep] = useState(0.25);
  const [showGrid, setShowGrid] = useState(true);
  const [guides, setGuides] = useState<{ x?: number; z?: number }>({});
  const [notice, setNotice] = useState('');
  const [sceneClip] = useState(() => readClipboard());
  const [pasteArm, setPasteArm] = useState(false);
  const [dimUnit, setDimUnit] = useState<DimUnit>(() => readDimUnit());
  const [standingRatio, setStandingRatio] = useState(() => normalizeStandingRatio(project.standingRatio));
  const [quickKind, setQuickKind] = useState('armchair');
  const initialRepeatRef = useRef(loadRepeatPrefs());
  const [repCols, setRepCols] = useState(initialRepeatRef.current.cols);
  const [repRows, setRepRows] = useState(initialRepeatRef.current.rows);
  const [repStepX, setRepStepX] = useState(initialRepeatRef.current.stepX);
  const [repStepZ, setRepStepZ] = useState(initialRepeatRef.current.stepZ);
  const [marquee, setMarquee] = useState<{
    x0: number;
    z0: number;
    x1: number;
    z1: number;
  } | null>(null);
  const marqueeRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    additive: boolean;
    moved: boolean;
  } | null>(null);

  const [gridPreset, setGridPreset] = useState('round-table');
  const [cols, setCols] = useState(5);
  const [rows, setRows] = useState(5);
  const [gapX, setGapX] = useState(1.8);
  const [gapZ, setGapZ] = useState(1.8);
  const [gridDeg, setGridDeg] = useState(0);
  const [centerGrid, setCenterGrid] = useState(true);
  const [gridTableShape, setGridTableShape] = useState<TableShape>('round');
  const [gridChairs, setGridChairs] = useState(0);

  // Zones nommées, équipements de sécurité et fond de plan (phase 2).
  const [zones, setZones] = useState<SpaceZone[]>(project.zones ?? []);
  const zonesRef = useRef<SpaceZone[]>(project.zones ?? []);
  const [safety, setSafety] = useState<SafetyMarker[]>(project.safety ?? []);
  const safetyRef = useRef<SafetyMarker[]>(project.safety ?? []);
  const [background, setBackground] = useState<PlanBackground | null>(project.planBackground ?? null);
  const bgRef = useRef<PlanBackground | null>(project.planBackground ?? null);

  // Fond de plan stocké hors brouillon : hydrate l'image depuis la clé locale du projet.
  useEffect(() => {
    const cur = bgRef.current;
    if (!cur || cur.dataUrl || !project.id) return;
    let cancelled = false;
    void loadPlanBackgroundImage(project.id).then((url) => {
      if (cancelled || !url) return;
      const next = { ...(bgRef.current ?? cur), dataUrl: url };
      bgRef.current = next;
      setBackground(next);
    });
    return () => {
      cancelled = true;
    };
  }, [project.id]);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedSafetyId, setSelectedSafetyId] = useState<string | null>(null);
  const zoneDragRef = useRef<{ pointerId: number; id: string; offX: number; offZ: number } | null>(null);
  const safetyDragRef = useRef<{ pointerId: number; id: string; offX: number; offZ: number } | null>(null);
  const [showDims, setShowDims] = useState(true);
  const [showFlow, setShowFlow] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [calibActive, setCalibActive] = useState(false);
  const [calibPoints, setCalibPoints] = useState<Array<{ x: number; z: number }>>([]);
  const [calibDistance, setCalibDistance] = useState('');
  const bgFileRef = useRef<HTMLInputElement | null>(null);
  const [busyExport, setBusyExport] = useState<string | null>(null);

  // Répétition et symétrie de la sélection.
  const [repeatCopies, setRepeatCopies] = useState(3);
  const [repeatStepX, setRepeatStepX] = useState(1.2);
  const [repeatStepZ, setRepeatStepZ] = useState(0);
  const [circleCopies, setCircleCopies] = useState(6);
  const [circleRadius, setCircleRadius] = useState(1.8);
  const [circleStart, setCircleStart] = useState(0);
  const [circleCenter, setCircleCenter] = useState<'space' | 'selection'>('space');
  const [circleOrient, setCircleOrient] = useState<'keep' | 'center'>('keep');

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const panRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const annexDragRef = useRef<{
    pointerId: number;
    id: string;
    offX: number;
    offZ: number;
  } | null>(null);
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gridId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const ZOOM_MIN = 0.8;
  const ZOOM_MAX = 4;

  // Molette = zoom centré sous le curseur (listener natif non passif).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const sx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
      const sy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H;
      const cur = viewRef.current;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const z = clamp(cur.zoom * factor, ZOOM_MIN, ZOOM_MAX);
      if (z === cur.zoom) return;
      const bx = (sx - cur.panX) / cur.zoom;
      const by = (sy - cur.panY) / cur.zoom;
      setView({ zoom: z, panX: sx - bx * z, panY: sy - by * z });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const zoomAtCenter = (factor: number) => {
    const cur = viewRef.current;
    const z = clamp(cur.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    if (z === cur.zoom) return;
    const cxSvg = W / 2;
    const cySvg = H / 2;
    const bx = (cxSvg - cur.panX) / cur.zoom;
    const by = (cySvg - cur.panY) / cur.zoom;
    setView({ zoom: z, panX: cxSvg - bx * z, panY: cySvg - by * z });
  };

  const rv = useMemo(() => resolveVenue(project.venue), [project.venue]);
  const annexes = annexesLocal;
  const mainBounds = useMemo(() => getRoomBounds(rv), [rv]);
  const mainCx = (mainBounds.minX + mainBounds.maxX) / 2;
  const mainCz = (mainBounds.minZ + mainBounds.maxZ) / 2;
  const bounds = useMemo(
    () => getSceneBounds(project.venue, annexesLocal),
    [project.venue, annexesLocal]
  );

  const geom = useMemo(() => {
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
    const scale = Math.min((W - PAD * 2) / spanX, (H - PAD * 2) / spanZ);
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    const map = (x: number, z: number): [number, number] => [
      W / 2 + (x - cx) * scale,
      H / 2 + (z - cz) * scale
    ];
    const unmap = (sx: number, sy: number) => ({
      x: cx + (sx - W / 2) / scale,
      z: cz + (sy - H / 2) / scale
    });
    return { scale, cx, cz, map, unmap };
  }, [bounds]);

  // Calques du projet : un calque masqué sort du plan, un calque verrouillé fige ses éléments.
  const layerHiddenFurn = (item: FurnitureItem) =>
    !!item.hidden || !isLayerVisible(project.layers, furnitureLayer(item.kind));
  const layerHiddenPanel = (item: FreePanelItem) =>
    !!item.hidden || !isLayerVisible(project.layers, 'stand');
  const layerLockedItem = (
    item: { kind?: FurnitureItem['kind']; locked?: boolean },
    type: 'furniture' | 'freePanel'
  ) =>
    !!item.locked ||
    (type === 'furniture'
      ? isLayerLocked(project.layers, furnitureLayer(item.kind as FurnitureItem['kind']))
      : isLayerLocked(project.layers, 'stand'));
  const visibleFurniture = useMemo(
    () => furniture.filter((f) => !layerHiddenFurn(f)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [furniture, project.layers]
  );
  const visibleFreePanels = useMemo(
    () => freePanels.filter((f) => !layerHiddenPanel(f)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [freePanels, project.layers]
  );

  const replaceFurniture = (next: FurnitureItem[]) => {
    furnRef.current = next;
    setFurniture(next);
  };
  const replaceFree = (next: FreePanelItem[]) => {
    freeRef.current = next;
    setFreePanels(next);
  };
  const commit = useCallback(() => {
    mutateProject((prev) => ({
      ...prev,
      furniture: furnRef.current,
      freePanels: freeRef.current,
      annexes: annexRef.current,
      zones: zonesRef.current,
      safety: safetyRef.current,
      planBackground: bgRef.current ? { ...bgRef.current, dataUrl: '' } : null,
      standingRatio
    }));
  }, [mutateProject, standingRatio]);
  const replaceAnnexes = (next: AnnexSpace[]) => {
    annexRef.current = next;
    setAnnexesLocal(next);
  };
  const replaceZones = (next: SpaceZone[]) => {
    zonesRef.current = next;
    setZones(next);
  };
  const replaceSafety = (next: SafetyMarker[]) => {
    safetyRef.current = next;
    setSafety(next);
  };
  const replaceBg = (next: PlanBackground | null) => {
    bgRef.current = next;
    setBackground(next);
  };

  const singleSelection = selected.length === 1 ? selected[0] : null;
  const selectedFurn = singleSelection?.type === 'furniture'
    ? furniture.find((item) => item.id === singleSelection.id) ?? null
    : null;
  const selectedFree = singleSelection?.type === 'freePanel'
    ? freePanels.find((item) => item.id === singleSelection.id) ?? null
    : null;
  const selectedAny = selectedFurn ?? selectedFree;
  const selectedAnnex = annexesLocal.find((a) => a.id === selectedAnnexId) ?? null;
  const selectedTableList = selected
    .map((s) => (s.type === 'furniture' ? furniture.find((it) => it.id === s.id) : null))
    .filter((it): it is FurnitureItem => !!it);
  const multiTable =
    selected.length > 1 &&
    selectedTableList.length === selected.length &&
    selectedTableList.every((it) => it.kind === 'table')
      ? selectedTableList[0]
      : null;
  const patchSelectedTables = (patch: Partial<FurnitureItem>) => {
    const ids = new Set(selected.map((s) => s.id));
    replaceFurniture(
      furnRef.current.map((it) => (ids.has(it.id) ? { ...it, ...patch } : it))
    );
    commit();
  };
  const selectedKey = (type: PlanSelection['type'], id: string) => `${type}:${id}`;
  const selectedSet = useMemo(
    () => new Set(selected.map((s) => selectedKey(s.type, s.id))),
    [selected]
  );

  const toWorld = (e: React.PointerEvent): { x: number; z: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    const sy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H;
    const v = viewRef.current;
    return geom.unmap((sx - v.panX) / v.zoom, (sy - v.panY) / v.zoom);
  };

  const beginMove = (
    e: React.PointerEvent,
    type: 'furniture' | 'freePanel',
    id: string
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const item = type === 'furniture'
      ? furnRef.current.find((it) => it.id === id)
      : freeRef.current.find((it) => it.id === id);
    if (!item) return;
    setSelectedAnnexId(null);
    setSelectedZoneId(null);
    setSelectedSafetyId(null);
    const mod = e.shiftKey || e.ctrlKey || e.metaKey;
    if (mod) {
      const already = selected.some((s) => s.type === type && s.id === id);
      setSelected(
        already
          ? selected.filter((s) => !(s.type === type && s.id === id))
          : [...selected, { type, id }]
      );
      dragRef.current = null;
      return;
    }
    if (
      layerLockedItem(
        { kind: type === 'furniture' ? (item as FurnitureItem).kind : undefined, locked: item.locked },
        type
      )
    ) {
      const alreadySelected = selected.some((s) => s.type === type && s.id === id);
      if (!alreadySelected) setSelected([{ type, id }]);
      dragRef.current = null;
      setNotice('Élément verrouillé (calque ou cadenas) : déverrouillez-le pour le déplacer');
      return;
    }
    const p = toWorld(e);
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    const alreadySelected = selected.some((s) => s.type === type && s.id === id);
    const clickedSrc =
      type === 'furniture'
        ? furnRef.current.find((f) => f.id === id)
        : freeRef.current.find((f) => f.id === id);
    const clickedGroupId =
      (clickedSrc as { groupId?: string | null } | undefined)?.groupId ?? null;
    if (clickedGroupId && isGroupLocked(project, clickedGroupId)) {
      setNotice('Groupe verrouillé : déverrouillez-le dans Éléments pour le déplacer');
      return;
    }
    let group = alreadySelected ? selected : [{ type, id }];
    if (clickedGroupId) {
      group = [
        ...furnRef.current
          .filter((f) => f.groupId === clickedGroupId)
          .map((f) => ({ type: 'furniture' as const, id: f.id })),
        ...freeRef.current
          .filter((f) => f.groupId === clickedGroupId)
          .map((f) => ({ type: 'freePanel' as const, id: f.id }))
      ];
      if (!group.some((g) => g.type === type && g.id === id)) group.push({ type, id });
      setSelected(group);
    } else if (!alreadySelected) {
      setSelected([{ type, id }]);
    }
    const starts: NonNullable<DragState['starts']> = [];
    for (const sel of group) {
      const it =
        sel.type === 'furniture'
          ? furnRef.current.find((f) => f.id === sel.id)
          : freeRef.current.find((f) => f.id === sel.id);
      if (it) starts.push({ type: sel.type, id: sel.id, x: it.x, z: it.z });
    }
    if (!starts.some((s) => s.type === type && s.id === id)) {
      starts.push({ type, id, x: item.x, z: item.z });
    }
    dragRef.current = {
      mode: 'move',
      pointerId: e.pointerId,
      type,
      id,
      offX: p.x - item.x,
      offZ: p.z - item.z,
      starts
    };
  };

  const beginRotate = (e: React.PointerEvent) => {
    if (selected.length !== 1) return;
    const only = selected[0];
    const rotItem =
      only.type === 'furniture'
        ? furnRef.current.find((it) => it.id === only.id)
        : freeRef.current.find((it) => it.id === only.id);
    if (
      rotItem &&
      layerLockedItem(
        {
          kind: only.type === 'furniture' ? (rotItem as FurnitureItem).kind : undefined,
          locked: rotItem.locked
        },
        only.type
      )
    ) {
      setNotice('Élément verrouillé (calque ou cadenas) : rotation impossible');
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    dragRef.current = {
      mode: 'rotate',
      pointerId: e.pointerId,
      type: only.type,
      id: only.id,
      offX: 0,
      offZ: 0
    };
  };

  const otherEntries = (type: string, id: string, exclude?: PlanSelection[]) => {
    const out: Array<{ x: number; z: number; w: number; d: number; rot: number }> = [];
    const skip = new Set<string>(
      (exclude ?? []).map((sel) => selectedKey(sel.type, sel.id))
    );
    for (const it of furnRef.current) {
      if ((type === 'furniture' && it.id === id) || skip.has(selectedKey('furniture', it.id))) {
        continue;
      }
      out.push({ x: it.x, z: it.z, w: it.width, d: it.depth, rot: (it.rotation * 180) / Math.PI });
    }
    for (const it of freeRef.current) {
      if ((type === 'freePanel' && it.id === id) || skip.has(selectedKey('freePanel', it.id))) {
        continue;
      }
      out.push({ x: it.x, z: it.z, w: it.width, d: it.depth, rot: (it.rotation * 180) / Math.PI });
    }
    return out;
  };

  const snapPosition = (
    rawX: number,
    rawZ: number,
    item: { width: number; depth: number },
    type: string,
    id: string,
    exclude?: PlanSelection[]
  ): { x: number; z: number; guideX?: number; guideZ?: number } => {
    let nx = rawX;
    let nz = rawZ;
    if (gridStep > 0) {
      nx = Math.round(nx / gridStep) * gridStep;
      nz = Math.round(nz / gridStep) * gridStep;
    }
    let guideX: number | undefined;
    let guideZ: number | undefined;
    if (magnet) {
      const others = nearbyObstacles(
        otherEntries(type, id, exclude).map((o) => ({ x: o.x, z: o.z, width: o.w, depth: o.d })),
        nx,
        nz,
        3
      );
      const objSnap = snapToNeighbors(
        nx,
        nz,
        item.width,
        item.depth,
        others
      );
      if (objSnap.guideX !== null) {
        nx = objSnap.x;
        guideX = objSnap.guideX;
      }
      if (objSnap.guideZ !== null) {
        nz = objSnap.z;
        guideZ = objSnap.guideZ;
      }
      const halfW = item.width / 2;
      const halfD = item.depth / 2;
      if (guideX === undefined) {
        const xs: number[] = [
          mainCx,
          mainBounds.minX + halfW + 0.08,
          mainBounds.maxX - halfW - 0.08,
          ...annexes.map((a) => a.x)
        ];
        let bestX = 0.26;
        for (const cand of xs) {
          const d = Math.abs(nx - cand);
          if (d < bestX) {
            bestX = d;
            nx = cand;
            guideX = cand;
          }
        }
      }
      if (guideZ === undefined) {
        const zs: number[] = [
          mainCz,
          mainBounds.minZ + halfD + 0.08,
          mainBounds.maxZ - halfD - 0.08,
          ...annexes.map((a) => a.z)
        ];
        let bestZ = 0.26;
        for (const cand of zs) {
          const d = Math.abs(nz - cand);
          if (d < bestZ) {
            bestZ = d;
            nz = cand;
            guideZ = cand;
          }
        }
      }
    }
    const margin = 0.8;
    nx = clamp(nx, bounds.minX - margin, bounds.maxX + margin);
    nz = clamp(nz, bounds.minZ - margin, bounds.maxZ + margin);
    return { x: round2(nx), z: round2(nz), guideX, guideZ };
  };

  const clampGroupDelta = (
    starts: NonNullable<DragState['starts']>,
    dx: number,
    dz: number
  ): { dx: number; dz: number } => {
    const margin = 0.8;
    let loX = -Infinity;
    let hiX = Infinity;
    let loZ = -Infinity;
    let hiZ = Infinity;
    for (const s of starts) {
      loX = Math.max(loX, bounds.minX - margin - s.x);
      hiX = Math.min(hiX, bounds.maxX + margin - s.x);
      loZ = Math.max(loZ, bounds.minZ - margin - s.z);
      hiZ = Math.min(hiZ, bounds.maxZ + margin - s.z);
    }
    return {
      dx: loX <= hiX ? clamp(dx, loX, hiX) : 0,
      dz: loZ <= hiZ ? clamp(dz, loZ, hiZ) : 0
    };
  };

  /** Garde une zone entière dans la pièce principale (centre si elle est plus large). */
  const clampZoneToRoom = (
    zone: Pick<SpaceZone, 'width' | 'depth'>,
    x: number,
    z: number
  ) => {
    const roomW = mainBounds.maxX - mainBounds.minX;
    const roomD = mainBounds.maxZ - mainBounds.minZ;
    const loX = mainBounds.minX + zone.width / 2;
    const hiX = mainBounds.maxX - zone.width / 2;
    const loZ = mainBounds.minZ + zone.depth / 2;
    const hiZ = mainBounds.maxZ - zone.depth / 2;
    const baseX = zone.width >= roomW ? mainCx : clamp(x, loX, hiX);
    const baseZ = zone.depth >= roomD ? mainCz : clamp(z, loZ, hiZ);
    return magnet
      ? snapZoneToRoom(zone, mainBounds, baseX, baseZ)
      : { x: Math.round(baseX * 100) / 100, z: Math.round(baseZ * 100) / 100 };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pan = panRef.current;
    if (pan) {
      if (pan.pointerId !== e.pointerId) return;
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dx = ((e.clientX - pan.startClientX) / Math.max(1, rect.width)) * W;
      const dy = ((e.clientY - pan.startClientY) / Math.max(1, rect.height)) * H;
      setView((prev) => ({
        ...prev,
        panX: pan.startPanX + dx,
        panY: pan.startPanY + dy
      }));
      return;
    }
    const ad = annexDragRef.current;
    if (ad) {
      if (ad.pointerId !== e.pointerId) return;
      const p = toWorld(e);
      const nx = round2(clamp(p.x - ad.offX, -100, 100));
      const nz = round2(clamp(p.z - ad.offZ, -100, 100));
      replaceAnnexes(
        annexRef.current.map((a) => (a.id === ad.id ? { ...a, x: nx, z: nz } : a))
      );
      return;
    }
    const zd = zoneDragRef.current;
    if (zd) {
      if (zd.pointerId !== e.pointerId) return;
      const zone = zonesRef.current.find((z) => z.id === zd.id);
      if (!zone) return;
      const p = toWorld(e);
      let nx = p.x - zd.offX;
      let nz = p.z - zd.offZ;
      if (gridStep > 0) {
        nx = Math.round(nx / gridStep) * gridStep;
        nz = Math.round(nz / gridStep) * gridStep;
      }
      const bounded = clampZoneToRoom(zone, nx, nz);
      replaceZones(
        zonesRef.current.map((z) =>
          z.id === zd.id ? { ...z, x: round2(bounded.x), z: round2(bounded.z) } : z
        )
      );
      return;
    }
    const sd = safetyDragRef.current;
    if (sd) {
      if (sd.pointerId !== e.pointerId) return;
      const p = toWorld(e);
      let nx = p.x - sd.offX;
      let nz = p.z - sd.offZ;
      if (gridStep > 0) {
        nx = Math.round(nx / gridStep) * gridStep;
        nz = Math.round(nz / gridStep) * gridStep;
      }
      nx = clamp(nx, mainBounds.minX + 0.1, mainBounds.maxX - 0.1);
      nz = clamp(nz, mainBounds.minZ + 0.1, mainBounds.maxZ - 0.1);
      replaceSafety(
        safetyRef.current.map((m) =>
          m.id === sd.id ? { ...m, x: round2(nx), z: round2(nz) } : m
        )
      );
      return;
    }
    const mq = marqueeRef.current;
    if (mq) {
      if (mq.pointerId !== e.pointerId) return;
      const p = toWorld(e);
      mq.x1 = p.x;
      mq.z1 = p.z;
      if (Math.hypot(e.clientX - mq.startClientX, e.clientY - mq.startClientY) > 4) {
        mq.moved = true;
      }
      setMarquee({ x0: mq.x0, z0: mq.z0, x1: p.x, z1: p.z });
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const p = toWorld(e);

    if (drag.mode === 'rotate') {
      const item =
        drag.type === 'furniture'
          ? furnRef.current.find((it) => it.id === drag.id)
          : freeRef.current.find((it) => it.id === drag.id);
      if (!item) return;
      const dx = p.x - item.x;
      const dz = p.z - item.z;
      if (Math.hypot(dx, dz) < 0.02) return;
      let deg = normDeg((Math.atan2(-dx, -dz) * 180) / Math.PI);
      if (magnet) {
        const others = otherEntries(drag.type, drag.id);
        const candidates = [0, 90, 180, 270, ...others.map((o) => normDeg(o.rot))];
        let best = 4.5;
        let snapped = deg;
        for (const cand of candidates) {
          const d = angleDiff(deg, cand);
          if (d < best) {
            best = d;
            snapped = cand;
          }
        }
        if (best >= 4.5) {
          const step = 15;
          const near = normDeg(Math.round(deg / step) * step);
          if (angleDiff(deg, near) < 2.5) snapped = near;
        }
        deg = snapped;
      }
      const rotation = (normDeg(deg) * Math.PI) / 180;
      if (drag.type === 'furniture') {
        replaceFurniture(
          furnRef.current.map((it) => (it.id === drag.id ? { ...it, rotation } : it))
        );
      } else {
        replaceFree(
          freeRef.current.map((it) => (it.id === drag.id ? { ...it, rotation } : it))
        );
      }
      return;
    }

    const item =
      drag.type === 'furniture'
        ? furnRef.current.find((it) => it.id === drag.id)
        : freeRef.current.find((it) => it.id === drag.id);
    if (!item) return;
    const starts =
      drag.starts && drag.starts.length > 0
        ? drag.starts
        : [{ type: drag.type, id: drag.id, x: item.x, z: item.z }];
    const primary =
      starts.find((s) => s.type === drag.type && s.id === drag.id) ?? {
        x: item.x,
        z: item.z
      };
    const groupSelection: PlanSelection[] = starts.map((s) => ({
      type: s.type,
      id: s.id
    }));
    const snap = snapPosition(
      p.x - drag.offX,
      p.z - drag.offZ,
      item,
      drag.type,
      drag.id,
      groupSelection
    );
    const delta = clampGroupDelta(starts, snap.x - primary.x, snap.z - primary.z);
    setGuides({ x: snap.guideX, z: snap.guideZ });
    const nextFurn = new Map<string, { x: number; z: number }>();
    const nextFree = new Map<string, { x: number; z: number }>();
    for (const s of starts) {
      const pos = { x: round2(s.x + delta.dx), z: round2(s.z + delta.dz) };
      if (s.type === 'furniture') nextFurn.set(s.id, pos);
      else nextFree.set(s.id, pos);
    }
    if (nextFurn.size > 0) {
      replaceFurniture(
        furnRef.current.map((it) => {
          const pos = nextFurn.get(it.id);
          return pos ? { ...it, x: pos.x, z: pos.z } : it;
        })
      );
    }
    if (nextFree.size > 0) {
      replaceFree(
        freeRef.current.map((it) => {
          const pos = nextFree.get(it.id);
          return pos ? { ...it, x: pos.x, z: pos.z } : it;
        })
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panRef.current && panRef.current.pointerId === e.pointerId) {
      panRef.current = null;
      return;
    }
    const ad = annexDragRef.current;
    if (ad && ad.pointerId === e.pointerId) {
      annexDragRef.current = null;
      commit();
      return;
    }
    const zd = zoneDragRef.current;
    if (zd && zd.pointerId === e.pointerId) {
      zoneDragRef.current = null;
      commit();
      return;
    }
    const sd = safetyDragRef.current;
    if (sd && sd.pointerId === e.pointerId) {
      safetyDragRef.current = null;
      commit();
      return;
    }
    const mq = marqueeRef.current;
    if (mq && mq.pointerId === e.pointerId) {
      marqueeRef.current = null;
      setMarquee(null);
      if (mq.moved) {
        const rx0 = Math.min(mq.x0, mq.x1);
        const rx1 = Math.max(mq.x0, mq.x1);
        const rz0 = Math.min(mq.z0, mq.z1);
        const rz1 = Math.max(mq.z0, mq.z1);
        const hits: PlanSelection[] = [];
        const overlaps = (x: number, z: number, w: number, d: number, rot: number) => {
          const c = Math.abs(Math.cos(rot));
          const s = Math.abs(Math.sin(rot));
          const hw = (c * w + s * d) / 2;
          const hd = (s * w + c * d) / 2;
          return x + hw >= rx0 && x - hw <= rx1 && z + hd >= rz0 && z - hd <= rz1;
        };
        for (const it of furnRef.current) {
          if (layerHiddenFurn(it)) continue;
          if (overlaps(it.x, it.z, it.width, it.depth, it.rotation)) {
            hits.push({ type: 'furniture', id: it.id });
          }
        }
        for (const it of freeRef.current) {
          if (layerHiddenPanel(it)) continue;
          if (overlaps(it.x, it.z, it.width, Math.max(0.2, it.depth), it.rotation)) {
            hits.push({ type: 'freePanel', id: it.id });
          }
        }
        if (hits.length > 0) {
          let next: PlanSelection[] = hits;
          if (mq.additive) {
            const map = new Map<string, PlanSelection>();
            for (const s of selected) map.set(selectedKey(s.type, s.id), s);
            for (const s of hits) map.set(selectedKey(s.type, s.id), s);
            next = Array.from(map.values());
          }
          setSelected(next);
          setNotice(
            `${next.length} élément${next.length > 1 ? 's' : ''} sélectionné${
              next.length > 1 ? 's' : ''
            }`
          );
        } else if (!mq.additive) {
          setSelected([]);
        }
      }
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setGuides({});
    commit();
  };

  const updateSelectedFurniture = (patch: Partial<FurnitureItem>) => {
    if (!singleSelection || singleSelection.type !== 'furniture') return;
    replaceFurniture(
      furnRef.current.map((it) =>
        it.id === singleSelection.id ? { ...it, ...patch } : it
      )
    );
    commit();
  };

  const beginAnnexMove = (e: React.PointerEvent, annex: AnnexSpace) => {
    e.stopPropagation();
    e.preventDefault();
    const p = toWorld(e);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    setSelected([]);
    setSelectedAnnexId(annex.id);
    setSelectedZoneId(null);
    setSelectedSafetyId(null);
    setGridSpaceId(annex.id);
    onActiveSpaceChange?.(annex.id);
    annexDragRef.current = {
      pointerId: e.pointerId,
      id: annex.id,
      offX: p.x - annex.x,
      offZ: p.z - annex.z
    };
  };

  const updateSelectedAnnex = (patch: Partial<AnnexSpace>) => {
    if (!selectedAnnexId) return;
    replaceAnnexes(
      annexRef.current.map((a) => (a.id === selectedAnnexId ? { ...a, ...patch } : a))
    );
    commit();
  };

  const nudgeAnnex = (dx: number, dz: number) => {
    if (!selectedAnnexId) return;
    const annex = annexRef.current.find((a) => a.id === selectedAnnexId);
    if (!annex) return;
    const nx = round2(clamp(annex.x + dx, -100, 100));
    const nz = round2(clamp(annex.z + dz, -100, 100));
    replaceAnnexes(
      annexRef.current.map((a) => (a.id === annex.id ? { ...a, x: nx, z: nz } : a))
    );
    commit();
  };

  // ── Zones nommées ──────────────────────────────────────
  const updateZone = (id: string, patch: Partial<SpaceZone>) => {
    replaceZones(zonesRef.current.map((z) => (z.id === id ? { ...z, ...patch } : z)));
    commit();
  };

  const addZone = (preset: { name: string; color: string }) => {
    const roomW = mainBounds.maxX - mainBounds.minX;
    const roomD = mainBounds.maxZ - mainBounds.minZ;
    const width = Math.min(3, Math.max(1, roomW * 0.4));
    const depth = Math.min(2, Math.max(1, roomD * 0.4));
    const count = zonesRef.current.length;
    const shift = (count % 4) * 0.3;
    const zone = createZone(
      preset,
      mainCx + (count % 2 === 0 ? shift : -shift),
      mainCz + (count % 3 === 0 ? 0 : shift),
      width,
      depth,
      zonesRef.current
    );
    replaceZones([...zonesRef.current, zone]);
    setSelected([]);
    setSelectedAnnexId(null);
    setSelectedSafetyId(null);
    setSelectedZoneId(zone.id);
    setShowZones(true);
    commit();
    setNotice(`Zone « ${zone.name} » ajoutée`);
  };

  const deleteZone = (id: string) => {
    replaceZones(zonesRef.current.filter((z) => z.id !== id));
    if (selectedZoneId === id) setSelectedZoneId(null);
    commit();
    setNotice('Zone retirée');
  };

  const nudgeZone = (id: string, dx: number, dz: number) => {
    const zone = zonesRef.current.find((z) => z.id === id);
    if (!zone) return;
    const bounded = clampZoneToRoom(zone, zone.x + dx, zone.z + dz);
    replaceZones(
      zonesRef.current.map((z) =>
        z.id === id ? { ...z, x: round2(bounded.x), z: round2(bounded.z) } : z
      )
    );
    commit();
  };

  const beginZoneMove = (e: React.PointerEvent, zone: SpaceZone) => {
    if (e.button === 1 || e.button === 2 || e.altKey) return;
    e.stopPropagation();
    e.preventDefault();
    const p = toWorld(e);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    setSelected([]);
    setSelectedAnnexId(null);
    setSelectedSafetyId(null);
    setSelectedZoneId(zone.id);
    zoneDragRef.current = {
      pointerId: e.pointerId,
      id: zone.id,
      offX: p.x - zone.x,
      offZ: p.z - zone.z
    };
  };

  // ── Équipements de sécurité ─────────────────────────────
  const addSafety = (kind: SafetyKind) => {
    const count = safetyRef.current.length;
    const x = clamp(mainCx - 0.7 + (count % 4) * 0.5, mainBounds.minX + 0.3, mainBounds.maxX - 0.3);
    const z = clamp(
      mainCz - 0.7 + (Math.floor(count / 4) % 3) * 0.6,
      mainBounds.minZ + 0.3,
      mainBounds.maxZ - 0.3
    );
    const marker = createSafetyMarker(kind, x, z);
    replaceSafety([...safetyRef.current, marker]);
    setSelected([]);
    setSelectedAnnexId(null);
    setSelectedZoneId(null);
    setSelectedSafetyId(marker.id);
    commit();
    setNotice(`${safetyKindMeta(kind).label} repéré sur le plan`);
  };

  const deleteSafety = (id: string) => {
    replaceSafety(safetyRef.current.filter((m) => m.id !== id));
    if (selectedSafetyId === id) setSelectedSafetyId(null);
    commit();
    setNotice('Repère retiré');
  };

  const updateSafety = (id: string, patch: Partial<SafetyMarker>) => {
    replaceSafety(safetyRef.current.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    commit();
  };

  const nudgeSafety = (id: string, dx: number, dz: number) => {
    const m = safetyRef.current.find((it) => it.id === id);
    if (!m) return;
    const nx = clamp(m.x + dx, mainBounds.minX + 0.1, mainBounds.maxX - 0.1);
    const nz = clamp(m.z + dz, mainBounds.minZ + 0.1, mainBounds.maxZ - 0.1);
    replaceSafety(
      safetyRef.current.map((it) => (it.id === id ? { ...it, x: round2(nx), z: round2(nz) } : it))
    );
    commit();
  };

  const beginSafetyMove = (e: React.PointerEvent, marker: SafetyMarker) => {
    if (e.button === 1 || e.button === 2 || e.altKey) return;
    e.stopPropagation();
    e.preventDefault();
    const p = toWorld(e);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    setSelected([]);
    setSelectedAnnexId(null);
    setSelectedZoneId(null);
    setSelectedSafetyId(marker.id);
    safetyDragRef.current = {
      pointerId: e.pointerId,
      id: marker.id,
      offX: p.x - marker.x,
      offZ: p.z - marker.z
    };
  };

  // ── Fond de plan (image calée) ──────────────────────────
  const updateBg = (patch: Partial<PlanBackground>) => {
    if (!bgRef.current) return;
    replaceBg({ ...bgRef.current, ...patch });
    commit();
  };

  const handleBgFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/') && !isPdfFile(file)) {
      setNotice('Choisissez une image (PNG, JPG, WEBP) ou un PDF.');
      return;
    }
    try {
      const loaded = isPdfFile(file) ? await loadPlanPdfFile(file) : await loadPlanImageFile(file);
      const created = createPlanBackground(
        loaded.dataUrl,
        file.name,
        loaded.width,
        loaded.height,
        mainBounds,
        { x: mainCx, z: mainCz }
      );
      replaceBg(created);
      if (project.id) savePlanBackgroundImage(project.id, created.dataUrl);
      setCalibActive(false);
      setCalibPoints([]);
      commit();
      setNotice(`Fond de plan « ${file.name} » placé : calez-le au besoin sur deux points.`);
    } catch {
      setNotice('Image illisible : essayez un autre fichier.');
    }
  };

  const removeBg = () => {
    replaceBg(null);
    if (project.id) clearPlanBackgroundImage(project.id);
    setCalibActive(false);
    setCalibPoints([]);
    commit();
    setNotice('Fond de plan retiré');
  };

  const refitBg = () => {
    const cur = bgRef.current;
    if (!cur) return;
    const fit = fitBackgroundToBounds(cur.width, cur.height, mainBounds, { x: mainCx, z: mainCz });
    replaceBg({ ...cur, ...fit, rotation: 0, visible: true });
    commit();
    setNotice('Fond de plan recentré dans l’espace');
  };

  const handleCalibPoint = (pt: { x: number; z: number }) => {
    if (!bgRef.current) return;
    if (calibPoints.length >= 2) {
      setCalibPoints([pt]);
      setNotice('Point A posé : cliquez le point B sur le plan.');
      return;
    }
    const next = [...calibPoints, pt];
    setCalibPoints(next);
    if (next.length === 2) {
      const d = Math.hypot(next[1].x - next[0].x, next[1].z - next[0].z);
      setCalibDistance(String(round2(d)));
      setNotice(
        `Distance mesurée : ${d.toFixed(2).replace('.', ',')} m. Saisissez la distance réelle puis appliquez.`
      );
    } else {
      setNotice('Point A posé : cliquez le point B sur le plan.');
    }
  };

  const applyCalibration = () => {
    const cur = bgRef.current;
    if (!cur || calibPoints.length !== 2) return;
    const real = parseFloat(calibDistance.replace(',', '.'));
    if (!Number.isFinite(real) || real <= 0) {
      setNotice('Entrez la distance réelle entre A et B, en mètres.');
      return;
    }
    const res = calibrateBackgroundAligned(cur, calibPoints[0], calibPoints[1], real);
    if (!res) {
      setNotice('Calage impossible : distance invalide ou points confondus.');
      return;
    }
    replaceBg(res.bg);
    setCalibActive(false);
    setCalibPoints([]);
    commit();
    setNotice(
      `Fond de plan calé : ${real.toFixed(2).replace('.', ',')} m réels (échelle ×${res.ratio
        .toFixed(2)
        .replace('.', ',')}).`
    );
  };

  // ── Répétition et symétrie de la sélection ──────────────
  type SelectionEntry = { type: 'furniture' | 'freePanel'; item: FurnitureItem | FreePanelItem };
  const collectSelection = (): SelectionEntry[] => {
    const out: SelectionEntry[] = [];
    for (const s of selected) {
      if (s.type === 'furniture') {
        const it = furnRef.current.find((f) => f.id === s.id);
        if (it) out.push({ type: 'furniture', item: it });
      } else {
        const it = freeRef.current.find((f) => f.id === s.id);
        if (it) out.push({ type: 'freePanel', item: it });
      }
    }
    return out;
  };
  const wrappersFor = (sel: SelectionEntry[]) =>
    sel.map((s) => ({
      type: s.type,
      source: s.item,
      x: s.item.x,
      z: s.item.z,
      rotation: s.item.rotation,
      width: s.item.width,
      depth: s.item.depth
    }));
  const toNewEntries = (
    copies: Array<{
      type: 'furniture' | 'freePanel';
      source: FurnitureItem | FreePanelItem;
      x: number;
      z: number;
      rotation: number;
    }>
  ): SelectionEntry[] =>
    copies.map((c) => ({
      type: c.type,
      item: { ...c.source, x: c.x, z: c.z, rotation: c.rotation } as
        | FurnitureItem
        | FreePanelItem
    }));
  const pushCopies = (entries: SelectionEntry[]): number => {
    if (entries.length === 0) return 0;
    const newFurn: FurnitureItem[] = [];
    const newFree: FreePanelItem[] = [];
    for (const e of entries) {
      if (e.type === 'furniture') {
        newFurn.push({ ...(e.item as FurnitureItem), id: makeId('fur'), groupId: undefined });
      } else {
        newFree.push({ ...(e.item as FreePanelItem), id: makeId('fpl'), groupId: undefined });
      }
    }
    if (newFurn.length > 0) replaceFurniture([...furnRef.current, ...newFurn]);
    if (newFree.length > 0) replaceFree([...freeRef.current, ...newFree]);
    commit();
    return entries.length;
  };
  const overCapacity = (added: number) =>
    furnRef.current.length + freeRef.current.length + added > 400;

  const repeatSelectionLinear = () => {
    const sel = collectSelection();
    if (sel.length === 0) return;
    if (overCapacity(sel.length * repeatCopies)) {
      setNotice('Trop d’éléments : réduisez le nombre de copies.');
      return;
    }
    const copies = repeatLinear(wrappersFor(sel), repeatCopies, repeatStepX, repeatStepZ);
    const created = pushCopies(toNewEntries(copies));
    setNotice(`${created} copie${created > 1 ? 's' : ''} ajoutée${created > 1 ? 's' : ''} en ligne`);
  };

  const repeatSelectionCircle = () => {
    const sel = collectSelection();
    if (sel.length === 0) return;
    if (overCapacity(sel.length * circleCopies)) {
      setNotice('Trop d’éléments : réduisez le nombre de copies.');
      return;
    }
    const wrappers = wrappersFor(sel);
    const center = circleCenter === 'space' ? { x: mainCx, z: mainCz } : selectionCenter(wrappers);
    const copies = repeatCircular(
      wrappers,
      circleCopies,
      circleRadius,
      circleStart,
      center,
      circleOrient
    );
    const created = pushCopies(toNewEntries(copies));
    setNotice(`${created} copie${created > 1 ? 's' : ''} ajoutée${created > 1 ? 's' : ''} en cercle`);
  };

  const mirrorSelection = (axis: 'x' | 'z') => {
    const sel = collectSelection();
    if (sel.length === 0) return;
    if (overCapacity(sel.length)) {
      setNotice('Trop d’éléments : réduisez la sélection.');
      return;
    }
    const copies = mirrorItems(wrappersFor(sel), axis, { x: mainCx, z: mainCz });
    const created = pushCopies(toNewEntries(copies));
    setNotice(
      `${created} reflet${created > 1 ? 's' : ''} créé${created > 1 ? 's' : ''} (miroir ${
        axis === 'x' ? 'gauche/droite' : 'avant/arrière'
      })`
    );
  };

  // ── Alignement et répartition (mêmes règles qu’en 3D) ───
  const applyAxisUpdates = (updates: Record<string, number>, axis: 'x' | 'z') => {
    if (Object.keys(updates).length === 0) return;
    if (furnRef.current.some((f) => updates[f.id] !== undefined && !layerLockedItem(f, 'furniture'))) {
      replaceFurniture(
        furnRef.current.map((f) =>
          updates[f.id] !== undefined && !layerLockedItem(f, 'furniture')
            ? { ...f, [axis]: updates[f.id] }
            : f
        )
      );
    }
    if (freeRef.current.some((f) => updates[f.id] !== undefined && !layerLockedItem(f, 'freePanel'))) {
      replaceFree(
        freeRef.current.map((f) =>
          updates[f.id] !== undefined && !layerLockedItem(f, 'freePanel')
            ? { ...f, [axis]: updates[f.id] }
            : f
        )
      );
    }
    commit();
  };

  // ── Export du plan (PDF, SVG, DXF) ──────────────────────
  const addQuickElement = () => {
    const kind = quickKind as FurnitureKind;
    const spec = FURNITURE_SPECS[kind];
    if (!spec) return;
    const item = createFurnitureItem(kind, makeId('fur'), mainCx, mainCz, 0);
    replaceFurniture([...furnRef.current, item]);
    commit();
    setSelected([{ type: 'furniture', id: item.id }]);
    setNotice(`${spec.label} ajouté au centre du plan.`);
  };

  const repeatSelectedAsGrid = () => {
    const opts = { cols: repCols, rows: repRows, stepX: repStepX, stepZ: repStepZ };
    saveRepeatPrefs(opts);
    const furnSel = furnRef.current.filter((f) =>
      selected.some((s) => s.type === 'furniture' && s.id === f.id)
    );
    const freeSel = freeRef.current.filter((f) =>
      selected.some((s) => s.type === 'freePanel' && s.id === f.id)
    );
    if (furnSel.length === 0 && freeSel.length === 0) {
      setNotice('Sélectionnez d’abord un ou plusieurs éléments à répéter.');
      return;
    }
    const newF = repeatWithinBounds(repeatGrid(furnSel, opts), mainBounds).map((c) => ({
      ...c,
      id: makeId('fur')
    }));
    const newP = repeatWithinBounds(repeatGrid(freeSel, opts), mainBounds).map((c) => ({
      ...c,
      id: makeId('fpl')
    }));
    if (newF.length === 0 && newP.length === 0) {
      setNotice('Aucune copie ne tient dans l’espace : réduisez la grille ou le pas.');
      return;
    }
    if (newF.length) replaceFurniture([...furnRef.current, ...newF]);
    if (newP.length) replaceFree([...freeRef.current, ...newP]);
    commit();
    const total = newF.length + newP.length;
    setNotice(
      `${total} copie${total > 1 ? 's' : ''} ajoutée${total > 1 ? 's' : ''} en grille ${opts.cols} × ${opts.rows}.`
    );
  };

  const addFlowStep = () => {
    const existing = project.tour?.waypoints ?? [];
    const wp = makeFlowWaypoint(mainCx, mainCz, existing.length, makeId('wp'));
    mutateProject((prev) => ({
      ...prev,
      tour: {
        ...(prev.tour ?? { eyeHeight: 1.6, speed: 0.6, waypoints: [] }),
        waypoints: [...existing, wp]
      }
    }));
    setNotice(`Étape ${existing.length + 1} ajoutée au centre du plan.`);
  };

  const removeFlowStep = (wpId: string) => {
    mutateProject((prev) => ({
      ...prev,
      tour: {
        ...(prev.tour ?? { eyeHeight: 1.6, speed: 0.6, waypoints: [] }),
        waypoints: (prev.tour?.waypoints ?? []).filter((w) => w.id !== wpId)
      }
    }));
    setNotice('Étape retirée du flux.');
  };

  const handleExportPng = async () => {
    try {
      const svg = sheetToSvg(buildPlanSheet(buildExportProject()));
      const blob = await svgToPngBlob(svg);
      downloadBytes(`${planFileStem(project)}.png`, blob, 'image/png');
      setNotice('PNG exporté (planche A3, 1754 px de large).');
    } catch {
      setNotice('Export PNG impossible.');
    }
  };

  const handleExportSafetyCsv = () => {
    try {
      const csv = safetySheetCsv(safetyChecks, {
        projectName: project.name,
        ratio: standingRatio
      });
      downloadBytes(`fiche-securite-${planFileStem(project)}.csv`, csv, 'text/csv;charset=utf-8');
      setNotice('Fiche sécurité exportée (CSV).');
    } catch {
      setNotice('Export de la fiche sécurité impossible.');
    }
  };

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const fr = new FileReader();
    fr.onload = () => {
      const url = String(fr.result || '');
      if (!url) return;
      mutateProject((prev) => ({
        ...prev,
        brand: { ...sanitizeBrand(prev.brand), logoDataUrl: url }
      }));
      setNotice('Logo du cartouche enregistré.');
    };
    fr.readAsDataURL(file);
  };

  const buildExportProject = (): SpaceProject => ({
    ...project,
    furniture: furnRef.current.filter((f) => !layerHiddenFurn(f)),
    freePanels: freeRef.current.filter((f) => !layerHiddenPanel(f)),
    annexes: annexRef.current,
    zones: zonesRef.current,
    safety: safetyRef.current,
    planBackground: bgRef.current,
    standingRatio
  });

  const handleExportSvg = () => {
    try {
      setNotice(`SVG exporté : ${exportPlanSvg(buildExportProject())}`);
    } catch {
      setNotice('Export SVG impossible.');
    }
  };

  const handleExportDxf = () => {
    try {
      setNotice(`DXF exporté : ${exportPlanDxf(buildExportProject())}`);
    } catch {
      setNotice('Export DXF impossible.');
    }
  };

  const handleExportPdf = async () => {
    if (busyExport) return;
    setBusyExport('pdf');
    try {
      setNotice(`PDF exporté : ${await exportPlanPdf(buildExportProject())}`);
    } catch {
      setNotice('Export PDF impossible.');
    } finally {
      setBusyExport(null);
    }
  };

  const beginMarquee = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pasteArm && sceneClip) {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const pt = toWorld(e);
      const res = pasteSceneAt(project, sceneClip, pt);
      mutateProject((prev) => ({
        ...prev,
        furniture: [...(prev.furniture ?? []), ...res.furniture],
        freePanels: [...(prev.freePanels ?? []), ...res.freePanels],
        zones: [...(prev.zones ?? []), ...res.zones],
        assets: res.assets
      }));
      setPasteArm(false);
      setNotice(
        `Scène collée à ${pt.x.toFixed(1).replace('.', ',')} ; ${pt.z.toFixed(1).replace('.', ',')} m (${res.added} élément${res.added > 1 ? 's' : ''}).`
      );
      return;
    }
    if (e.button === 1 || e.button === 2 || e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* capture non disponible */
      }
      const v = viewRef.current;
      panRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: v.panX,
        startPanY: v.panY
      };
      return;
    }
    if (calibActive) {
      e.preventDefault();
      e.stopPropagation();
      handleCalibPoint(toWorld(e));
      return;
    }
    const target = e.target as Element;
    if (
      target.closest('[data-plan-item]') ||
      target.closest('[data-plan-handle]') ||
      target.closest('[data-plan-annex]') ||
      target.closest('[data-plan-zone]') ||
      target.closest('[data-plan-safety]')
    ) {
      return;
    }
    const p = toWorld(e);
    const additive = e.shiftKey || e.ctrlKey || e.metaKey;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    marqueeRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      x0: p.x,
      z0: p.z,
      x1: p.x,
      z1: p.z,
      additive,
      moved: false
    };
    setMarquee({ x0: p.x, z0: p.z, x1: p.x, z1: p.z });
    if (!additive) {
      setSelected([]);
      setSelectedAnnexId(null);
      setSelectedZoneId(null);
      setSelectedSafetyId(null);
    }
  };

  const updateSelected = (patch: Partial<{ x: number; z: number; rotation: number }>) => {
    if (!singleSelection) return;
    const curItem =
      singleSelection.type === 'furniture'
        ? furnRef.current.find((it) => it.id === singleSelection.id)
        : freeRef.current.find((it) => it.id === singleSelection.id);
    if (
      curItem &&
      layerLockedItem(
        {
          kind:
            singleSelection.type === 'furniture' ? (curItem as FurnitureItem).kind : undefined,
          locked: curItem.locked
        },
        singleSelection.type
      )
    ) {
      setNotice('Élément verrouillé (calque ou cadenas) : réglage impossible');
      return;
    }
    if (singleSelection.type === 'furniture') {
      replaceFurniture(
        furnRef.current.map((it) =>
          it.id === singleSelection.id ? { ...it, ...patch } : it
        )
      );
    } else {
      replaceFree(
        freeRef.current.map((it) => (it.id === singleSelection.id ? { ...it, ...patch } : it))
      );
    }
    commit();
  };

  const removeSelected = () => {
    if (selected.length === 0) return;
    const isLockedSel = (s: PlanSelection) => {
      const it =
        s.type === 'furniture'
          ? furnRef.current.find((f) => f.id === s.id)
          : freeRef.current.find((f) => f.id === s.id);
      return (
        !!it &&
        layerLockedItem(
          { kind: s.type === 'furniture' ? (it as FurnitureItem).kind : undefined, locked: it.locked },
          s.type
        )
      );
    };
    const removable = selected.filter((s) => !isLockedSel(s));
    if (removable.length === 0) {
      setNotice('Sélection verrouillée (calque ou cadenas) : rien n’a été retiré');
      return;
    }
    const furnIds = new Set(
      removable.filter((s) => s.type === 'furniture').map((s) => s.id)
    );
    const freeIds = new Set(
      removable.filter((s) => s.type === 'freePanel').map((s) => s.id)
    );
    if (furnIds.size > 0) {
      replaceFurniture(furnRef.current.filter((it) => !furnIds.has(it.id)));
    }
    if (freeIds.size > 0) {
      replaceFree(freeRef.current.filter((it) => !freeIds.has(it.id)));
    }
    setSelected([]);
    commit();
    setNotice(
      removable.length > 1
        ? `${removable.length} éléments retirés du plan`
        : 'Élément retiré du plan'
    );
  };

  const nudgeSelected = (dx: number, dz: number) => {
    if (selected.length === 0) return;
    const starts: NonNullable<DragState['starts']> = [];
    let blocked = 0;
    for (const sel of selected) {
      const it =
        sel.type === 'furniture'
          ? furnRef.current.find((f) => f.id === sel.id)
          : freeRef.current.find((f) => f.id === sel.id);
      if (!it) continue;
      if (
        layerLockedItem(
          { kind: sel.type === 'furniture' ? (it as FurnitureItem).kind : undefined, locked: it.locked },
          sel.type
        )
      ) {
        blocked += 1;
        continue;
      }
      starts.push({ type: sel.type, id: sel.id, x: it.x, z: it.z });
    }
    if (starts.length === 0) {
      if (blocked > 0) setNotice('Élément verrouillé (calque ou cadenas) : déplacement impossible');
      return;
    }
    const delta = clampGroupDelta(starts, dx, dz);
    if (delta.dx === 0 && delta.dz === 0) return;
    const nextFurn = new Map<string, { x: number; z: number }>();
    const nextFree = new Map<string, { x: number; z: number }>();
    for (const s of starts) {
      const pos = { x: round2(s.x + delta.dx), z: round2(s.z + delta.dz) };
      if (s.type === 'furniture') nextFurn.set(s.id, pos);
      else nextFree.set(s.id, pos);
    }
    if (nextFurn.size > 0) {
      replaceFurniture(
        furnRef.current.map((it) => {
          const pos = nextFurn.get(it.id);
          return pos ? { ...it, x: pos.x, z: pos.z } : it;
        })
      );
    }
    if (nextFree.size > 0) {
      replaceFree(
        freeRef.current.map((it) => {
          const pos = nextFree.get(it.id);
          return pos ? { ...it, x: pos.x, z: pos.z } : it;
        })
      );
    }
    commit();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (calibActive) {
          setCalibActive(false);
          setCalibPoints([]);
          setNotice('Calage annulé');
          return;
        }
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        typeof target.closest === 'function' &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      const hasSel =
        selected.length > 0 || !!selectedAnnexId || !!selectedZoneId || !!selectedSafetyId;
      if (!hasSel) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selected.length > 0) removeSelected();
        else if (selectedZoneId) deleteZone(selectedZoneId);
        else if (selectedSafetyId) deleteSafety(selectedSafetyId);
        return;
      }
      const step = e.shiftKey ? 0.5 : 0.1;
      const nudge = (dx: number, dz: number) => {
        if (selected.length > 0) nudgeSelected(dx, dz);
        else if (selectedAnnexId) nudgeAnnex(dx, dz);
        else if (selectedZoneId) nudgeZone(selectedZoneId, dx, dz);
        else if (selectedSafetyId) nudgeSafety(selectedSafetyId, dx, dz);
      };
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudge(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudge(step, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudge(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudge(0, step);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, selectedAnnexId, selectedZoneId, selectedSafetyId, calibActive, onClose, bounds]);

  const createGrid = () => {
    const preset = GRID_PRESETS.find((p) => p.id === gridPreset) ?? GRID_PRESETS[0];
    const spec = FURNITURE_SPECS[preset.kind];
    if (!spec) return;
    const nCols = clamp(Math.round(cols), 1, 12);
    const nRows = clamp(Math.round(rows), 1, 12);
    const n = nCols * nRows;
    if (n > 120) {
      setNotice('Réduisez le nombre d’éléments (120 maximum).');
      return;
    }
    const template = {
      ...createFurnitureItem(preset.kind, 'tmp'),
      ...(preset.overrides ?? {})
    };
    if (preset.kind === 'table') {
      template.tableShape = gridTableShape;
      template.chairs = gridChairs;
      if (gridTableShape === 'round') {
        const side = Math.max(template.width, template.depth);
        template.width = side;
        template.depth = side;
      }
    }
    const gx = Math.max(0.2, gapX);
    const gz = Math.max(0.2, gapZ);
    const totalW = (nCols - 1) * gx + template.width;
    const totalD = (nRows - 1) * gz + template.depth;
    const targetAnnex =
      gridSpaceId !== 'main'
        ? annexRef.current.find((a) => a.id === gridSpaceId) ?? null
        : null;
    const targetRv = targetAnnex ? resolveAnnex(targetAnnex) : rv;
    const targetBounds = targetAnnex ? getAnnexBounds(targetAnnex) : mainBounds;
    const targetCx = targetAnnex ? targetAnnex.x : mainCx;
    const targetCz = targetAnnex ? targetAnnex.z : mainCz;
    const targetName = targetAnnex ? targetAnnex.name || 'Espace secondaire' : 'la pièce principale';
    const roomW = targetBounds.maxX - targetBounds.minX;
    const roomD = targetBounds.maxZ - targetBounds.minZ;
    const maxW = (targetRv.shape === 'circle' ? targetRv.radius * 2 : roomW) - 0.5;
    const maxD = (targetRv.shape === 'circle' ? targetRv.radius * 2 : roomD) - 0.5;
    if (totalW > maxW || totalD > maxD) {
      setNotice(
        `La grille dépasse ${targetName === 'la pièce principale' ? 'l’espace' : `« ${targetName} »`} : agrandissez le local dans Espace ou réduisez l’écart.`
      );
      return;
    }
    const startX = centerGrid
      ? targetCx - totalW / 2 + template.width / 2
      : targetBounds.minX + 0.8 + template.width / 2;
    const startZ = centerGrid
      ? targetCz - totalD / 2 + template.depth / 2
      : targetBounds.minZ + 0.8 + template.depth / 2;
    const rot = (normDeg(gridDeg) * Math.PI) / 180;
    const created: FurnitureItem[] = [];
    for (let r = 0; r < nRows; r += 1) {
      for (let c = 0; c < nCols; c += 1) {
        const item = {
          ...createFurnitureItem(preset.kind, makeId('fur'), 0, 0, rot),
          ...(preset.overrides ?? {}),
          ...(preset.kind === 'table'
            ? {
                tableShape: gridTableShape,
                chairs: gridChairs,
                ...(gridTableShape === 'round'
                  ? {
                      width: Math.max(template.width, template.depth),
                      depth: Math.max(template.width, template.depth)
                    }
                  : {})
              }
            : {})
        };
        let x = startX + c * gx;
        let z = startZ + r * gz;
        const halfW = item.width / 2;
        const halfD = item.depth / 2;
        if (targetRv.shape === 'circle') {
          const maxR = Math.max(0.2, targetRv.radius - Math.max(halfW, halfD) - 0.1);
          const dx0 = x - targetCx;
          const dz0 = z - targetCz;
          const d0 = Math.hypot(dx0, dz0);
          if (d0 > maxR && d0 > 0.001) {
            x = targetCx + (dx0 / d0) * maxR;
            z = targetCz + (dz0 / d0) * maxR;
          }
        } else {
          x = clamp(
            x,
            targetBounds.minX + halfW + 0.05,
            targetBounds.maxX - halfW - 0.05
          );
          z = clamp(
            z,
            targetBounds.minZ + halfD + 0.05,
            targetBounds.maxZ - halfD - 0.05
          );
        }
        created.push({ ...brandNewFurniture(project, item), x: round2(x), z: round2(z) });
      }
    }
    replaceFurniture([...furnRef.current, ...created]);
    commit();
    setSelected([]);
    setNotice(
      `${created.length} élément${created.length > 1 ? 's' : ''} ajouté${
        created.length > 1 ? 's' : ''
      } en grille ${nCols} × ${nRows} dans ${
        targetAnnex ? `« ${targetName} »` : 'la pièce principale'
      }`
    );
  };

  const renderRoomShape = (fill: string, stroke: string, sw: number) => {
    if (rv.shape === 'circle') {
      const [cx, cy] = geom.map(mainCx, mainCz);
      return (
        <circle
          cx={cx}
          cy={cy}
          r={rv.radius * geom.scale}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    }
    if (rv.shape === 'polygon' && rv.polygonPoints) {
      return (
        <polygon
          points={rv.polygonPoints.map((p) => geom.map(p.x, p.z).join(',')).join(' ')}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
          strokeLinejoin="round"
        />
      );
    }
    const [x1, y1] = geom.map(mainBounds.minX, mainBounds.minZ);
    const [x2, y2] = geom.map(mainBounds.maxX, mainBounds.maxZ);
    return (
      <rect
        x={Math.min(x1, x2)}
        y={Math.min(y1, y2)}
        width={Math.abs(x2 - x1)}
        height={Math.abs(y2 - y1)}
        fill={fill}
        stroke={stroke}
        strokeWidth={sw}
      />
    );
  };

  const renderWallPanels = () => {
    if (!project.runs || project.runs.length === 0) return null;
    const placed = project.runs.flatMap((run) => {
      try {
        return layoutRun(rv, run).placed;
      } catch {
        return [];
      }
    });
    if (placed.length === 0) return null;
    return (
      <g aria-label="Panneaux muraux">
        {placed.map((pl) => {
          const [cx, cy] = geom.map(pl.x, pl.z);
          let tx = 1;
          let tz = 0;
          try {
            const fr = getWallFrame(rv, pl.wall);
            tx = fr.tangent[0];
            tz = fr.tangent[1];
          } catch {
            /* direction par défaut */
          }
          const len = Math.hypot(tx, tz) || 1;
          tx /= len;
          tz /= len;
          const half = (pl.width / 2) * geom.scale;
          return (
            <line
              key={pl.panel.id}
              x1={cx - tx * half}
              y1={cy - tz * half}
              x2={cx + tx * half}
              y2={cy + tz * half}
              stroke="rgba(255, 195, 0, .78)"
              strokeWidth={7}
              strokeLinecap="butt"
            />
          );
        })}
      </g>
    );
  };

  const renderDoors = () => {
    if (!rv.doors || rv.doors.length === 0) return null;
    return (
      <g aria-label="Entrées">
        {rv.doors.map((door, i) => {
          const world = getDoorWorld(rv, door);
          const dp = getDoorPlacement(rv, door);
          const [cx, cy] = geom.map(world.x, world.z);
          // Axe du mur : perpendiculaire à la direction sortante.
          const tx = -world.outward[1];
          const tz = world.outward[0];
          const half = (dp.width / 2) * geom.scale;
          const x1 = cx - tx * half;
          const y1 = cy - tz * half;
          const x2 = cx + tx * half;
          const y2 = cy + tz * half;
          const lx = cx + world.outward[0] * 20;
          const ly = cy + world.outward[1] * 20;
          return (
            <g key={`door-${i}`}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#ffc300"
                strokeWidth={5}
                strokeLinecap="round"
              />
              <text
                x={lx}
                y={ly}
                fill="#ffc300"
                fontSize={11}
                fontWeight={600}
                textAnchor="middle"
                dominantBaseline="middle"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                Entrée
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderAnnexes = () => {
    if (annexes.length === 0) return null;
    return (
      <g aria-label="Espaces secondaires">
        {annexes.map((annex) => {
          const arv = resolveAnnex(annex);
          const b = getAnnexBounds(annex);
          const label = annex.name || 'Espace';
          const isSel = selectedAnnexId === annex.id;
          const annexFill = isSel ? 'rgba(255, 195, 0, 0.12)' : 'rgba(255, 195, 0, 0.04)';
          const annexStroke = isSel ? '#ffc300' : 'rgba(244, 234, 218, 0.35)';
          const annexSw = isSel ? 2.4 : 1.6;
          if (arv.shape === 'circle') {
            const [cx, cy] = geom.map(annex.x, annex.z);
            return (
              <g
                key={annex.id}
                data-plan-annex={annex.id}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => beginAnnexMove(e, annex)}
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={arv.radius * geom.scale}
                  fill={annexFill}
                  stroke={annexStroke}
                  strokeWidth={annexSw}
                  strokeDasharray={isSel ? undefined : '6 5'}
                />
                <text
                  x={cx}
                  y={cy + arv.radius * geom.scale + 13}
                  textAnchor="middle"
                  className="p2d-annex-label"
                >
                  {label} · {Math.round(annex.area)} m²
                </text>
              </g>
            );
          }
          if (arv.shape === 'polygon' && arv.polygonPoints) {
            return (
              <g
                key={annex.id}
                data-plan-annex={annex.id}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => beginAnnexMove(e, annex)}
              >
                <polygon
                  points={arv.polygonPoints
                    .map((p) => geom.map(p.x + annex.x, p.z + annex.z).join(','))
                    .join(' ')}
                  fill={annexFill}
                  stroke={annexStroke}
                  strokeWidth={annexSw}
                  strokeDasharray={isSel ? undefined : '6 5'}
                />
                <text
                  x={geom.map(annex.x, annex.z)[0]}
                  y={geom.map(annex.x, annex.z)[1] + 3}
                  textAnchor="middle"
                  className="p2d-annex-label"
                >
                  {label}
                </text>
              </g>
            );
          }
          const [x1, y1] = geom.map(b.minX, b.minZ);
          const [x2, y2] = geom.map(b.maxX, b.maxZ);
          return (
            <g
              key={annex.id}
              data-plan-annex={annex.id}
              style={{ cursor: 'grab' }}
              onPointerDown={(e) => beginAnnexMove(e, annex)}
            >
              <rect
                x={Math.min(x1, x2)}
                y={Math.min(y1, y2)}
                width={Math.abs(x2 - x1)}
                height={Math.abs(y2 - y1)}
                fill={annexFill}
                stroke={annexStroke}
                strokeWidth={annexSw}
                strokeDasharray={isSel ? undefined : '6 5'}
              />
              <text
                x={(x1 + x2) / 2}
                y={(y1 + y2) / 2 + 3}
                textAnchor="middle"
                className="p2d-annex-label"
              >
                {label}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const svgItem = (item: FurnitureItem) => {
    const isSel = selectedSet.has(selectedKey('furniture', item.id));
    const [px, py] = geom.map(item.x, item.z);
    const w = Math.max(4, item.width * geom.scale);
    const d = Math.max(item.kind === 'sign' || item.kind === 'barrier' ? 3 : 2, item.depth * geom.scale);
    const rotDeg = (-item.rotation * 180) / Math.PI;
    const fill = isSel ? 'rgba(255,195,0,.24)' : 'rgba(244,234,218,.11)';
    const stroke = isSel ? '#ffc300' : 'rgba(244,234,218,.38)';
    const sw = isSel ? 2.4 : 1.4;
    let shape: React.ReactNode = null;
    const isRoundTable = item.kind === 'table' && (item.tableShape ?? 'rect') === 'round';
    const isOval = item.kind === 'table' && item.tableShape === 'oval';
    const isRoundCarpet = item.kind === 'carpet' && item.carpetShape === 'round';

    if (isRoundTable) {
      shape = <circle cx={0} cy={0} r={Math.max(4, w / 2)} fill={fill} stroke={stroke} strokeWidth={sw} />;
    } else if (isOval) {
      shape = (
        <ellipse cx={0} cy={0} rx={w / 2} ry={Math.max(4, d / 2)} fill={fill} stroke={stroke} strokeWidth={sw} />
      );
    } else if (isRoundCarpet) {
      shape = (
        <circle cx={0} cy={0} r={Math.max(4, Math.min(w, d) / 2)} fill="rgba(200,16,46,.18)" stroke={stroke} strokeWidth={sw} />
      );
    } else if (item.kind === 'star') {
      shape = (
        <rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={Math.max(4, d)}
          rx={Math.min(6, w / 4)}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    } else {
      shape = (
        <rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          rx={Math.min(10, Math.min(w, d) / 2)}
          fill={fill}
          stroke={stroke}
          strokeWidth={sw}
        />
      );
    }

    const label = itemShortLabel(item);
    const showLabel = isSel || item.kind !== 'table';

    return (
      <g
        key={item.id}
        data-plan-item="1"
        transform={`translate(${px} ${py}) rotate(${rotDeg})`}
        style={{ cursor: isSel ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => beginMove(e, 'furniture', item.id)}
      >
        <title>{label}</title>
        {shape}
        {item.kind === 'table' && (item.chairs ?? 0) > 0 && (
          <g pointerEvents="none" opacity={0.7}>
            {Array.from({ length: Math.min(12, item.chairs ?? 0) }, (_, i) => {
              const a = (i / Math.max(1, item.chairs ?? 0)) * Math.PI * 2 + Math.PI / 2;
              const rx = w / 2 + 0.28 * geom.scale;
              const ry = d / 2 + 0.28 * geom.scale;
              return (
                <circle
                  key={i}
                  cx={Math.cos(a) * rx}
                  cy={Math.sin(a) * ry}
                  r={Math.max(1.6, 0.15 * geom.scale)}
                  fill="rgba(244,234,218,.28)"
                />
              );
            })}
          </g>
        )}
        {showLabel && (
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={isSel ? 12 : 10}
            fontWeight={600}
            fill={isSel ? '#ffd45c' : 'rgba(243,234,220,.72)'}
            pointerEvents="none"
            style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.72)', strokeWidth: 3 }}
          >
            {label}
          </text>
        )}
      </g>
    );
  };

  const svgFreePanel = (item: FreePanelItem) => {
    const isSel = selectedSet.has(selectedKey('freePanel', item.id));
    const [px, py] = geom.map(item.x, item.z);
    const w = Math.max(8, item.width * geom.scale);
    const d = Math.max(4, item.depth * geom.scale);
    const rotDeg = (-item.rotation * 180) / Math.PI;
    return (
      <g
        key={item.id}
        data-plan-item="1"
        transform={`translate(${px} ${py}) rotate(${rotDeg})`}
        style={{ cursor: isSel ? 'grabbing' : 'grab' }}
        onPointerDown={(e) => beginMove(e, 'freePanel', item.id)}
      >
        <title>{item.label || 'Panneau libre'}</title>
        <rect
          x={-w / 2}
          y={-d / 2}
          width={w}
          height={d}
          rx={2}
          fill={isSel ? 'rgba(255,195,0,.3)' : 'rgba(255,195,0,.16)'}
          stroke={isSel ? '#ffc300' : 'rgba(255,195,0,.55)'}
          strokeWidth={isSel ? 2.4 : 1.4}
        />
        {w > 70 && (
          <text
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={10}
            fontWeight={600}
            fill="rgba(255,222,150,.85)"
            pointerEvents="none"
            style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.72)', strokeWidth: 3 }}
          >
            {item.label || 'Panneau'}
          </text>
        )}
      </g>
    );
  };

  const renderBackground = () => {
    const bg = background;
    if (!bg || !bg.visible) return null;
    const [bx, by] = geom.map(bg.x, bg.z);
    const w = bg.width * geom.scale;
    const d = bg.height * geom.scale;
    return (
      <g aria-label="Fond de plan" pointerEvents="none">
        <image
          href={bg.dataUrl}
          x={bx - w / 2}
          y={by - d / 2}
          width={w}
          height={d}
          opacity={bg.opacity}
          preserveAspectRatio="none"
          transform={`rotate(${(-bg.rotation * 180) / Math.PI} ${bx} ${by})`}
        />
      </g>
    );
  };

  const renderZones = () => {
    if (zones.length === 0 || (!showZones && !selectedZoneId)) return null;
    return (
      <g aria-label="Zones">
        {zones.map((zone) => {
          const [cx, cy] = geom.map(zone.x, zone.z);
          const w = Math.max(8, zone.width * geom.scale);
          const d = Math.max(8, zone.depth * geom.scale);
          const isSel = selectedZoneId === zone.id;
          return (
            <g
              key={zone.id}
              data-plan-zone={zone.id}
              className="p2d-zone"
              style={{ cursor: isSel ? 'grabbing' : 'grab' }}
              onPointerDown={(e) => beginZoneMove(e, zone)}
            >
              <title>{`${zone.name} · ${zone.width.toFixed(2).replace('.', ',')} × ${zone.depth
                .toFixed(2)
                .replace('.', ',')} m`}</title>
              <rect
                x={cx - w / 2}
                y={cy - d / 2}
                width={w}
                height={d}
                rx={6}
                fill={zone.color}
                fillOpacity={isSel ? 0.3 : 0.16}
                stroke={zone.color}
                strokeOpacity={isSel ? 1 : 0.75}
                strokeWidth={isSel ? 2.2 : 1.4}
                strokeDasharray={isSel ? undefined : '7 5'}
              />
              <text
                x={cx}
                y={cy - (w > 70 ? 4 : 0)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fontWeight={700}
                fill="rgba(250,242,230,.94)"
                pointerEvents="none"
                style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.78)', strokeWidth: 3 }}
              >
                {zone.name}
              </text>
              {w > 70 && (
                <text
                  x={cx}
                  y={cy + 11}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={10}
                  fill="rgba(250,242,230,.72)"
                  pointerEvents="none"
                  style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.78)', strokeWidth: 3 }}
                >
                  {zone.width.toFixed(1).replace('.', ',')} × {zone.depth.toFixed(1).replace('.', ',')}{' '}
                  m · {(zone.width * zone.depth).toFixed(1).replace('.', ',')} m²
                </text>
              )}
            </g>
          );
        })}
      </g>
    );
  };

  const renderSafety = () => {
    if (safety.length === 0) return null;
    return (
      <g aria-label="Sécurité">
        {safety.map((m) => {
          const meta = safetyKindMeta(m.kind);
          const [cx, cy] = geom.map(m.x, m.z);
          const isSel = selectedSafetyId === m.id;
          return (
            <g
              key={m.id}
              data-plan-safety={m.id}
              style={{ cursor: isSel ? 'grabbing' : 'grab' }}
              onPointerDown={(e) => beginSafetyMove(e, m)}
            >
              <title>{`${meta.label} : glisser pour déplacer`}</title>
              {isSel && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={17}
                  fill="none"
                  stroke="#ffc300"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={11}
                fill={meta.color}
                stroke={isSel ? '#ffc300' : 'rgba(15,11,9,.8)'}
                strokeWidth={isSel ? 2.4 : 1.6}
              />
              <text
                x={cx}
                y={cy + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={9.5}
                fontWeight={700}
                fill="#fff"
                pointerEvents="none"
              >
                {meta.short}
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const beginWaypointDrag = (e: React.PointerEvent, wpId: string) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY };
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 3) return;
      moved = true;
      const p = toWorld(ev as unknown as React.PointerEvent);
      const bx = clamp(p.x, mainBounds.minX + 0.2, mainBounds.maxX - 0.2);
      const bz = clamp(p.z, mainBounds.minZ + 0.2, mainBounds.maxZ - 0.2);
      mutateProject((prev) => ({
        ...prev,
        tour: {
          ...(prev.tour ?? { eyeHeight: 1.6, speed: 0.6, waypoints: [] }),
          waypoints: (prev.tour?.waypoints ?? []).map((w) =>
            w.id === wpId ? { ...w, x: round2(bx), z: round2(bz) } : w
          )
        }
      }));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) setNotice('Étape déplacée.');
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const renderFlow = () => {
    const wps = project.tour?.waypoints ?? [];
    if (!showFlow || wps.length === 0) return null;
    const pts = wps.map((w) => geom.map(w.x, w.z));
    return (
      <g aria-label="Flux de visite">
        {pts.slice(0, -1).map((a, i) => {
          const b = pts[i + 1];
          const mx = (a[0] + b[0]) / 2;
          const my = (a[1] + b[1]) / 2;
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          const head = 11;
          return (
            <g key={`flow-${wps[i].id}`}>
              <line
                x1={a[0]}
                y1={a[1]}
                x2={b[0]}
                y2={b[1]}
                stroke="#ffc300"
                strokeWidth={2}
                strokeDasharray="8 6"
                opacity={0.85}
              />
              <line
                x1={mx}
                y1={my}
                x2={mx - Math.cos(ang - 0.5) * head}
                y2={my - Math.sin(ang - 0.5) * head}
                stroke="#ffc300"
                strokeWidth={2}
                opacity={0.95}
              />
              <line
                x1={mx}
                y1={my}
                x2={mx - Math.cos(ang + 0.5) * head}
                y2={my - Math.sin(ang + 0.5) * head}
                stroke="#ffc300"
                strokeWidth={2}
                opacity={0.95}
              />
            </g>
          );
        })}
        {wps.map((wp, i) => {
          const [cx, cy] = geom.map(wp.x, wp.z);
          return (
            <g
              key={wp.id}
              onPointerDown={(e) => beginWaypointDrag(e, wp.id)}
              style={{ cursor: 'grab' }}
            >
              <circle cx={cx} cy={cy} r={10} fill="#1c150e" stroke="#ffc300" strokeWidth={1.8} />
              <text
                x={cx}
                y={cy + 0.5}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={10}
                fontWeight={700}
                fill="#ffd45c"
              >
                {i + 1}
              </text>
              {wp.pauseMs > 0 && <circle cx={cx + 8} cy={cy - 8} r={3.2} fill="#ffc300" />}
            </g>
          );
        })}
      </g>
    );
  };

  const renderDims = () => {
    if (!showDims) return null;
    if (rv.shape === 'circle') {
      const [cx, cy] = geom.map(mainCx, mainBounds.minZ);
      return (
        <g aria-label="Cotes" pointerEvents="none">
          <text
            x={cx}
            y={cy - 26}
            textAnchor="middle"
            fontSize={11.5}
            fontWeight={700}
            fill="#eed07a"
            style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.85)', strokeWidth: 4 }}
          >
            Périmètre {rv.perimeter.toFixed(2).replace('.', ',')} m
          </text>
        </g>
      );
    }
    const walls = getVenueWallIds(rv);
    return (
      <g aria-label="Cotes" pointerEvents="none">
        {walls.map((wall) => {
          let frame;
          try {
            frame = getWallFrame(rv, wall);
          } catch {
            return null;
          }
          const len = getWallLength(rv, wall);
          const a = geom.map(frame.origin[0], frame.origin[1]);
          const b = geom.map(
            frame.origin[0] + frame.tangent[0] * len,
            frame.origin[1] + frame.tangent[1] * len
          );
          const outX = -frame.inward[0];
          const outZ = -frame.inward[1];
          const off = 24;
          const ax = a[0] + outX * off;
          const ay = a[1] + outZ * off;
          const bx = b[0] + outX * off;
          const by = b[1] + outZ * off;
          let ang = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
          if (ang > 90) ang -= 180;
          if (ang < -90) ang += 180;
          const midX = (ax + bx) / 2 + outX * 13;
          const midY = (ay + by) / 2 + outZ * 13;
          const tick = 6;
          return (
            <g key={`dim-${wall}`}>
              <line x1={ax} y1={ay} x2={bx} y2={by} stroke="rgba(230,193,90,.55)" strokeWidth={1} />
              <line
                x1={ax - outX * tick}
                y1={ay - outZ * tick}
                x2={ax + outX * tick}
                y2={ay + outZ * tick}
                stroke="rgba(230,193,90,.85)"
                strokeWidth={1.3}
              />
              <line
                x1={bx - outX * tick}
                y1={by - outZ * tick}
                x2={bx + outX * tick}
                y2={by + outZ * tick}
                stroke="rgba(230,193,90,.85)"
                strokeWidth={1.3}
              />
              <text
                x={midX}
                y={midY}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={11.5}
                fontWeight={700}
                fill="#eed07a"
                transform={`rotate(${ang.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)})`}
                style={{ paintOrder: 'stroke', stroke: 'rgba(15,11,9,.85)', strokeWidth: 4 }}
              >
                {len.toFixed(2).replace('.', ',')} m
              </text>
            </g>
          );
        })}
      </g>
    );
  };

  const renderCalib = () => {
    if (calibPoints.length === 0) return null;
    const pts = calibPoints.map((pt) => geom.map(pt.x, pt.z));
    return (
      <g aria-label="Points de calage" pointerEvents="none">
        {pts.length === 2 && (
          <line
            x1={pts[0][0]}
            y1={pts[0][1]}
            x2={pts[1][0]}
            y2={pts[1][1]}
            stroke="#ffc300"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}
        {pts.map((pt, i) => (
          <g key={i}>
            <circle cx={pt[0]} cy={pt[1]} r={9} fill="#ffc300" stroke="#1c150e" strokeWidth={2} />
            <text
              x={pt[0]}
              y={pt[1] + 0.5}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={10}
              fontWeight={800}
              fill="#1c150e"
            >
              {i === 0 ? 'A' : 'B'}
            </text>
          </g>
        ))}
      </g>
    );
  };

  const renderHandle = () => {
    if (!selectedAny) return null;
    const [px, py] = geom.map(selectedAny.x, selectedAny.z);
    const half = Math.max(selectedAny.width, selectedAny.depth) / 2;
    const hd = half + 0.65;
    const hx = selectedAny.x - hd * Math.sin(selectedAny.rotation);
    const hz = selectedAny.z - hd * Math.cos(selectedAny.rotation);
    const [sx, sy] = geom.map(hx, hz);
    return (
      <g data-plan-handle="1">
        <line x1={px} y1={py} x2={sx} y2={sy} stroke="rgba(255,195,0,.6)" strokeWidth={1.5} strokeDasharray="4 4" pointerEvents="none" />
        <circle
          cx={sx}
          cy={sy}
          r={9}
          fill="#ffc300"
          stroke="#1c150e"
          strokeWidth={2.5}
          style={{ cursor: 'grab' }}
          onPointerDown={beginRotate}
        >
          <title>Pivoter : l’aimant aligne sur les axes et les éléments parallèles</title>
        </circle>
      </g>
    );
  };

  const selectedLabel = selectedFurn
    ? itemShortLabel(selectedFurn)
    : selectedFree
      ? selectedFree.label || 'Panneau libre'
      : '';
  const selectedRotDeg = selectedAny ? Math.round(normDeg((selectedAny.rotation * 180) / Math.PI)) : 0;
  const selectedZone = zones.find((z) => z.id === selectedZoneId) ?? null;
  const selectedSafety = safety.find((s) => s.id === selectedSafetyId) ?? null;
  const deferredFurniture = useDeferredValue(visibleFurniture);
  const deferredFree = useDeferredValue(visibleFreePanels);
  const metrics = useMemo(
    () =>
      computePlanMetrics({
        rv,
        annexes: annexesLocal,
        furniture: deferredFurniture,
        freePanels: deferredFree,
        zones,
        standingM2PerPerson: standingRatio
      }),
    [rv, annexesLocal, deferredFurniture, deferredFree, zones, standingRatio]
  );
  const safetyChecks = useMemo(() => runSafetyChecks({ rv, safety, metrics }), [rv, safety, metrics]);
  const checksSummary = safetySummary(safetyChecks);
  const selectedAlignBoxes = useMemo<AlignBox[]>(() => {
    const out: AlignBox[] = [];
    for (const s of selected) {
      const it =
        s.type === 'furniture'
          ? furniture.find((f) => f.id === s.id)
          : freePanels.find((f) => f.id === s.id);
      if (it) out.push({ id: it.id, x: it.x, z: it.z, width: it.width, depth: it.depth });
    }
    return out;
  }, [selected, furniture, freePanels]);
  const alignSelection2D = (axis: 'x' | 'z', mode: AlignMode) => {
    applyAxisUpdates(
      axis === 'x' ? alignBoxesX(selectedAlignBoxes, mode) : alignBoxesZ(selectedAlignBoxes, mode),
      axis
    );
    setNotice('Sélection alignée');
  };
  const distributeSelection2D = (axis: 'x' | 'z') => {
    applyAxisUpdates(distributeBoxes(selectedAlignBoxes, axis), axis);
    setNotice('Éléments répartis également');
  };
  const waypoints = project.tour?.waypoints ?? [];
  const flowCross = flowCrossings(
    waypoints,
    [
      ...visibleFurniture.map((f) => ({ id: f.id, x: f.x, z: f.z, width: f.width, depth: f.depth })),
      ...visibleFreePanels.map((p) => ({ id: p.id, x: p.x, z: p.z, width: p.width, depth: p.depth }))
    ]
  );
  const flowLength = waypoints
    .slice(0, -1)
    .reduce((sum, wp, i) => sum + Math.hypot(waypoints[i + 1].x - wp.x, waypoints[i + 1].z - wp.z), 0);
  const fmtM = (v: number) => `${v.toFixed(2).replace('.', ',')} m`;
  const fmtM2 = (v: number) => `${v.toFixed(1).replace('.', ',')} m²`;

  const gridCount = clamp(Math.round(cols), 1, 12) * clamp(Math.round(rows), 1, 12);
  const cellPx = Math.max(8, gridStep * geom.scale);
  const [gx0, gy0] = geom.map(0, 0);
  const gridOffX = gx0 % cellPx;
  const gridOffY = gy0 % cellPx;

  const sortedFurniture = useMemo(() => {
    const copy = [...visibleFurniture];
    copy.sort((a, b) => {
      const as = selectedSet.has(`furniture:${a.id}`) ? 1 : 0;
      const bs = selectedSet.has(`furniture:${b.id}`) ? 1 : 0;
      return as - bs;
    });
    return copy;
  }, [visibleFurniture, selectedSet]);

  return (
    <div
      ref={dialogRef}
      className="p2d-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Plan 2D de l’espace"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="p2d-card">
        <header className="p2d-head">
          <div className="p2d-title">
            <span className="mz-eyebrow">Aménager</span>
            <h2>Plan 2D</h2>
            <p>
              Glissez les éléments au sol. L’aimant aligne sur les axes, les murs et les centres ;
              la poignée ronde aligne les angles parallèles. Cotes, zones, sécurité, flux, fond de
              plan et export se règlent dans le volet de droite.
            </p>
          </div>
          <button type="button" className="mz-icon-btn" onClick={onClose} aria-label="Fermer le plan 2D">
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="p2d-toolbar">
          <button
            type="button"
            className={`p2d-toggle${magnet ? ' is-on' : ''}`}
            aria-pressed={magnet}
            onClick={() => setMagnet((v) => !v)}
            title="Aimant : axes, murs, centres et angles parallèles"
          >
            <Magnet aria-hidden="true" />
            Aimant
          </button>
          <button
            type="button"
            className={`p2d-toggle${showGrid ? ' is-on' : ''}`}
            aria-pressed={showGrid}
            onClick={() => setShowGrid((v) => !v)}
          >
            <Grid3X3 aria-hidden="true" />
            Grille
          </button>
          <label className="p2d-grid-select">
            <span>Pas</span>
            <select
              value={gridStep}
              onChange={(e) => setGridStep(Number(e.target.value))}
              aria-label="Pas de la grille"
            >
              <option value={0}>Libre</option>
              <option value={0.1}>10 cm</option>
              <option value={0.25}>25 cm</option>
              <option value={0.5}>50 cm</option>
              <option value={1}>1 m</option>
            </select>
          </label>
          <label className="p2d-grid-select p2d-unit-select">
            <span>Unité</span>
            <select
              value={dimUnit}
              onChange={(e) => {
                const next = e.target.value as DimUnit;
                setDimUnit(next);
                saveDimUnit(next);
              }}
              aria-label="Unité des cotes"
            >
              {DIM_UNITS.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
          <span className="p2d-display-desktop">
          <button
            type="button"
            className={`p2d-toggle${showDims ? ' is-on' : ''}`}
            aria-pressed={showDims}
            onClick={() => setShowDims((v) => !v)}
            title="Cotes : longueurs des murs affichées autour du plan"
          >
            <Ruler aria-hidden="true" />
            Cotes
          </button>
          <button
            type="button"
            className={`p2d-toggle${showFlow ? ' is-on' : ''}`}
            aria-pressed={showFlow}
            onClick={() => setShowFlow((v) => !v)}
            title="Flux de visite : étapes du parcours numérotées et fléchées"
          >
            <Route aria-hidden="true" />
            Flux
          </button>
          <button
            type="button"
            className={`p2d-toggle${showZones ? ' is-on' : ''}`}
            aria-pressed={showZones}
            onClick={() => setShowZones((v) => !v)}
            title="Zones nommées : accueil, bar, scène, réserve…"
          >
            <Layers aria-hidden="true" />
            Zones
          </button>
          </span>
          <details className="p2d-display-mobile">
            <summary>Affichage</summary>
            <div className="p2d-display-menu">
          <button
            type="button"
            className={`p2d-toggle${showDims ? ' is-on' : ''}`}
            aria-pressed={showDims}
            onClick={() => setShowDims((v) => !v)}
            title="Cotes : longueurs des murs affichées autour du plan"
          >
            <Ruler aria-hidden="true" />
            Cotes
          </button>
          <button
            type="button"
            className={`p2d-toggle${showFlow ? ' is-on' : ''}`}
            aria-pressed={showFlow}
            onClick={() => setShowFlow((v) => !v)}
            title="Flux de visite : étapes du parcours numérotées et fléchées"
          >
            <Route aria-hidden="true" />
            Flux
          </button>
          <button
            type="button"
            className={`p2d-toggle${showZones ? ' is-on' : ''}`}
            aria-pressed={showZones}
            onClick={() => setShowZones((v) => !v)}
            title="Zones nommées : accueil, bar, scène, réserve…"
          >
            <Layers aria-hidden="true" />
            Zones
          </button>
            </div>
          </details>
          <button
            type="button"
            className={`p2d-toggle${pasteArm ? ' is-on' : ''}`}
            aria-pressed={pasteArm}
            disabled={!sceneClip}
            onClick={() => {
              setPasteArm((v) => !v);
              if (!pasteArm) setNotice('Cliquez sur le plan pour coller la scène copiée à cet endroit.');
              else setNotice('');
            }}
            title="Coller la scène copiée à l’emplacement cliqué sur le plan"
          >
            Coller la scène{sceneClip ? ` (${sceneClip.items.length})` : ''}
          </button>
          <span className="p2d-meta">
            {furniture.length} meuble{furniture.length > 1 ? 's' : ''} · {freePanels.length} panneau
            {freePanels.length > 1 ? 'x' : ''} libre{freePanels.length > 1 ? 's' : ''}
          </span>
          {notice && <span className="p2d-notice">{notice}</span>}
          <div className="p2d-zoom" role="group" aria-label="Zoom du plan">
            <button
              type="button"
              onClick={() => zoomAtCenter(1 / 1.2)}
              title="Zoom arrière"
              aria-label="Zoom arrière"
              disabled={view.zoom <= ZOOM_MIN + 0.001}
            >
              −
            </button>
            <button
              type="button"
              className="p2d-zoom-value"
              onClick={() => setView({ zoom: 1, panX: 0, panY: 0 })}
              title="Réinitialiser le zoom et recentrer le plan"
              aria-label="Réinitialiser le zoom du plan"
            >
              {Math.round(view.zoom * 100)} %
            </button>
            <button
              type="button"
              onClick={() => zoomAtCenter(1.2)}
              title="Zoom avant"
              aria-label="Zoom avant"
              disabled={view.zoom >= ZOOM_MAX - 0.001}
            >
              +
            </button>
          </div>
        </div>

        <div className="p2d-body">
          <div className="p2d-canvas-wrap">
            <div className="p2d-canvas">
              <svg
                ref={svgRef}
                className={`p2d-svg${calibActive ? ' is-calibrating' : ''}`}
                viewBox={`0 0 ${W} ${H}`}
                role="img"
                aria-label={`Plan 2D de ${project.name}, ${furniture.length} meubles`}
                onContextMenu={(e) => e.preventDefault()}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerDown={beginMarquee}
              >
                <defs>
                  <clipPath id={clipId}>{renderRoomShape('none', 'none', 0)}</clipPath>
                  {showGrid && gridStep > 0 && (
                    <pattern
                      id={gridId}
                      width={cellPx}
                      height={cellPx}
                      patternUnits="userSpaceOnUse"
                      patternTransform={`translate(${gridOffX} ${gridOffY})`}
                    >
                      <path
                        d={`M ${cellPx} 0 L 0 0 0 ${cellPx}`}
                        fill="none"
                        stroke="rgba(244,234,218,.09)"
                        strokeWidth="1"
                      />
                    </pattern>
                  )}
                </defs>

                <g
                  className="p2d-vp"
                  transform={`translate(${view.panX} ${view.panY}) scale(${view.zoom})`}
                >
                <g clipPath={`url(#${clipId})`}>
                  {renderRoomShape('rgba(255,195,0,.035)', 'none', 0)}
                  {showGrid && gridStep > 0 && (
                    <rect x={0} y={0} width={W} height={H} fill={`url(#${gridId})`} />
                  )}
                </g>
                {renderBackground()}
                {renderRoomShape('none', 'rgba(200,180,140,.62)', 2)}
                {renderWallPanels()}
                {renderDoors()}
                {renderAnnexes()}
                {renderZones()}

                {visibleFreePanels.map(svgFreePanel)}
                {sortedFurniture.map(svgItem)}
                {renderFlow()}
                {renderSafety()}
                {renderDims()}
                {renderCalib()}
                {renderHandle()}
                {marquee && (() => {
                  const [mx1, my1] = geom.map(
                    Math.min(marquee.x0, marquee.x1),
                    Math.min(marquee.z0, marquee.z1)
                  );
                  const [mx2, my2] = geom.map(
                    Math.max(marquee.x0, marquee.x1),
                    Math.max(marquee.z0, marquee.z1)
                  );
                  return (
                    <rect
                      className="p2d-marquee"
                      x={Math.min(mx1, mx2)}
                      y={Math.min(my1, my2)}
                      width={Math.abs(mx2 - mx1)}
                      height={Math.abs(my2 - my1)}
                    />
                  );
                })()}

                {guides.x !== undefined && (
                  <line
                    x1={geom.map(guides.x, 0)[0]}
                    y1={12}
                    x2={geom.map(guides.x, 0)[0]}
                    y2={H - 12}
                    stroke="#ffc300"
                    strokeWidth={1.5}
                    strokeDasharray="6 5"
                    pointerEvents="none"
                  />
                )}
                {guides.z !== undefined && (
                  <line
                    x1={12}
                    y1={geom.map(0, guides.z)[1]}
                    x2={W - 12}
                    y2={geom.map(0, guides.z)[1]}
                    stroke="#ffc300"
                    strokeWidth={1.5}
                    strokeDasharray="6 5"
                    pointerEvents="none"
                  />
                )}
                </g>
              </svg>
            </div>
            <p className="p2d-footnote">
              Cliquez un élément pour le régler. Maj + clic ou Ctrl + clic pour en sélectionner
              plusieurs. Flèches : déplacer de 0,10 m (Maj : 0,50 m). Suppr : retirer. Molette :
              zoomer ; clic droit ou molette du milieu glissé : déplacer le plan ; clic sur le
              pourcentage : recentrer. Les repères or apparaissent quand l’aimant trouve un
              alignement. Une zone ou un repère de sécurité se glisse directement dans le plan.
            </p>
          </div>

          <aside className="p2d-side">
            {selectedZone ? (
              <section className="p2d-section" aria-label="Zone sélectionnée">
                <span className="mz-eyebrow">Zone sélectionnée</span>
                <div className="p2d-sel-head">
                  <strong>{selectedZone.name}</strong>
                  <button
                    type="button"
                    className="p2d-danger"
                    onClick={() => deleteZone(selectedZone.id)}
                    title="Retirer cette zone"
                    aria-label={`Retirer la zone ${selectedZone.name}`}
                  >
                    <Trash2 aria-hidden="true" />
                    Retirer
                  </button>
                </div>
                <label className="p2d-field">
                  <span>Nom de la zone</span>
                  <input
                    type="text"
                    className="p2d-text-input"
                    maxLength={40}
                    value={selectedZone.name}
                    onChange={(e) =>
                      updateZone(selectedZone.id, { name: e.target.value.slice(0, 40) })
                    }
                  />
                </label>
                <div className="p2d-field-row">
                  <label className="p2d-num">
                    <span>Largeur</span>
                    <input
                      type="number"
                      min={0.5}
                      max={60}
                      step={0.1}
                      value={round2(selectedZone.width)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) {
                          const maxW = mainBounds.maxX - mainBounds.minX;
                          updateZone(selectedZone.id, { width: round2(clamp(v, 0.5, maxW)) });
                        }
                      }}
                    />
                    <em>m</em>
                  </label>
                  <label className="p2d-num">
                    <span>Profondeur</span>
                    <input
                      type="number"
                      min={0.5}
                      max={60}
                      step={0.1}
                      value={round2(selectedZone.depth)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) {
                          const maxD = mainBounds.maxZ - mainBounds.minZ;
                          updateZone(selectedZone.id, { depth: round2(clamp(v, 0.5, maxD)) });
                        }
                      }}
                    />
                    <em>m</em>
                  </label>
                  <div className="p2d-num">
                    <span>Surface</span>
                    <strong className="p2d-readout">
                      {fmtM2(selectedZone.width * selectedZone.depth)}
                    </strong>
                  </div>
                </div>
                <div>
                  <span className="p2d-optlabel">Couleur</span>
                  <div className="p2d-swatches" role="group" aria-label="Couleur de la zone">
                    {ZONE_COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-label={`Couleur ${color}`}
                        aria-pressed={selectedZone.color === color}
                        className={`p2d-swatch${selectedZone.color === color ? ' is-on' : ''}`}
                        style={{ background: color }}
                        onClick={() => updateZone(selectedZone.id, { color })}
                      />
                    ))}
                  </div>
                </div>
                <p className="p2d-help">
                  Glissez la zone dans le plan pour la déplacer (aimantée à la grille). Flèches :
                  0,10 m, Maj : 0,50 m. Suppr la retire.
                </p>
              </section>
            ) : selectedSafety ? (
              <section className="p2d-section" aria-label="Équipement de sécurité sélectionné">
                <span className="mz-eyebrow">Équipement de sécurité</span>
                <div className="p2d-sel-head">
                  <strong>{safetyKindMeta(selectedSafety.kind).label}</strong>
                  <button
                    type="button"
                    className="p2d-danger"
                    onClick={() => deleteSafety(selectedSafety.id)}
                    title="Retirer ce repère"
                    aria-label={`Retirer ${safetyKindMeta(selectedSafety.kind).label}`}
                  >
                    <Trash2 aria-hidden="true" />
                    Retirer
                  </button>
                </div>
                <div className="p2d-seg" role="group" aria-label="Type d’équipement de sécurité">
                  {SAFETY_KINDS.map((meta) => (
                    <button
                      key={meta.kind}
                      type="button"
                      className={`p2d-chip${selectedSafety.kind === meta.kind ? ' is-on' : ''}`}
                      aria-pressed={selectedSafety.kind === meta.kind}
                      onClick={() => updateSafety(selectedSafety.id, { kind: meta.kind })}
                    >
                      {meta.label}
                    </button>
                  ))}
                </div>
                <p className="p2d-help">Glissez le repère dans le plan pour le placer (grille 0,25 m).</p>
              </section>
            ) : selectedAnnex && selected.length === 0 ? (
              <section className="p2d-section">
                <span className="mz-eyebrow">Espace sélectionné</span>
                <div className="p2d-sel-head">
                  <strong>{selectedAnnex.name || 'Espace secondaire'}</strong>
                </div>
                <div className="p2d-field-row">
                  <label className="p2d-num">
                    <span>X</span>
                    <input
                      type="number"
                      step={0.1}
                      value={round2(selectedAnnex.x)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) updateSelectedAnnex({ x: round2(v) });
                      }}
                    />
                    <em>m</em>
                  </label>
                  <label className="p2d-num">
                    <span>Z</span>
                    <input
                      type="number"
                      step={0.1}
                      value={round2(selectedAnnex.z)}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        if (Number.isFinite(v)) updateSelectedAnnex({ z: round2(v) });
                      }}
                    />
                    <em>m</em>
                  </label>
                </div>
                <p className="p2d-help">
                  Glissez l’espace dans le plan ou utilisez les flèches (0,10 m par appui, Maj :
                  0,50 m). Il sert aussi d’espace cible pour la grille ci-dessous.
                </p>
                <button
                  type="button"
                  className="p2d-chip is-on"
                  onClick={() => {
                    setGridSpaceId(selectedAnnex.id);
                    onActiveSpaceChange?.(selectedAnnex.id);
                  }}
                >
                  {gridSpaceId === selectedAnnex.id
                    ? 'Espace cible de la grille'
                    : 'Générer la grille dans cet espace'}
                </button>
              </section>
            ) : (
            <section className="p2d-section">
              <span className="mz-eyebrow">
                {selected.length > 1 ? 'Éléments sélectionnés' : 'Élément sélectionné'}
              </span>
              {selected.length === 0 ? (
                <p className="p2d-empty">
                  Aucun élément sélectionné. Touchez un meuble ou un panneau libre dans le plan.
                  Maj + clic ou Ctrl + clic pour en sélectionner plusieurs.
                </p>
              ) : selected.length > 1 ? (
                <>
                  <div className="p2d-sel-head">
                    <strong>{selected.length} éléments</strong>
                    <button
                      type="button"
                      className="p2d-danger"
                      onClick={removeSelected}
                      title={`Retirer les ${selected.length} éléments du plan`}
                      aria-label={`Retirer les ${selected.length} éléments sélectionnés`}
                    >
                      <Trash2 aria-hidden="true" />
                      Retirer
                    </button>
                  </div>
                  <p className="p2d-help">
                    Glissez l’un des éléments sélectionnés pour déplacer tout le groupe. Flèches :
                    0,10 m par appui, Maj + flèche : 0,50 m. Suppr ou Retour arrière retire la
                    sélection.
                  </p>
                  {multiTable && (
                    <div className="p2d-tableopts">
                      <div>
                        <span className="p2d-optlabel">Type de table · {selected.length} tables</span>
                        <div className="p2d-seg" role="group" aria-label="Type des tables sélectionnées">
                          {(
                            [
                              { id: 'rect', label: 'Rectangle' },
                              { id: 'round', label: 'Ronde' },
                              { id: 'oval', label: 'Ovale' }
                            ] as Array<{ id: TableShape; label: string }>
                          ).map((opt) => {
                            const active = (multiTable.tableShape ?? 'rect') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                className={`p2d-chip${active ? ' is-on' : ''}`}
                                onClick={() =>
                                  patchSelectedTables(
                                    opt.id === 'round'
                                      ? {
                                          tableShape: opt.id,
                                          depth: Math.max(multiTable.width, multiTable.depth)
                                        }
                                      : { tableShape: opt.id }
                                  )
                                }
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="p2d-stepper-row">
                        <span className="p2d-optlabel">Chaises par table</span>
                        <div className="p2d-stepper" role="group" aria-label="Chaises des tables sélectionnées">
                          <button
                            type="button"
                            aria-label="Retirer une chaise à chaque table"
                            disabled={(multiTable.chairs ?? 0) <= 0}
                            onClick={() =>
                              patchSelectedTables({
                                chairs: Math.max(0, (multiTable.chairs ?? 0) - 1)
                              })
                            }
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <strong aria-live="polite">{Math.max(0, multiTable.chairs ?? 0)}</strong>
                          <button
                            type="button"
                            aria-label="Ajouter une chaise à chaque table"
                            disabled={(multiTable.chairs ?? 0) >= 12}
                            onClick={() =>
                              patchSelectedTables({
                                chairs: Math.min(12, (multiTable.chairs ?? 0) + 1)
                              })
                            }
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : selectedAny ? (
                <>
                  <div className="p2d-sel-head">
                    <strong>{selectedLabel}</strong>
                    <button
                      type="button"
                      className="p2d-danger"
                      onClick={removeSelected}
                      title="Retirer cet élément du plan"
                      aria-label={`Retirer ${selectedLabel}`}
                    >
                      <Trash2 aria-hidden="true" />
                      Retirer
                    </button>
                  </div>
                  <div className="p2d-field-row">
                    <label className="p2d-num">
                      <span>X</span>
                      <input
                        type="number"
                        step={0.05}
                        value={round2(selectedAny.x)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) updateSelected({ x: round2(v) });
                        }}
                      />
                      <em>m</em>
                    </label>
                    <label className="p2d-num">
                      <span>Z</span>
                      <input
                        type="number"
                        step={0.05}
                        value={round2(selectedAny.z)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) updateSelected({ z: round2(v) });
                        }}
                      />
                      <em>m</em>
                    </label>
                    <label className="p2d-num">
                      <span>Angle</span>
                      <input
                        type="number"
                        step={1}
                        value={selectedRotDeg}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) {
                            updateSelected({ rotation: (normDeg(v) * Math.PI) / 180 });
                          }
                        }}
                      />
                      <em>°</em>
                    </label>
                  </div>
                  <div className="p2d-angle-row">
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={() =>
                        updateSelected({
                          rotation: (normDeg(normDeg((selectedAny.rotation * 180) / Math.PI) - 15) * Math.PI) / 180
                        })
                      }
                    >
                      <RotateCw aria-hidden="true" style={{ transform: 'scaleX(-1)' }} />
                      − 15°
                    </button>
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={() =>
                        updateSelected({
                          rotation: (normDeg(normDeg((selectedAny.rotation * 180) / Math.PI) + 15) * Math.PI) / 180
                        })
                      }
                    >
                      <RotateCw aria-hidden="true" />
                      + 15°
                    </button>
                    <span className="p2d-dim">
                      {selectedAny.width.toFixed(2).replace('.', ',')} ×{' '}
                      {selectedAny.depth.toFixed(2).replace('.', ',')} m
                    </span>
                  </div>
                  {selectedFurn && selectedFurn.kind === 'table' && (
                    <div className="p2d-tableopts">
                      <div>
                        <span className="p2d-optlabel">Type de table</span>
                        <div className="p2d-seg" role="group" aria-label="Type de table">
                          {(
                            [
                              { id: 'rect', label: 'Rectangle' },
                              { id: 'round', label: 'Ronde' },
                              { id: 'oval', label: 'Ovale' }
                            ] as Array<{ id: TableShape; label: string }>
                          ).map((opt) => {
                            const active = (selectedFurn.tableShape ?? 'rect') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                className={`p2d-chip${active ? ' is-on' : ''}`}
                                onClick={() =>
                                  updateSelectedFurniture(
                                    opt.id === 'round'
                                      ? {
                                          tableShape: opt.id,
                                          depth: Math.max(selectedFurn.width, selectedFurn.depth)
                                        }
                                      : { tableShape: opt.id }
                                  )
                                }
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="p2d-stepper-row">
                        <span className="p2d-optlabel">Chaises autour</span>
                        <div className="p2d-stepper" role="group" aria-label="Nombre de chaises">
                          <button
                            type="button"
                            aria-label="Retirer une chaise"
                            disabled={(selectedFurn.chairs ?? 0) <= 0}
                            onClick={() =>
                              updateSelectedFurniture({
                                chairs: Math.max(0, (selectedFurn.chairs ?? 0) - 1)
                              })
                            }
                          >
                            <Minus aria-hidden="true" />
                          </button>
                          <strong aria-live="polite">{Math.max(0, selectedFurn.chairs ?? 0)}</strong>
                          <button
                            type="button"
                            aria-label="Ajouter une chaise"
                            disabled={(selectedFurn.chairs ?? 0) >= 12}
                            onClick={() =>
                              updateSelectedFurniture({
                                chairs: Math.min(12, (selectedFurn.chairs ?? 0) + 1)
                              })
                            }
                          >
                            <Plus aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </section>
            )}

            {selectedAlignBoxes.length >= 2 && (
              <section className="p2d-section" aria-label="Aligner et répartir la sélection">
                <span className="mz-eyebrow">Aligner et répartir</span>
                <p className="p2d-help">
                  Mêmes règles qu’en 3D : bord gauche, centre ou bord droit sur X ; avant, milieu
                  ou arrière sur Z ; répartition à intervalles égaux dès 3 éléments.
                </p>
                <div className="p2d-align-grid" role="group" aria-label="Aligner la sélection">
                  {(
                    [
                      ['x', 'start', 'Gauche', 'Aligner sur le bord gauche de la sélection (X min)', AlignHorizontalJustifyStart],
                      ['x', 'center', 'Centre', 'Centrer la sélection sur X', AlignHorizontalJustifyCenter],
                      ['x', 'end', 'Droite', 'Aligner sur le bord droit de la sélection (X max)', AlignHorizontalJustifyEnd],
                      ['z', 'start', 'Avant', 'Aligner sur le bord avant de la sélection (Z min)', AlignVerticalJustifyStart],
                      ['z', 'center', 'Milieu', 'Centrer la sélection sur Z', AlignVerticalJustifyCenter],
                      ['z', 'end', 'Arrière', 'Aligner sur le bord arrière de la sélection (Z max)', AlignVerticalJustifyEnd]
                    ] as Array<['x' | 'z', AlignMode, string, string, typeof AlignHorizontalJustifyStart]>
                  ).map(([axis, mode, label, title, Icon]) => (
                    <button
                      key={`${axis}-${mode}`}
                      type="button"
                      title={title}
                      onClick={() => alignSelection2D(axis, mode)}
                      className="p2d-chip p2d-align-btn"
                    >
                      <Icon aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
                {selectedAlignBoxes.length >= 3 && (
                  <div className="p2d-grid-actions">
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={() => distributeSelection2D('x')}
                      title="Répartir les éléments à intervalles égaux le long de X"
                    >
                      En largeur (X)
                    </button>
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={() => distributeSelection2D('z')}
                      title="Répartir les éléments à intervalles égaux le long de Z"
                    >
                      En profondeur (Z)
                    </button>
                  </div>
                )}
              </section>
            )}

            {selected.length > 0 && (
              <section className="p2d-section" aria-label="Répéter et symétrie">
                <span className="mz-eyebrow">Répéter la sélection</span>
                <p className="p2d-help">
                  L’élément d’origine reste en place ; les copies reprennent ses réglages.
                </p>
                <div className="p2d-field-row">
                  <label className="p2d-num">
                    <span>Copies</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={repeatCopies}
                      onChange={(e) =>
                        setRepeatCopies(clamp(Math.round(Number(e.target.value) || 1), 1, 24))
                      }
                    />
                  </label>
                  <label className="p2d-num">
                    <span>Pas X</span>
                    <input
                      type="number"
                      step={0.1}
                      value={repeatStepX}
                      onChange={(e) => setRepeatStepX(Number(e.target.value) || 0)}
                    />
                    <em>m</em>
                  </label>
                  <label className="p2d-num">
                    <span>Pas Z</span>
                    <input
                      type="number"
                      step={0.1}
                      value={repeatStepZ}
                      onChange={(e) => setRepeatStepZ(Number(e.target.value) || 0)}
                    />
                    <em>m</em>
                  </label>
                </div>
                <button type="button" className="p2d-chip p2d-wide-chip" onClick={repeatSelectionLinear}>
                  <Copy aria-hidden="true" />
                  Répéter en ligne
                </button>
                <div className="p2d-field-row">
                  <label className="p2d-num">
                    <span>En cercle</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={circleCopies}
                      onChange={(e) =>
                        setCircleCopies(clamp(Math.round(Number(e.target.value) || 1), 1, 24))
                      }
                    />
                  </label>
                  <label className="p2d-num">
                    <span>Rayon</span>
                    <input
                      type="number"
                      min={0.2}
                      step={0.1}
                      value={circleRadius}
                      onChange={(e) =>
                        setCircleRadius(clamp(Number(e.target.value) || 0.2, 0.2, 15))
                      }
                    />
                    <em>m</em>
                  </label>
                  <label className="p2d-num">
                    <span>Départ</span>
                    <input
                      type="number"
                      step={15}
                      value={circleStart}
                      onChange={(e) => setCircleStart(Number(e.target.value) || 0)}
                    />
                    <em>°</em>
                  </label>
                </div>
                <div className="p2d-field-row p2d-field-row--4">
                  <label className="p2d-field">
                    <span>Centre du cercle</span>
                    <select
                      value={circleCenter}
                      onChange={(e) => setCircleCenter(e.target.value as 'space' | 'selection')}
                      aria-label="Centre du cercle"
                    >
                      <option value="space">Centre de l’espace</option>
                      <option value="selection">Centre de la sélection</option>
                    </select>
                  </label>
                  <label className="p2d-field">
                    <span>Orientation</span>
                    <select
                      value={circleOrient}
                      onChange={(e) => setCircleOrient(e.target.value as 'keep' | 'center')}
                      aria-label="Orientation des copies en cercle"
                    >
                      <option value="keep">Conserver l’angle</option>
                      <option value="center">Regarder le centre</option>
                    </select>
                  </label>
                </div>
                <button type="button" className="p2d-chip p2d-wide-chip" onClick={repeatSelectionCircle}>
                  <RotateCw aria-hidden="true" />
                  Répéter en cercle
                </button>
                <div className="p2d-grid-actions">
                  <button
                    type="button"
                    className="p2d-chip"
                    onClick={() => mirrorSelection('x')}
                    title="Créer les reflets gauche/droite par rapport au centre de l’espace"
                  >
                    <FlipHorizontal2 aria-hidden="true" />
                    Miroir ↔
                  </button>
                  <button
                    type="button"
                    className="p2d-chip"
                    onClick={() => mirrorSelection('z')}
                    title="Créer les reflets avant/arrière par rapport au centre de l’espace"
                  >
                    <FlipVertical2 aria-hidden="true" />
                    Miroir ↕
                  </button>
                </div>
              </section>
            )}

            <section className="p2d-section" aria-label="Mesures et capacité">
              <span className="mz-eyebrow">Mesures et capacité</span>
              <div className="p2d-stats">
                <div>
                  <span>Surface</span>
                  <strong>{fmtM2(metrics.area)}</strong>
                </div>
                <div>
                  <span>Libre</span>
                  <strong>{fmtM2(metrics.free)}</strong>
                </div>
                <div>
                  <span>Occupé</span>
                  <strong>{Math.round(metrics.occupancy * 100)} %</strong>
                </div>
                <div>
                  <span>Capacité debout</span>
                  <strong>{metrics.capacity} pers.</strong>
                </div>
                <div>
                  <span>Effectif</span>
                  <strong>{metrics.people} pers.</strong>
                </div>
                <div>
                  <span>Par personne</span>
                  <strong>{metrics.density ? fmtM2(metrics.density) : '—'}</strong>
                </div>
              </div>
              <ul className="p2d-measure-list">
                <li>
                  <span>Passage le plus étroit</span>
                  <strong>
                    {metrics.narrowestGap
                      ? `${fmtM(metrics.narrowestGap.meters)} (${metrics.narrowestGap.a} ↔ ${
                          metrics.narrowestGap.b
                        })`
                      : 'Aucun passage étroit'}
                  </strong>
                </li>
                <li>
                  <span>Dégagement des entrées</span>
                  <strong>
                    {metrics.doorClearances.length === 0
                      ? 'Aucune entrée'
                      : metrics.doorClearances.every((d) => d.meters === null)
                        ? 'Entrées libres'
                        : metrics.doorClearances
                            .filter((d) => d.meters !== null)
                            .map((d) => `${d.label} ${fmtM(d.meters as number)}`)
                            .join(' · ')}
                  </strong>
                </li>
                <li>
                  <span>Recul au mur</span>
                  <strong>
                    {metrics.wallClearance
                      ? `${fmtM(metrics.wallClearance.meters)} (${metrics.wallClearance.a})`
                      : '—'}
                  </strong>
                </li>
                {metrics.zonesArea > 0 && (
                  <li>
                    <span>Zones nommées</span>
                    <strong>{fmtM2(metrics.zonesArea)}</strong>
                  </li>
                )}
              </ul>
              <div className="p2d-wall-chips" aria-label="Longueurs des murs">
                {metrics.wallLengths.map((w) => (
                  <span key={w.wall} className="p2d-wall-chip">
                    {w.label} <strong>{fmtM(w.length)}</strong>
                  </span>
                ))}
              </div>
            </section>

            <section className="p2d-section" aria-label="Zones nommées">
              <span className="mz-eyebrow">Zones nommées</span>
              <p className="p2d-help">
                Accueil, bar, scène, réserve : posez une zone, nommez-la, colorez-la. Sa surface
                suit ses dimensions.
              </p>
              <div className="p2d-zone-presets" role="group" aria-label="Ajouter une zone">
                {ZONE_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    className="p2d-chip"
                    onClick={() => addZone(preset)}
                    title={`Ajouter une zone « ${preset.name} »`}
                  >
                    <span className="p2d-dot" style={{ background: preset.color }} aria-hidden="true" />
                    {preset.name}
                  </button>
                ))}
              </div>
              {zones.length > 0 && (
                <ul className="p2d-zone-list">
                  {zones.map((z) => (
                    <li key={z.id}>
                      <button
                        type="button"
                        className={`p2d-zone-row${selectedZoneId === z.id ? ' is-on' : ''}`}
                        onClick={() => {
                          setSelected([]);
                          setSelectedAnnexId(null);
                          setSelectedSafetyId(null);
                          setSelectedZoneId(z.id);
                          setShowZones(true);
                        }}
                      >
                        <span className="p2d-dot" style={{ background: z.color }} aria-hidden="true" />
                        <span className="p2d-zone-name">{z.name}</span>
                        <span className="p2d-zone-area">{fmtM2(z.width * z.depth)}</span>
                      </button>
                      <button
                        type="button"
                        className="p2d-chip"
                        title="Pivoter la zone de 90°"
                        aria-label={`Pivoter ${z.name}`}
                        onClick={() => {
                          updateZone(z.id, {
                            rotation: (((z.rotation ?? 0) + Math.PI / 2) % (Math.PI * 2))
                          });
                          commit();
                        }}
                      >
                        ↻
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {selectedAlignBoxes.length === 2 && (
              <section className="p2d-section" aria-label="Distance entre éléments">
                <span className="mz-eyebrow">Cote entre les 2 éléments</span>
                <p className="p2d-help">
                  {dimensionSummary(selectedAlignBoxes[0], selectedAlignBoxes[1], dimUnit)}
                </p>
              </section>
            )}

            <section className="p2d-section" aria-label="Ajout rapide">
              <span className="mz-eyebrow">Ajout rapide</span>
              <p className="p2d-help">
                Ajoutez un élément au centre du plan sans fermer le Plan 2D.
              </p>
              <div className="p2d-field-row">
                <label className="p2d-field">
                  <span>Élément</span>
                  <select
                    value={quickKind}
                    onChange={(e) => setQuickKind(e.target.value)}
                    aria-label="Élément à ajouter"
                  >
                    {FURNITURE_ORDER.map((kind) => (
                      <option key={kind} value={kind}>
                        {FURNITURE_SPECS[kind].label}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="p2d-chip" onClick={addQuickElement}>
                  Ajouter au centre
                </button>
              </div>
            </section>

            <section className="p2d-section" aria-label="Répéter la sélection en grille">
              <span className="mz-eyebrow">Répéter la sélection en grille</span>
              <p className="p2d-help">
                Crée des copies N × M de la sélection avec un pas en X et en Z ; les copies hors
                enceinte sont écartées.
              </p>
              <div className="p2d-field-row">
                <label className="p2d-num">
                  <span>Colonnes</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={repCols}
                    onChange={(e) => setRepCols(clamp(Number(e.target.value) || 1, 1, 12))}
                  />
                </label>
                <label className="p2d-num">
                  <span>Lignes</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={repRows}
                    onChange={(e) => setRepRows(clamp(Number(e.target.value) || 1, 1, 12))}
                  />
                </label>
                <label className="p2d-num">
                  <span>Pas X (m)</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.1}
                    value={repStepX}
                    onChange={(e) => setRepStepX(Math.max(0.1, Number(e.target.value) || 0.1))}
                  />
                </label>
                <label className="p2d-num">
                  <span>Pas Z (m)</span>
                  <input
                    type="number"
                    min={0.1}
                    step={0.1}
                    value={repStepZ}
                    onChange={(e) => setRepStepZ(Math.max(0.1, Number(e.target.value) || 0.1))}
                  />
                </label>
              </div>
              <button type="button" className="p2d-chip" onClick={repeatSelectedAsGrid}>
                Répéter en grille
              </button>
            </section>

            <section className="p2d-section" aria-label="Sécurité">
              <span className="mz-eyebrow">Sécurité (repères)</span>
              <p className="p2d-help">
                Repérez extincteurs, poste de secours et issues. Les contrôles sont des ordres de
                grandeur, à valider selon la réglementation locale.
              </p>
              <label className="p2d-field">
                <span>
                  Ratio debout : {standingRatio.toFixed(2).replace('.', ',')} m²/personne (0,5 serré
                  à 2 confortable)
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.05}
                  value={standingRatio}
                  onChange={(e) => {
                    const v = normalizeStandingRatio(Number(e.target.value));
                    setStandingRatio(v);
                    mutateProject((prev) => ({ ...prev, standingRatio: v }));
                  }}
                  aria-label="Ratio m² par personne"
                />
              </label>
              <p className="p2d-help">
                Capacité estimée : {capacityForArea(metrics.area, standingRatio)} personnes debout ·{' '}
                {metrics.capacity} places assises.
              </p>
              <div className="p2d-grid-actions">
                {SAFETY_KINDS.map((meta) => (
                  <button
                    key={meta.kind}
                    type="button"
                    className="p2d-chip"
                    onClick={() => addSafety(meta.kind)}
                    title={`Ajouter ${meta.label.toLowerCase()} sur le plan`}
                  >
                    <span className="p2d-dot" style={{ background: meta.color }} aria-hidden="true" />
                    {meta.label}
                  </button>
                ))}
              </div>
              <div className="p2d-checks-summary" aria-live="polite">
                <ShieldCheck aria-hidden="true" />
                {checksSummary.bad} alerte{checksSummary.bad > 1 ? 's' : ''} · {checksSummary.warn} à
                vérifier · {checksSummary.ok} OK
              </div>
              <div className="p2d-export-row">
                <button type="button" className="p2d-chip" onClick={handleExportSafetyCsv}>
                  Exporter la fiche sécurité (CSV)
                </button>
              </div>
              <ul className="p2d-checks">
                {safetyChecks.map((c) => (
                  <li key={c.id} className={`p2d-check-row is-${c.status}`}>
                    <span className="p2d-check-dot" aria-hidden="true" />
                    <div>
                      <strong>{c.label}</strong>
                      <p>{c.detail}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="p2d-section" aria-label="Flux de visite">
              <span className="mz-eyebrow">Flux de visite</span>
              <div className="p2d-export-row">
                <button type="button" className="p2d-chip" onClick={addFlowStep}>
                  Ajouter une étape au centre
                </button>
              </div>
              {flowCross.length > 0 && (
                <p className="p2d-checks-summary" role="status">
                  Alerte : {flowWarningMessage(flowCross)}
                </p>
              )}
              {waypoints.length === 0 ? (
                <p className="p2d-help">
                  Ajoutez des étapes dans Parcours (vue POV) : elles s’affichent ici en flux
                  numéroté et fléché.
                </p>
              ) : (
                <>
                  <p className="p2d-help">
                    {waypoints.length} étape{waypoints.length > 1 ? 's' : ''} · {fmtM(flowLength)} de
                    parcours. Les étapes se règlent dans Parcours.
                  </p>
                  <ol className="p2d-flow-list">
                    {waypoints.map((wp, i) => (
                      <li key={wp.id}>
                        <span className="p2d-flow-num">{i + 1}</span>
                        <span>
                          {wp.label || `Étape ${i + 1}`}
                          {wp.pauseMs > 0
                            ? ` · pause ${(wp.pauseMs / 1000).toFixed(1).replace('.', ',')} s`
                            : ''}
                        </span>
                        <button
                          type="button"
                          className="p2d-chip"
                          aria-label={`Retirer l’étape ${i + 1}`}
                          onClick={() => removeFlowStep(wp.id)}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </section>

            <section className="p2d-section" aria-label="Fond de plan">
              <span className="mz-eyebrow">Fond de plan</span>
              <p className="p2d-help">
                Importez un plan existant (image ou PDF, première page rendue) et calez-le en mètres réels avec deux points.
              </p>
              <input
                ref={bgFileRef}
                type="file"
                accept="image/*,application/pdf"
                className="p2d-file-input"
                onChange={handleBgFile}
                aria-label="Importer une image de plan en fond"
              />
              {!background ? (
                <button
                  type="button"
                  className="p2d-chip p2d-wide-chip"
                  onClick={() => bgFileRef.current?.click()}
                >
                  <ImagePlus aria-hidden="true" />
                  Importer un plan (image)
                </button>
              ) : (
                <>
                  <div className="p2d-sel-head">
                    <strong className="p2d-bg-name">{background.name || 'Plan importé'}</strong>
                    <button
                      type="button"
                      className="p2d-danger"
                      onClick={removeBg}
                      aria-label="Retirer le fond de plan"
                    >
                      <Trash2 aria-hidden="true" />
                      Retirer
                    </button>
                  </div>
                  <label className="p2d-check">
                    <input
                      type="checkbox"
                      checked={background.visible}
                      onChange={(e) => updateBg({ visible: e.target.checked })}
                    />
                    <span>Afficher le fond de plan</span>
                  </label>
                  <div className="p2d-field-row">
                    <label className="p2d-num">
                      <span>Largeur</span>
                      <input
                        type="number"
                        min={0.5}
                        step={0.1}
                        value={round2(background.width)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) {
                            const ratio = background.width > 0 ? background.height / background.width : 1;
                            const width = round2(clamp(v, 0.5, 200));
                            updateBg({ width, height: round2(clamp(width * ratio, 0.5, 200)) });
                          }
                        }}
                      />
                      <em>m</em>
                    </label>
                    <label className="p2d-num">
                      <span>X</span>
                      <input
                        type="number"
                        step={0.05}
                        value={round2(background.x)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) updateBg({ x: round2(v) });
                        }}
                      />
                      <em>m</em>
                    </label>
                    <label className="p2d-num">
                      <span>Z</span>
                      <input
                        type="number"
                        step={0.05}
                        value={round2(background.z)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) updateBg({ z: round2(v) });
                        }}
                      />
                      <em>m</em>
                    </label>
                  </div>
                  <div className="p2d-field-row">
                    <label className="p2d-num">
                      <span>Rotation</span>
                      <input
                        type="number"
                        step={1}
                        value={Math.round(normDeg((background.rotation * 180) / Math.PI))}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) {
                            updateBg({ rotation: (normDeg(v) * Math.PI) / 180 });
                          }
                        }}
                      />
                      <em>°</em>
                    </label>
                    <label className="p2d-num">
                      <span>Opacité</span>
                      <input
                        type="number"
                        min={5}
                        max={100}
                        step={5}
                        value={Math.round(background.opacity * 100)}
                        onChange={(e) => {
                          const v = parseFloat(e.target.value);
                          if (Number.isFinite(v)) updateBg({ opacity: clamp(v, 5, 100) / 100 });
                        }}
                      />
                      <em>%</em>
                    </label>
                    <div className="p2d-num">
                      <span>Hauteur</span>
                      <strong className="p2d-readout">{fmtM(background.height)}</strong>
                    </div>
                  </div>
                  <div className="p2d-grid-actions">
                    <button
                      type="button"
                      className={`p2d-chip${calibActive ? ' is-on' : ''}`}
                      aria-pressed={calibActive}
                      onClick={() => {
                        setCalibActive((v) => !v);
                        setCalibPoints([]);
                        setNotice(
                          calibActive
                            ? 'Calage annulé'
                            : 'Cliquez deux points sur le plan, puis saisissez leur distance réelle.'
                        );
                      }}
                    >
                      <Ruler aria-hidden="true" />
                      {calibActive ? 'Calage en cours…' : 'Caler par 2 points'}
                    </button>
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={refitBg}
                      title="Recentrer et ajuster le fond à l’espace"
                    >
                      Recentrer
                    </button>
                    <button
                      type="button"
                      className="p2d-chip"
                      onClick={() => bgFileRef.current?.click()}
                    >
                      Changer
                    </button>
                  </div>
                  {calibActive && (
                    <div className="p2d-calib" aria-live="polite">
                      <p className="p2d-help">
                        {calibPoints.length === 0
                          ? 'Cliquez le point A sur le plan (un coin du dessin, un mur…).'
                          : calibPoints.length === 1
                            ? 'Cliquez maintenant le point B.'
                            : `Points A et B posés (${fmtM(
                                Math.hypot(
                                  calibPoints[1].x - calibPoints[0].x,
                                  calibPoints[1].z - calibPoints[0].z
                                )
                              )} mesurés).`}
                      </p>
                      {calibPoints.length === 2 && (
                        <div className="p2d-calib-apply">
                          <label className="p2d-num">
                            <span>Distance réelle A → B</span>
                            <input
                              type="number"
                              min={0.1}
                              step={0.1}
                              value={calibDistance}
                              onChange={(e) => setCalibDistance(e.target.value)}
                            />
                            <em>m</em>
                          </label>
                          <button
                            type="button"
                            className="p2d-primary p2d-calib-btn"
                            onClick={applyCalibration}
                          >
                            Appliquer le calage
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        className="p2d-chip"
                        onClick={() => {
                          setCalibActive(false);
                          setCalibPoints([]);
                          setNotice('Calage annulé');
                        }}
                      >
                        Annuler
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="p2d-section" aria-label="Exporter le plan">
              <span className="mz-eyebrow">Exporter le plan</span>
              <p className="p2d-help">
                PDF paysage prêt à imprimer (cartouche, échelle graphique, légende, cotes) ; SVG
                vectoriel pour la mise en page ; DXF pour la CAO (millimètres réels, calques).
              </p>
              {background && (
                <label className="p2d-field">
                  <span>
                    <input
                      type="checkbox"
                      checked={background.includeInExport === true}
                      onChange={(e) => updateBg({ includeInExport: e.target.checked })}
                    />{' '}
                    Inclure le fond de plan dans l’export
                  </span>
                </label>
              )}
              <label className="p2d-field">
                <span>Logo client au cartouche</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoFile}
                  aria-label="Logo client au cartouche"
                />
              </label>
              {project.brand?.logoDataUrl && (
                <p className="p2d-help">Logo client enregistré : il figure dans le cartouche exporté.</p>
              )}
              <div className="p2d-export-row">
                <button
                  type="button"
                  className="p2d-primary"
                  onClick={handleExportPdf}
                  disabled={busyExport === 'pdf'}
                >
                  <Download aria-hidden="true" />
                  {busyExport === 'pdf' ? 'Préparation du PDF…' : 'Exporter en PDF'}
                </button>
                <button
                  type="button"
                  className="p2d-chip"
                  onClick={handleExportSvg}
                  title="Planche vectorielle A3 paysage (cotes, légende, cartouche)"
                >
                  SVG
                </button>
                <button
                  type="button"
                  className="p2d-chip"
                  onClick={handleExportDxf}
                  title="Fichier DXF R12 en millimètres réels"
                >
                  DXF
                </button>
                <button
                  type="button"
                  className="p2d-chip"
                  onClick={handleExportPng}
                  title="Image PNG de la planche (1754 px de large)"
                >
                  PNG
                </button>
              </div>
              <p className="p2d-help">
                Échelle exacte à 100 % à l’impression sur A3 paysage (420 × 297 mm).
              </p>
            </section>

            <section className="p2d-section">
              <span className="mz-eyebrow">Répéter en grille</span>
              <p className="p2d-help">
                Posez plusieurs éléments identiques au mètre près, centrés dans l’espace choisi
                ou depuis le coin gauche.
              </p>
              <label className="p2d-field">
                <span>Espace cible</span>
                <select
                  value={
                    gridSpaceId === 'main' || annexesLocal.some((a) => a.id === gridSpaceId)
                      ? gridSpaceId
                      : 'main'
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    setGridSpaceId(id);
                    if (id === 'main') {
                      setSelectedAnnexId(null);
                    } else {
                      setSelectedAnnexId(id);
                      setSelected([]);
                      onActiveSpaceChange?.(id);
                    }
                  }}
                  aria-label="Espace cible de la grille"
                >
                  <option value="main">Pièce principale</option>
                  {annexesLocal.map((annex) => (
                    <option key={annex.id} value={annex.id}>
                      {annex.name || 'Espace secondaire'}
                    </option>
                  ))}
                </select>
              </label>
              <label className="p2d-field">
                <span>Type d’élément</span>
                <select
                  value={gridPreset}
                  onChange={(e) => {
                    const id = e.target.value;
                    setGridPreset(id);
                    if (id === 'round-table') {
                      setGridTableShape('round');
                      setGridChairs(0);
                    } else if (id === 'table') {
                      setGridTableShape('rect');
                      setGridChairs(4);
                    }
                  }}
                  aria-label="Type d’élément à répéter"
                >
                  {GRID_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
              {GRID_PRESETS.find((p) => p.id === gridPreset)?.kind === 'table' && (
                <div className="p2d-tableopts p2d-grid-tableopts">
                  <div>
                    <span className="p2d-optlabel">Forme des tables</span>
                    <div className="p2d-seg" role="group" aria-label="Forme des tables de la grille">
                      {(
                        [
                          { id: 'rect', label: 'Rectangle' },
                          { id: 'round', label: 'Ronde' },
                          { id: 'oval', label: 'Ovale' }
                        ] as Array<{ id: TableShape; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={gridTableShape === opt.id}
                          className={`p2d-chip${gridTableShape === opt.id ? ' is-on' : ''}`}
                          onClick={() => setGridTableShape(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="p2d-stepper-row">
                    <span className="p2d-optlabel">Chaises par table</span>
                    <div className="p2d-stepper" role="group" aria-label="Chaises par table">
                      <button
                        type="button"
                        aria-label="Retirer une chaise par table"
                        disabled={gridChairs <= 0}
                        onClick={() => setGridChairs((v) => Math.max(0, v - 1))}
                      >
                        <Minus aria-hidden="true" />
                      </button>
                      <strong aria-live="polite">{gridChairs}</strong>
                      <button
                        type="button"
                        aria-label="Ajouter une chaise par table"
                        disabled={gridChairs >= 12}
                        onClick={() => setGridChairs((v) => Math.min(12, v + 1))}
                      >
                        <Plus aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
              <div className="p2d-field-row p2d-field-row--4">
                <label className="p2d-num">
                  <span>Colonnes</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={cols}
                    onChange={(e) => setCols(clamp(Number(e.target.value) || 1, 1, 12))}
                  />
                </label>
                <label className="p2d-num">
                  <span>Rangées</span>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={rows}
                    onChange={(e) => setRows(clamp(Number(e.target.value) || 1, 1, 12))}
                  />
                </label>
              </div>
              <div className="p2d-field-row">
                <label className="p2d-num">
                  <span>Écart X</span>
                  <input
                    type="number"
                    min={0.2}
                    step={0.1}
                    value={gapX}
                    onChange={(e) => setGapX(Math.max(0.2, Number(e.target.value) || 0.2))}
                  />
                  <em>m</em>
                </label>
                <label className="p2d-num">
                  <span>Écart Z</span>
                  <input
                    type="number"
                    min={0.2}
                    step={0.1}
                    value={gapZ}
                    onChange={(e) => setGapZ(Math.max(0.2, Number(e.target.value) || 0.2))}
                  />
                  <em>m</em>
                </label>
                <label className="p2d-num">
                  <span>Angle</span>
                  <input
                    type="number"
                    step={15}
                    value={gridDeg}
                    onChange={(e) => setGridDeg(Number(e.target.value) || 0)}
                  />
                  <em>°</em>
                </label>
              </div>
              <label className="p2d-check">
                <input
                  type="checkbox"
                  checked={centerGrid}
                  onChange={(e) => setCenterGrid(e.target.checked)}
                />
                <span>Centrer la grille dans l’espace</span>
              </label>
              <div className="p2d-grid-actions">
                <button
                  type="button"
                  className="p2d-chip"
                  onClick={() => {
                    setGridPreset('round-table');
                    setCols(5);
                    setRows(5);
                    setGapX(1.8);
                    setGapZ(1.8);
                    setGridDeg(0);
                    setNotice('Préréglage 5 × 5 tables rondes');
                  }}
                >
                  <Grid3X3 aria-hidden="true" />
                  5 × 5 tables rondes
                </button>
                <span className="p2d-dim">{gridCount} élément{gridCount > 1 ? 's' : ''}</span>
              </div>
              <button type="button" className="p2d-primary" onClick={createGrid}>
                <Plus aria-hidden="true" />
                Créer la grille
              </button>
            </section>

            <div className="p2d-modal-foot">
              <button type="button" className="mz-ghost-pill" onClick={onClose}>
                Terminé
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default Plan2DModal;
