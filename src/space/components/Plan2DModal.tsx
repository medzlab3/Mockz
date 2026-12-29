import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Grid3X3, Magnet, Minus, Plus, RotateCw, Trash2, X } from 'lucide-react';
import {
  AnnexSpace,
  FurnitureItem,
  FreePanelItem,
  FurnitureKind,
  SpaceProject,
  TableShape
} from '../types';
import {
  createFurnitureItem,
  FURNITURE_SPECS
} from '../furniture';
import { getRoomBounds, resolveVenue, getDoorPlacement, getDoorWorld, getWallFrame } from '../geometry/room';
import { layoutRun } from '../geometry/panels';
import { getAnnexBounds, getSceneBounds, resolveAnnex } from '../geometry/annexes';
import { makeId } from '../utils/format';
import { useModalFocus } from '../../utils/useModalFocus';

const W = 1000;
const H = 760;
const PAD = 30;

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

const SHORT_LABEL: Partial<Record<FurnitureKind, string>> = {
  table: 'Table',
  shelf: 'Étagère',
  counter: 'Comptoir',
  vitrine: 'Vitrine',
  cube: 'Cube',
  pillar: 'Pilier',
  paillote: 'Paillote',
  figure: 'Figurant',
  flowerpot: 'Pot',
  lamp: 'Lumière',
  garland: 'Guirlande',
  kakemono: 'Kakémono',
  banner: 'Logo',
  carpet: 'Tapis',
  stanchion: 'Barrière',
  buffet: 'Buffet',
  barrier: 'Barrière',
  sign: 'Lettrage',
  arche: 'Arche',
  star: 'Logo',
  bench: 'Banc',
  stage: 'Estrade',
  screen: 'Écran',
  speaker: 'Enceinte',
  plant: 'Plante',
  bouquet: 'Bouquet',
  tree: 'Arbre',
  palm: 'Palmier',
  parasol: 'Parasol',
  road: 'Route',
  pavement: 'Pavés',
  grass: 'Gazon'
};

function itemShortLabel(item: FurnitureItem): string {
  if (item.kind === 'table' && item.tableShape === 'round') return 'Table ronde';
  if (item.kind === 'table' && item.tableShape === 'oval') return 'Table ovale';
  return SHORT_LABEL[item.kind] ?? FURNITURE_SPECS[item.kind].label;
}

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
      annexes: annexRef.current
    }));
  }, [mutateProject]);
  const replaceAnnexes = (next: AnnexSpace[]) => {
    annexRef.current = next;
    setAnnexesLocal(next);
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
    const p = toWorld(e);
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    const alreadySelected = selected.some((s) => s.type === type && s.id === id);
    const group = alreadySelected ? selected : [{ type, id }];
    if (!alreadySelected) setSelected([{ type, id }]);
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
      const halfW = item.width / 2;
      const halfD = item.depth / 2;
      const others = otherEntries(type, id, exclude);
      const xs: number[] = [
        mainCx,
        mainBounds.minX + halfW + 0.08,
        mainBounds.maxX - halfW - 0.08,
        ...annexes.map((a) => a.x),
        ...others.map((o) => o.x)
      ];
      const zs: number[] = [
        mainCz,
        mainBounds.minZ + halfD + 0.08,
        mainBounds.maxZ - halfD - 0.08,
        ...annexes.map((a) => a.z),
        ...others.map((o) => o.z)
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
          if (overlaps(it.x, it.z, it.width, it.depth, it.rotation)) {
            hits.push({ type: 'furniture', id: it.id });
          }
        }
        for (const it of freeRef.current) {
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

  const beginMarquee = (e: React.PointerEvent<SVGSVGElement>) => {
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
    const target = e.target as Element;
    if (
      target.closest('[data-plan-item]') ||
      target.closest('[data-plan-handle]') ||
      target.closest('[data-plan-annex]')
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
    }
  };

  const updateSelected = (patch: Partial<{ x: number; z: number; rotation: number }>) => {
    if (!singleSelection) return;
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
    const furnIds = new Set(
      selected.filter((s) => s.type === 'furniture').map((s) => s.id)
    );
    const freeIds = new Set(
      selected.filter((s) => s.type === 'freePanel').map((s) => s.id)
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
      selected.length > 1
        ? `${selected.length} éléments retirés du plan`
        : 'Élément retiré du plan'
    );
  };

  const nudgeSelected = (dx: number, dz: number) => {
    if (selected.length === 0) return;
    const starts: NonNullable<DragState['starts']> = [];
    for (const sel of selected) {
      const it =
        sel.type === 'furniture'
          ? furnRef.current.find((f) => f.id === sel.id)
          : freeRef.current.find((f) => f.id === sel.id);
      if (it) starts.push({ type: sel.type, id: sel.id, x: it.x, z: it.z });
    }
    if (starts.length === 0) return;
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
      if (selected.length === 0 && !selectedAnnexId) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selected.length > 0) {
          e.preventDefault();
          removeSelected();
        }
        return;
      }
      const step = e.shiftKey ? 0.5 : 0.1;
      const nudge = (dx: number, dz: number) => {
        if (selected.length > 0) nudgeSelected(dx, dz);
        else nudgeAnnex(dx, dz);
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
  }, [selected, selectedAnnexId, onClose, bounds]);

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
        created.push({ ...item, x: round2(x), z: round2(z) });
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

  const gridCount = clamp(Math.round(cols), 1, 12) * clamp(Math.round(rows), 1, 12);
  const cellPx = Math.max(8, gridStep * geom.scale);
  const [gx0, gy0] = geom.map(0, 0);
  const gridOffX = gx0 % cellPx;
  const gridOffY = gy0 % cellPx;

  const sortedFurniture = useMemo(() => {
    const copy = [...furniture];
    copy.sort((a, b) => {
      const as = selectedSet.has(`furniture:${a.id}`) ? 1 : 0;
      const bs = selectedSet.has(`furniture:${b.id}`) ? 1 : 0;
      return as - bs;
    });
    return copy;
  }, [furniture, selectedSet]);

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
              la poignée ronde aligne les angles parallèles.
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
                className="p2d-svg"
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
                {renderRoomShape('none', 'rgba(200,180,140,.62)', 2)}
                {renderWallPanels()}
                {renderDoors()}
                {renderAnnexes()}

                {freePanels.map(svgFreePanel)}
                {sortedFurniture.map(svgItem)}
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
              alignement.
            </p>
          </div>

          <aside className="p2d-side">
            {selectedAnnex && selected.length === 0 ? (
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
