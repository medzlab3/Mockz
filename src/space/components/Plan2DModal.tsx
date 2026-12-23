import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Grid3X3, Magnet, Plus, RotateCw, Trash2, X } from 'lucide-react';
import { FurnitureItem, FreePanelItem, FurnitureKind, SpaceProject } from '../types';
import {
  createFurnitureItem,
  FURNITURE_SPECS
} from '../furniture';
import { getRoomBounds, resolveVenue } from '../geometry/room';
import { getAnnexBounds, getSceneBounds, resolveAnnex } from '../geometry/annexes';
import { makeId } from '../utils/format';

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
  { id: 'star', label: 'Étoile lumineuse', kind: 'star' },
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
  star: 'Étoile'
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
}

/**
 * Plan 2D de l'espace : déplacement à la souris avec grille, aimant
 * d'alignement (axes, murs, centres) et aimant de rotation (parallèles).
 * Le générateur de grille pose N éléments identiques en un geste.
 */
export const Plan2DModal: React.FC<Plan2DModalProps> = ({ project, mutateProject, onClose }) => {
  const initial = useMemo(
    () => ({
      furn: (project.furniture ?? []).map((item) => ({ ...item })),
      free: (project.freePanels ?? []).map((item) => ({ ...item }))
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );
  const [furniture, setFurniture] = useState<FurnitureItem[]>(initial.furn);
  const [freePanels, setFreePanels] = useState<FreePanelItem[]>(initial.free);
  const furnRef = useRef<FurnitureItem[]>(initial.furn);
  const freeRef = useRef<FreePanelItem[]>(initial.free);

  const [selection, setSelection] = useState<PlanSelection | null>(null);
  const [magnet, setMagnet] = useState(true);
  const [gridStep, setGridStep] = useState(0.25);
  const [showGrid, setShowGrid] = useState(true);
  const [guides, setGuides] = useState<{ x?: number; z?: number }>({});
  const [notice, setNotice] = useState('');

  const [gridPreset, setGridPreset] = useState('round-table');
  const [cols, setCols] = useState(5);
  const [rows, setRows] = useState(5);
  const [gapX, setGapX] = useState(1.8);
  const [gapZ, setGapZ] = useState(1.8);
  const [gridDeg, setGridDeg] = useState(0);
  const [centerGrid, setCenterGrid] = useState(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const clipId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gridId = useId().replace(/[^a-zA-Z0-9_-]/g, '');

  const rv = useMemo(() => resolveVenue(project.venue), [project.venue]);
  const annexes = project.annexes ?? [];
  const mainBounds = useMemo(() => getRoomBounds(rv), [rv]);
  const mainCx = (mainBounds.minX + mainBounds.maxX) / 2;
  const mainCz = (mainBounds.minZ + mainBounds.maxZ) / 2;
  const bounds = useMemo(
    () => getSceneBounds(project.venue, project.annexes ?? []),
    [project.venue, project.annexes]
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
      freePanels: freeRef.current
    }));
  }, [mutateProject]);

  const selectedFurn = selection?.type === 'furniture'
    ? furniture.find((item) => item.id === selection.id) ?? null
    : null;
  const selectedFree = selection?.type === 'freePanel'
    ? freePanels.find((item) => item.id === selection.id) ?? null
    : null;
  const selectedAny = selectedFurn ?? selectedFree;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toWorld = (e: React.PointerEvent): { x: number; z: number } => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * W;
    const sy = ((e.clientY - rect.top) / Math.max(1, rect.height)) * H;
    return geom.unmap(sx, sy);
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
    const p = toWorld(e);
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {
      /* capture non disponible */
    }
    setSelection({ type, id });
    dragRef.current = {
      mode: 'move',
      pointerId: e.pointerId,
      type,
      id,
      offX: p.x - item.x,
      offZ: p.z - item.z
    };
  };

  const beginRotate = (e: React.PointerEvent) => {
    if (!selection) return;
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
      type: selection.type,
      id: selection.id,
      offX: 0,
      offZ: 0
    };
  };

  const otherEntries = (type: string, id: string) => {
    const out: Array<{ x: number; z: number; w: number; d: number; rot: number }> = [];
    for (const it of furnRef.current) {
      if (type === 'furniture' && it.id === id) continue;
      out.push({ x: it.x, z: it.z, w: it.width, d: it.depth, rot: (it.rotation * 180) / Math.PI });
    }
    for (const it of freeRef.current) {
      if (type === 'freePanel' && it.id === id) continue;
      out.push({ x: it.x, z: it.z, w: it.width, d: it.depth, rot: (it.rotation * 180) / Math.PI });
    }
    return out;
  };

  const snapPosition = (
    rawX: number,
    rawZ: number,
    item: { width: number; depth: number },
    type: string,
    id: string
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
      const others = otherEntries(type, id);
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

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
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
    const snap = snapPosition(p.x - drag.offX, p.z - drag.offZ, item, drag.type, drag.id);
    setGuides({ x: snap.guideX, z: snap.guideZ });
    if (drag.type === 'furniture') {
      replaceFurniture(
        furnRef.current.map((it) =>
          it.id === drag.id ? { ...it, x: snap.x, z: snap.z } : it
        )
      );
    } else {
      replaceFree(
        freeRef.current.map((it) => (it.id === drag.id ? { ...it, x: snap.x, z: snap.z } : it))
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setGuides({});
    commit();
  };

  const updateSelected = (patch: Partial<{ x: number; z: number; rotation: number }>) => {
    if (!selection) return;
    if (selection.type === 'furniture') {
      replaceFurniture(
        furnRef.current.map((it) =>
          it.id === selection.id ? { ...it, ...patch } : it
        )
      );
    } else {
      replaceFree(
        freeRef.current.map((it) => (it.id === selection.id ? { ...it, ...patch } : it))
      );
    }
    commit();
  };

  const removeSelected = () => {
    if (!selection) return;
    if (selection.type === 'furniture') {
      replaceFurniture(furnRef.current.filter((it) => it.id !== selection.id));
    } else {
      replaceFree(freeRef.current.filter((it) => it.id !== selection.id));
    }
    setSelection(null);
    commit();
    setNotice('Élément retiré du plan');
  };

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
    const gx = Math.max(0.2, gapX);
    const gz = Math.max(0.2, gapZ);
    const totalW = (nCols - 1) * gx + template.width;
    const totalD = (nRows - 1) * gz + template.depth;
    const roomW = mainBounds.maxX - mainBounds.minX;
    const roomD = mainBounds.maxZ - mainBounds.minZ;
    const maxW = (rv.shape === 'circle' ? rv.radius * 2 : roomW) - 0.5;
    const maxD = (rv.shape === 'circle' ? rv.radius * 2 : roomD) - 0.5;
    if (totalW > maxW || totalD > maxD) {
      setNotice(
        'La grille dépasse l’espace : agrandissez le local dans Espace ou réduisez l’écart.'
      );
      return;
    }
    const startX = centerGrid
      ? mainCx - totalW / 2 + template.width / 2
      : mainBounds.minX + 0.8 + template.width / 2;
    const startZ = centerGrid
      ? mainCz - totalD / 2 + template.depth / 2
      : mainBounds.minZ + 0.8 + template.depth / 2;
    const rot = (normDeg(gridDeg) * Math.PI) / 180;
    const created: FurnitureItem[] = [];
    for (let r = 0; r < nRows; r += 1) {
      for (let c = 0; c < nCols; c += 1) {
        const item = {
          ...createFurnitureItem(preset.kind, makeId('fur'), 0, 0, rot),
          ...(preset.overrides ?? {})
        };
        let x = startX + c * gx;
        let z = startZ + r * gz;
        const halfW = item.width / 2;
        const halfD = item.depth / 2;
        if (rv.shape === 'circle') {
          const maxR = Math.max(0.2, rv.radius - Math.max(halfW, halfD) - 0.1);
          const d0 = Math.hypot(x, z);
          if (d0 > maxR && d0 > 0.001) {
            x = (x / d0) * maxR;
            z = (z / d0) * maxR;
          }
        } else {
          x = clamp(
            x,
            mainBounds.minX + halfW + 0.05,
            mainBounds.maxX - halfW - 0.05
          );
          z = clamp(
            z,
            mainBounds.minZ + halfD + 0.05,
            mainBounds.maxZ - halfD - 0.05
          );
        }
        created.push({ ...item, x: round2(x), z: round2(z) });
      }
    }
    replaceFurniture([...furnRef.current, ...created]);
    commit();
    setSelection(null);
    setNotice(
      `${created.length} élément${created.length > 1 ? 's' : ''} ajouté${
        created.length > 1 ? 's' : ''
      } en grille ${nCols} × ${nRows}`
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

  const renderAnnexes = () => {
    if (annexes.length === 0) return null;
    return (
      <g aria-label="Espaces secondaires">
        {annexes.map((annex) => {
          const arv = resolveAnnex(annex);
          const b = getAnnexBounds(annex);
          const label = annex.name || 'Espace';
          if (arv.shape === 'circle') {
            const [cx, cy] = geom.map(annex.x, annex.z);
            return (
              <g key={annex.id}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={arv.radius * geom.scale}
                  fill="rgba(255, 195, 0, 0.04)"
                  stroke="rgba(244, 234, 218, 0.35)"
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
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
              <g key={annex.id}>
                <polygon
                  points={arv.polygonPoints
                    .map((p) => geom.map(p.x + annex.x, p.z + annex.z).join(','))
                    .join(' ')}
                  fill="rgba(255, 195, 0, 0.04)"
                  stroke="rgba(244, 234, 218, 0.35)"
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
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
            <g key={annex.id}>
              <rect
                x={Math.min(x1, x2)}
                y={Math.min(y1, y2)}
                width={Math.abs(x2 - x1)}
                height={Math.abs(y2 - y1)}
                fill="rgba(255, 195, 0, 0.04)"
                stroke="rgba(244, 234, 218, 0.35)"
                strokeWidth={1.6}
                strokeDasharray="6 5"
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
    const isSel = selection?.type === 'furniture' && selection.id === item.id;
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
      const outer = Math.max(6, Math.min(w, d) / 2);
      const inner = outer * 0.46;
      const pts: string[] = [];
      for (let i = 0; i < 10; i += 1) {
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? outer : inner;
        pts.push(`${Math.cos(ang) * rr},${Math.sin(ang) * rr}`);
      }
      shape = <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={sw} />;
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
    const isSel = selection?.type === 'freePanel' && selection.id === item.id;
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
      const as = selection?.type === 'furniture' && selection.id === a.id ? 1 : 0;
      const bs = selection?.type === 'furniture' && selection.id === b.id ? 1 : 0;
      return as - bs;
    });
    return copy;
  }, [furniture, selection]);

  return (
    <div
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
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerDown={(e) => {
                  const target = e.target as Element;
                  if (!target.closest('[data-plan-item]') && !target.closest('[data-plan-handle]')) {
                    setSelection(null);
                  }
                }}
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

                <g clipPath={`url(#${clipId})`}>
                  {renderRoomShape('rgba(255,195,0,.035)', 'none', 0)}
                  {showGrid && gridStep > 0 && (
                    <rect x={0} y={0} width={W} height={H} fill={`url(#${gridId})`} />
                  )}
                </g>
                {renderRoomShape('none', 'rgba(200,180,140,.62)', 2)}
                {renderAnnexes()}

                {freePanels.map(svgFreePanel)}
                {sortedFurniture.map(svgItem)}
                {renderHandle()}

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
              </svg>
            </div>
            <p className="p2d-footnote">
              Cliquez un élément pour le régler au clavier dans le panneau de droite. Les repères or
              apparaissent quand l’aimant trouve un alignement.
            </p>
          </div>

          <aside className="p2d-side">
            <section className="p2d-section">
              <span className="mz-eyebrow">Élément sélectionné</span>
              {!selectedAny ? (
                <p className="p2d-empty">
                  Aucun élément sélectionné. Touchez un meuble ou un panneau libre dans le plan.
                </p>
              ) : (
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
                </>
              )}
            </section>

            <section className="p2d-section">
              <span className="mz-eyebrow">Répéter en grille</span>
              <p className="p2d-help">
                Posez plusieurs éléments identiques au mètre près, centrés dans l’espace ou depuis
                le coin gauche.
              </p>
              <label className="p2d-field">
                <span>Type d’élément</span>
                <select
                  value={gridPreset}
                  onChange={(e) => setGridPreset(e.target.value)}
                  aria-label="Type d’élément à répéter"
                >
                  {GRID_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </label>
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
