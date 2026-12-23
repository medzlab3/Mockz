import React, { useEffect, useRef, useState } from 'react';
import {
  Circle as CircleIcon,
  RectangleHorizontal,
  Square as SquareIcon,
  Pentagon,
  RotateCcw,
  Sun,
  Sunrise,
  Moon,
  Upload,
  Plus,
  Trash2,
  Image as ImageIcon
} from 'lucide-react';
import {
  Ambience,
  AssetMeta,
  DEFAULT_DOOR,
  DEFAULT_VENUE,
  DoorDesign,
  DoorSpec,
  PolygonPoint,
  SpaceShape,
  VenueSpec,
  WallId
} from '../types';
import {
  clamp,
  DoorPlacement,
  edgeWallId,
  getCirclePoint,
  getDoorOffsetRange,
  getDoorPlacement,
  getVenueWallIds,
  getWallFrame,
  getWallLength,
  LIMITS,
  resolveVenue,
  ResolvedVenue
} from '../geometry/room';
import { DOOR_DESIGNS } from '../panelMaterials';
import { NumberField, fmtNumber as fmt } from './NumberField';
import { CHECKER_STYLE, getWallLabel } from './uiStyles';
import { Collapsible } from './Collapsible';
import { ColorField } from './ColorField';
import { AssetPickerModal } from './AssetPickerModal';
import { ConfirmDialog } from './ConfirmDialog';
import { SidebarHeader } from './SidebarHeader';

// ─────────────────────────────────────────────────────────────
//  Assistant — Espace : forme, dimensions, entrées (multi-portes),
//  styles de portail, enseigne texte/logo, finitions.
// ─────────────────────────────────────────────────────────────

interface SetupWizardProps {
  venue: VenueSpec;
  ambience: Ambience;
  assets: AssetMeta[];
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  onVenue: (patch: Partial<VenueSpec>) => void;
  onReplaceVenue: (venue: VenueSpec) => void;
  onAmbience: (ambience: Ambience) => void;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

// ── Pictogrammes des styles d'entrée ───────────────────────

const DoorGlyph: React.FC<{ design: DoorDesign }> = ({ design }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
    aria-hidden="true"
  >
    {design === 'frame' && <path d="M9 27V8h3v19M20 27V8h3v19M9 8h14" />}
    {design === 'portal' && (
      <>
        <path d="M6 27V6h6v21M20 27V6h6v21" />
        <path d="M6 6h20v5H6z" />
      </>
    )}
    {design === 'arch' && (
      <>
        <path d="M7 27v-9a9 9 0 0 1 18 0v9" />
        <path d="M12 27v-9a4 4 0 0 1 8 0v9" />
      </>
    )}
    {design === 'tower' && (
      <>
        <path d="M5 28V4h6v24M21 28V4h6v24" />
        <path d="M11 10h10v5H11z" />
      </>
    )}
    {design === 'svg' && (
      <>
        <path d="M16 4l9 6v12l-9 6-9-6V10z" />
        <path d="M12 21l4-6 4 3 4-6" />
      </>
    )}
  </svg>
);

// ── Sélecteur de porte au plan (toutes les portes visibles) ──

const PLAN_W = 200;
const PLAN_H = 140;
const PLAN_PAD = 16;

const DoorPlanPicker: React.FC<{
  venue: VenueSpec;
  activeIndex: number;
  onSelectDoor: (index: number) => void;
  onDoor: (patch: Partial<DoorSpec>) => void;
}> = ({ venue, activeIndex, onDoor }) => {
  const rv = resolveVenue(venue);
  const isCircle = rv.shape === 'circle';

  const scale = isCircle
    ? Math.min((PLAN_W - PLAN_PAD * 2) / (rv.radius * 2), (PLAN_H - PLAN_PAD * 2) / (rv.radius * 2))
    : Math.min((PLAN_W - PLAN_PAD * 2) / rv.width, (PLAN_H - PLAN_PAD * 2) / rv.depth);

  const toSvg = (x: number, z: number): [number, number] => [
    PLAN_W / 2 + x * scale,
    PLAN_H / 2 + z * scale
  ];

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const sx = ((e.clientX - rect.left) / rect.width) * PLAN_W;
    const sy = ((e.clientY - rect.top) / rect.height) * PLAN_H;
    const wx = (sx - PLAN_W / 2) / scale;
    const wz = (sy - PLAN_H / 2) / scale;

    if (isCircle) {
      let theta = Math.atan2(wx, -wz);
      if (theta < 0) theta += Math.PI * 2;
      onDoor({ offset: theta / (Math.PI * 2) });
      return;
    }

    if (rv.polygonPoints) {
      let bestWall: WallId = edgeWallId(0);
      let bestOffset = 0.5;
      let bestDist = Infinity;
      for (const wall of getVenueWallIds(rv)) {
        const frame = getWallFrame(rv, wall);
        const sWorld =
          (wx - frame.origin[0]) * frame.tangent[0] + (wz - frame.origin[1]) * frame.tangent[1];
        const clampedS = clamp(sWorld, 0, frame.length);
        const px = frame.origin[0] + frame.tangent[0] * clampedS;
        const pz = frame.origin[1] + frame.tangent[1] * clampedS;
        const d = Math.hypot(wx - px, wz - pz);
        if (d < bestDist) {
          bestDist = d;
          bestWall = wall;
          bestOffset = frame.length > 1e-6 ? clamp(sWorld / frame.length, 0, 1) : 0.5;
        }
      }
      onDoor({ wall: bestWall, offset: bestOffset });
      return;
    }

    const candidates: Array<{ wall: WallId; d: number }> = [
      { wall: 'n', d: Math.abs(wz + rv.depth / 2) },
      { wall: 's', d: Math.abs(wz - rv.depth / 2) },
      { wall: 'w', d: Math.abs(wx + rv.width / 2) },
      { wall: 'e', d: Math.abs(wx - rv.width / 2) }
    ];
    candidates.sort((a, b) => a.d - b.d);

    const wall = candidates[0].wall;
    const frame = getWallFrame(rv, wall);
    const sWorld =
      (wx - frame.origin[0]) * frame.tangent[0] +
      (wz - frame.origin[1]) * frame.tangent[1];
    onDoor({ wall, offset: clamp(sWorld / frame.length, 0, 1) });
  };

  const marks = rv.doors.map((door, index) => {
    const dp: DoorPlacement = getDoorPlacement(rv, door);
    let p0: [number, number];
    let p1: [number, number];
    let center: [number, number];
    let inward: [number, number];
    let tangent: [number, number];

    if (dp.isCircle) {
      const cp = getCirclePoint(rv, dp.center);
      const th0 = (dp.theta ?? 0) - (dp.halfArc ?? 0);
      const th1 = (dp.theta ?? 0) + (dp.halfArc ?? 0);
      p0 = [rv.radius * Math.sin(th0), -rv.radius * Math.cos(th0)];
      p1 = [rv.radius * Math.sin(th1), -rv.radius * Math.cos(th1)];
      center = [cp.x, cp.z];
      inward = cp.inward;
      tangent = cp.tangent;
    } else {
      const frame = getWallFrame(rv, dp.wall);
      p0 = [
        frame.origin[0] + frame.tangent[0] * dp.start,
        frame.origin[1] + frame.tangent[1] * dp.start
      ];
      p1 = [
        frame.origin[0] + frame.tangent[0] * dp.end,
        frame.origin[1] + frame.tangent[1] * dp.end
      ];
      center = [
        frame.origin[0] + frame.tangent[0] * dp.center,
        frame.origin[1] + frame.tangent[1] * dp.center
      ];
      inward = frame.inward;
      tangent = frame.tangent;
    }

    const s0 = toSvg(p0[0], p0[1]);
    const s1 = toSvg(p1[0], p1[1]);
    const cSvg = toSvg(center[0], center[1]);
    const apex = toSvg(center[0] + inward[0] * 0.42, center[1] + inward[1] * 0.42);
    const baseA = toSvg(
      center[0] + inward[0] * 0.1 - tangent[0] * 0.19,
      center[1] + inward[1] * 0.1 - tangent[1] * 0.19
    );
    const baseB = toSvg(
      center[0] + inward[0] * 0.1 + tangent[0] * 0.19,
      center[1] + inward[1] * 0.1 + tangent[1] * 0.19
    );
    return { index, s0, s1, cSvg, apex, baseA, baseB };
  });

  return (
    <svg
      viewBox={`0 0 ${PLAN_W} ${PLAN_H}`}
      preserveAspectRatio="none"
      onClick={handleClick}
      role="img"
      aria-label="Plan de la pièce — cliquez pour déplacer l'entrée active"
      className="aspect-[200/140] w-full cursor-crosshair rounded-2xl border border-dark-700/60 bg-dark-950/70 transition-colors hover:border-gold-400/30"
    >
      {isCircle ? (
        <circle
          cx={PLAN_W / 2}
          cy={PLAN_H / 2}
          r={rv.radius * scale}
          fill="rgba(255,195,0,0.035)"
          stroke="#52452f"
          strokeWidth={2.5}
        />
      ) : rv.shape === 'polygon' && rv.polygonPoints ? (
        <polygon
          points={rv.polygonPoints
            .map((p) => {
              const s = toSvg(p.x, p.z);
              return `${s[0]},${s[1]}`;
            })
            .join(' ')}
          fill="rgba(255,195,0,0.035)"
          stroke="#52452f"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      ) : (
        <rect
          x={PLAN_W / 2 - (rv.width / 2) * scale}
          y={PLAN_H / 2 - (rv.depth / 2) * scale}
          width={rv.width * scale}
          height={rv.depth * scale}
          rx={2}
          fill="rgba(255,195,0,0.035)"
          stroke="#52452f"
          strokeWidth={2.5}
        />
      )}

      {marks.map((m) => {
        const active = m.index === activeIndex;
        const color = active ? '#ffc300' : '#8a7a5c';
        return (
          <g key={m.index} opacity={active ? 1 : 0.75}>
            <line
              x1={m.s0[0]}
              y1={m.s0[1]}
              x2={m.s1[0]}
              y2={m.s1[1]}
              stroke={color}
              strokeWidth={active ? 4 : 3}
              strokeLinecap="round"
            />
            <circle cx={m.cSvg[0]} cy={m.cSvg[1]} r={active ? 5 : 3.5} fill={color} />
            <polygon
              points={`${m.apex[0]},${m.apex[1]} ${m.baseA[0]},${m.baseA[1]} ${m.baseB[0]},${m.baseB[1]}`}
              fill={color}
              opacity={0.85}
            />
            <text
              x={m.cSvg[0]}
              y={m.cSvg[1] - 8}
              textAnchor="middle"
              fontSize="8"
              fontWeight="700"
              fill={color}
            >
              {m.index + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

// ── Éditeur de polygone (polygone régulier ou sommets personnalisés) ──

const POLY_W = 230;
const POLY_H = 150;
const POLY_PAD = 24;

const PolygonVertexEditor: React.FC<{
  rv: ResolvedVenue;
  custom: boolean;
  onPoints: (points: PolygonPoint[]) => void;
  onReset: () => void;
}> = ({ rv, custom, onPoints, onReset }) => {
  const points = rv.polygonPoints ?? [];
  const [draft, setDraft] = useState<PolygonPoint[] | null>(null);
  const draftRef = useRef<PolygonPoint[] | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const current = draft ?? points;
  const maxAbsX = Math.max(0.1, ...current.map((p) => Math.abs(p.x)));
  const maxAbsZ = Math.max(0.1, ...current.map((p) => Math.abs(p.z)));
  const scale = Math.min(
    (POLY_W - POLY_PAD * 2) / (2 * maxAbsX),
    (POLY_H - POLY_PAD * 2) / (2 * maxAbsZ)
  );
  const toSvg = (p: PolygonPoint): [number, number] => [
    POLY_W / 2 + p.x * scale,
    POLY_H / 2 + p.z * scale
  ];
  const toWorld = (e: React.PointerEvent): PolygonPoint => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return { x: 0, z: 0 };
    const sx = ((e.clientX - rect.left) / rect.width) * POLY_W;
    const sy = ((e.clientY - rect.top) / rect.height) * POLY_H;
    return {
      x: clamp(Math.round(((sx - POLY_W / 2) / scale) * 100) / 100, -120, 120),
      z: clamp(Math.round(((sy - POLY_H / 2) / scale) * 100) / 100, -120, 120)
    };
  };

  const startDrag = (e: React.PointerEvent, idx: number) => {
    e.stopPropagation();
    setSelected(idx);
    if (!custom) {
      const copy = points.map((p) => ({ ...p }));
      draftRef.current = copy;
      setDraft(copy);
    }
    setDragIndex(idx);
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const moveDrag = (e: React.PointerEvent) => {
    if (dragIndex === null) return;
    const base = draftRef.current ?? points;
    const world = toWorld(e);
    const next = base.map((p, i) => (i === dragIndex ? world : p));
    draftRef.current = next;
    setDraft(next);
  };

  const endDrag = (e: React.PointerEvent) => {
    if (dragIndex === null) return;
    const finalDraft = draftRef.current;
    setDragIndex(null);
    draftRef.current = null;
    setDraft(null);
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (finalDraft) onPoints(finalDraft);
  };

  const addVertex = () => {
    if (points.length >= 12) return;
    let best = 0;
    let bestLen = -1;
    for (let i = 0; i < points.length; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len > bestLen) {
        bestLen = len;
        best = i;
      }
    }
    const a = points[best];
    const b = points[(best + 1) % points.length];
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const next = [...points];
    next.splice(best + 1, 0, mid);
    setSelected(best + 1);
    onPoints(next);
  };

  const removeVertex = () => {
    if (!custom || selected === null || points.length <= 3) return;
    const next = points.filter((_, i) => i !== selected);
    setSelected(null);
    onPoints(next);
  };

  const sideLengths = points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q.x - p.x, q.z - p.z);
  });

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold text-dark-400">
          {custom ? 'Polygone personnalisé' : 'Polygone régulier'} · {points.length} côtés
        </span>
        <span className="text-[10px] text-dark-400">Touchez un sommet pour le déplacer</span>
      </div>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${POLY_W} ${POLY_H}`}
        preserveAspectRatio="none"
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        role="img"
        aria-label="Éditeur des sommets du polygone"
        className="mt-1.5 block w-full touch-none select-none rounded-xl border border-dark-700/60 bg-dark-950/70"
        style={{ aspectRatio: `${POLY_W} / ${POLY_H}`, cursor: dragIndex !== null ? 'grabbing' : 'default' }}
      >
        <polygon
          points={current.map((p) => toSvg(p).join(',')).join(' ')}
          fill="rgba(255,195,0,0.05)"
          stroke="#8a7a5c"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {current.map((p, i) => {
          const s = toSvg(p);
          const active = selected === i;
          return (
            <g key={i}>
              <circle
                cx={s[0]}
                cy={s[1]}
                r={active ? 6.5 : 5}
                fill={active ? '#ffc300' : '#241f18'}
                stroke={active ? '#fff3c9' : '#ffc300'}
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => startDrag(e, i)}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelected(i);
                }}
              />
              <text
                x={s[0]}
                y={s[1] - 9}
                textAnchor="middle"
                fontSize="8"
                fontWeight="700"
                fill={active ? '#ffc300' : '#b8ab93'}
                style={{ pointerEvents: 'none' }}
              >
                {i + 1}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {!custom ? (
          <button
            type="button"
            onClick={() => onPoints(points.map((p) => ({ ...p })))}
            className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
          >
            Personnaliser les sommets
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={addVertex}
              disabled={points.length >= 12}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-30"
            >
              Ajouter un sommet
            </button>
            <button
              type="button"
              onClick={removeVertex}
              disabled={selected === null || points.length <= 3}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-red-400/40 hover:text-red-300 disabled:opacity-30"
            >
              Retirer le sommet
            </button>
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                onReset();
              }}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-400 transition-colors hover:border-dark-500 hover:text-dark-100"
            >
              Revenir au régulier
            </button>
          </>
        )}
      </div>
      <p className="mt-1.5 font-mono text-[10px] leading-relaxed text-dark-400">
        Côtés : {sideLengths.map((l) => fmt(l, 2)).join(' · ')} m
      </p>
    </div>
  );
};

// ── Formulaire principal ───────────────────────────────────

const SHAPES: Array<{
  id: SpaceShape;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'rect', label: 'Rectangle', icon: RectangleHorizontal },
  { id: 'square', label: 'Carré', icon: SquareIcon },
  { id: 'circle', label: 'Cercle', icon: CircleIcon },
  { id: 'polygon', label: 'Polygone', icon: Pentagon }
];

const AMBIENCES: Array<{
  id: Ambience;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'studio', label: 'Studio', icon: Sun },
  { id: 'gallery', label: 'Galerie', icon: Sunrise },
  { id: 'night', label: 'Nuit', icon: Moon }
];

const FLOOR_LABELS = {
  concrete: 'Béton ciré',
  oak: 'Chêne clair',
  red: 'Tapis rouge',
  dark: 'Sol noir'
} as const;

const WALL_LABELS = { white: 'Blanc chaud', warm: 'Sable' } as const;
const AMBIENCE_LABELS = { studio: 'Studio', gallery: 'Galerie', night: 'Nuit' } as const;

export const SetupWizard: React.FC<SetupWizardProps> = ({
  venue,
  ambience,
  assets,
  assetData,
  importFiles,
  onVenue,
  onReplaceVenue,
  onAmbience
}) => {
  const rv = resolveVenue(venue);
  const [activeDoorIndex, setActiveDoorIndex] = useState(0);
  const doorIdx = Math.min(activeDoorIndex, Math.max(0, venue.doors.length - 1));
  const door = venue.doors[doorIdx] ?? venue.doors[0];
  const svgInputRef = useRef<HTMLInputElement>(null);
  const [svgBusy, setSvgBusy] = useState(false);
  const [logoPickerOpen, setLogoPickerOpen] = useState(false);
  const [resetConfirm, setResetConfirm] = useState(false);
  // Accordéon exclusif : une seule section ouverte dans l'onglet Espace
  const [openSection, setOpenSection] = useState<'space' | 'doors' | 'finish' | null>('space');
  const sectionToggle = (id: 'space' | 'doors' | 'finish') => () =>
    setOpenSection((prev) => (prev === id ? null : id));

  useEffect(() => {
    if (activeDoorIndex > venue.doors.length - 1) {
      setActiveDoorIndex(Math.max(0, venue.doors.length - 1));
    }
  }, [venue.doors.length, activeDoorIndex]);

  const setDoors = (doors: DoorSpec[]) => onVenue({ doors });

  const onDoor = (patch: Partial<DoorSpec>) =>
    setDoors(venue.doors.map((d, i) => (i === doorIdx ? { ...d, ...patch } : d)));

  const addDoor = () => {
    if (venue.doors.length >= LIMITS.maxDoors) return;
    const wall: WallId =
      venue.shape === 'circle'
        ? 'circle'
        : venue.shape === 'polygon'
          ? edgeWallId(0)
          : door.wall === 'circle'
            ? 's'
            : door.wall;
    const next: DoorSpec = {
      ...DEFAULT_DOOR,
      wall,
      design: 'frame',
      color: door.color,
      textColor: door.textColor,
      sign: '',
      signAssetId: null,
      svgAssetId: null,
      svgHeight: door.svgHeight ?? 2.6,
      offset: 0.25
    };
    const testVenue: VenueSpec = { ...venue, doors: [...venue.doors, next] };
    const range = getDoorOffsetRange(resolveVenue(testVenue), next);
    const spots = [0.25, 0.75, 0.5, 0.15, 0.85, 0.35, 0.65];
    next.offset = clamp(spots[venue.doors.length % spots.length] ?? 0.5, range.min, range.max);
    setDoors([...venue.doors, next]);
    setActiveDoorIndex(venue.doors.length);
  };

  const removeDoor = () => {
    if (venue.doors.length <= 1) return;
    const next = venue.doors.filter((_, i) => i !== doorIdx);
    setDoors(next);
    setActiveDoorIndex(Math.max(0, Math.min(doorIdx, next.length - 1)));
  };

  const importDoorSvg = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setSvgBusy(true);
    try {
      const metas = await importFiles([file]);
      if (metas.length > 0) {
        onDoor({
          design: 'svg',
          svgAssetId: metas[0].id,
          svgHeight: door.svgHeight ?? Math.max(2.4, venue.wallHeight)
        });
      }
    } finally {
      setSvgBusy(false);
    }
  };

  const handlePickLogo = (assetId: string) => {
    onDoor({ signAssetId: assetId });
    setLogoPickerOpen(false);
  };

  const handleLogoImport = async (files: File[]) => {
    const metas = await importFiles(files);
    if (metas.length > 0) {
      onDoor({ signAssetId: metas[0].id });
      setLogoPickerOpen(false);
    }
  };

  const range = getDoorOffsetRange(rv, door);
  const offsetRatio = (door.offset - range.min) / Math.max(0.0001, range.max - range.min);

  const setShape = (shape: SpaceShape) => {
    if (shape === venue.shape) return;
    onVenue({
      shape,
      ...(shape === 'square' ? { aspect: 1 } : {}),
      ...(shape === 'polygon' ? { polygonSides: venue.polygonSides ?? 5 } : {})
    });
  };

  const setWidth = (w: number) => {
    const d = rv.depth;
    onVenue({ area: round2(w * d), aspect: w / d });
  };
  const setDepth = (d: number) => {
    const w = rv.width;
    onVenue({ area: round2(w * d), aspect: w / d });
  };
  const setSide = (s: number) => onVenue({ area: round2(s * s), aspect: 1 });
  const setDiameter = (dia: number) =>
    onVenue({ area: round2(Math.PI * (dia / 2) * (dia / 2)) });

  const isCircle = venue.shape === 'circle';
  const isPolygon = venue.shape === 'polygon';
  const isPolygonCustom = isPolygon && !!(venue.polygonPoints && venue.polygonPoints.length >= 3);
  const polygonSides = Math.max(3, Math.min(12, Math.round(venue.polygonSides ?? 5)));
  const signAsset = door.signAssetId
    ? assets.find((a) => a.id === door.signAssetId) ?? null
    : null;
  const signAssetData = door.signAssetId ? assetData[door.signAssetId] : undefined;

  const doorWall: WallId = isCircle
    ? 'circle'
    : getVenueWallIds(rv).includes(door.wall)
      ? door.wall
      : isPolygon
        ? edgeWallId(0)
        : 's';
  const maxDoorWidth = isCircle
    ? Math.max(0.4, rv.perimeter * 0.8)
    : Math.max(0.4, Math.min(LIMITS.doorWidthMax, getWallLength(rv, doorWall) - 0.24));
  const designLabel = DOOR_DESIGNS.find((d) => d.id === door.design)?.label ?? door.design;
  const dimsSummary =
    venue.shape === 'rect'
      ? `${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m`
      : venue.shape === 'square'
        ? `${fmt(rv.width, 2)} m de côté`
        : venue.shape === 'polygon'
          ? `${isPolygonCustom ? 'Personnalisé' : 'Régulier'} · ${rv.polygonSides ?? 5} côtés · ${fmt(rv.width, 1)} × ${fmt(rv.depth, 1)} m`
          : `Ø ${fmt(rv.radius * 2, 2)} m`;
  const doorsSummary = `${venue.doors.length} entrée${venue.doors.length > 1 ? 's' : ''} · ${designLabel}`;

  return (
    <div className="flex flex-col">
      <SidebarHeader
        eyebrow="Configuration"
        title="Espace & entrées"
        description="Forme, entrées et finitions — mis à jour en direct."
        action={
          <button
            type="button"
            onClick={() => setResetConfirm(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
            title="Réinitialiser l'espace"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser
          </button>
        }
      />

      <div className="space-y-2 px-4 pb-4 pt-3">
        {/* Espace */}
        <Collapsible
          title="Espace"
          summary={`${fmt(rv.area, 1)} m² · ${dimsSummary} · H ${fmt(venue.wallHeight, 2)} m`}
          open={openSection === 'space'}
          onToggle={sectionToggle('space')}
        >
          <div className="grid grid-cols-4 gap-1.5">
            {SHAPES.map((shape) => {
              const Icon = shape.icon;
              const active = venue.shape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => setShape(shape.id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-2 text-[10px] font-semibold transition-all active:scale-95 ${
                    active
                      ? 'border-gold-400/60 bg-gold-400/10 text-gold-400 shadow-lg shadow-gold-500/10'
                      : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate">{shape.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {venue.shape === 'polygon' && isPolygonCustom ? (
              <div>
                <span className="text-[11px] font-semibold text-dark-400">Surface au sol</span>
                <div className="mt-1 flex h-[38px] items-center justify-between rounded-xl border border-dark-800 bg-dark-950/50 px-3 font-mono text-sm font-bold text-dark-100">
                  <span>{fmt(rv.area, 1)}</span>
                  <span className="text-[10px] font-normal text-dark-400">m² calculés</span>
                </div>
              </div>
            ) : (
              <NumberField
                label="Surface au sol"
                value={venue.area}
                onChange={(v) => onVenue({ area: v })}
                min={LIMITS.areaMin}
                max={LIMITS.areaMax}
                unit="m²"
                decimals={1}
              />
            )}
            <NumberField
              label="Hauteur des murs"
              value={venue.wallHeight}
              onChange={(v) => onVenue({ wallHeight: v })}
              min={LIMITS.wallHeightMin}
              max={LIMITS.wallHeightMax}
              unit="m"
              decimals={2}
            />
          </div>

          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {venue.shape === 'rect' && (
              <>
                <NumberField
                  label="Largeur"
                  value={rv.width}
                  onChange={setWidth}
                  min={0.8}
                  max={120}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label="Profondeur"
                  value={rv.depth}
                  onChange={setDepth}
                  min={0.8}
                  max={120}
                  unit="m"
                  decimals={2}
                />
              </>
            )}
            {venue.shape === 'square' && (
              <div className="col-span-2">
                <NumberField
                  label="Côté"
                  value={rv.width}
                  onChange={setSide}
                  min={2}
                  max={110}
                  unit="m"
                  decimals={2}
                />
              </div>
            )}
            {venue.shape === 'circle' && (
              <div className="col-span-2">
                <NumberField
                  label="Diamètre"
                  value={rv.radius * 2}
                  onChange={setDiameter}
                  min={2.2}
                  max={110}
                  unit="m"
                  decimals={2}
                />
              </div>
            )}
            {venue.shape === 'polygon' && !isPolygonCustom && (
              <div className="col-span-2">
                <NumberField
                  label="Nombre de côtés"
                  value={polygonSides}
                  onChange={(v) =>
                    onVenue({
                      polygonSides: Math.max(3, Math.min(12, Math.round(v))),
                      polygonPoints: undefined
                    })
                  }
                  min={3}
                  max={12}
                  unit=""
                  decimals={0}
                />
              </div>
            )}
          </div>

          {venue.shape === 'polygon' && (
            <PolygonVertexEditor
              rv={rv}
              custom={isPolygonCustom}
              onPoints={(points) =>
                onVenue({ polygonPoints: points, polygonSides: points.length })
              }
              onReset={() => onVenue({ polygonPoints: undefined, polygonSides })}
            />
          )}

          <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
            {venue.shape === 'rect'
              ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · ratio ${fmt(rv.width / rv.depth, 2)} · périmètre ${fmt(rv.perimeter, 1)} m`
              : venue.shape === 'square'
                ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · périmètre ${fmt(rv.perimeter, 1)} m`
                : venue.shape === 'polygon'
                  ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · périmètre ${fmt(rv.perimeter, 1)} m · ${rv.polygonSides ?? 5} côtés${isPolygonCustom ? ' (sommets personnalisés)' : ''}`
                  : `Rayon ${fmt(rv.radius, 2)} m · périmètre ${fmt(rv.perimeter, 1)} m`}
          </p>
        </Collapsible>

        {/* Entrées */}
        <Collapsible
          title="Entrées"
          summary={doorsSummary}
          open={openSection === 'doors'}
          onToggle={sectionToggle('doors')}
        >
          {/* Liste des portes */}
          <div className="flex flex-wrap items-center gap-1.5">
            {venue.doors.map((d, i) => {
              const active = i === doorIdx;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setActiveDoorIndex(i)}
                  aria-pressed={active}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-bold transition-colors ${
                    active
                      ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                      : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                  }`}
                >
                  Entrée {i + 1}
                  <span
                    className="h-2 w-2 rounded-full border border-white/20"
                    style={{ backgroundColor: d.color }}
                  />
                </button>
              );
            })}
            {venue.doors.length < LIMITS.maxDoors && (
              <button
                type="button"
                onClick={addDoor}
                title="Ajouter une entrée"
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-dark-600 px-2.5 py-1.5 text-[10px] font-bold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
              >
                <Plus className="h-3 w-3" />
                Ajouter
              </button>
            )}
            {venue.doors.length > 1 && (
              <button
                type="button"
                onClick={removeDoor}
                title="Supprimer l'entrée active"
                className="ml-auto rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-3">
            <DoorPlanPicker
              venue={venue}
              activeIndex={doorIdx}
              onSelectDoor={setActiveDoorIndex}
              onDoor={onDoor}
            />
            <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
              Cliquez sur le plan pour déplacer l'entrée active : le mur et la position
              s'ajustent. Les autres entrées restent visibles.
            </p>
          </div>

          {!isCircle && (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {getVenueWallIds(rv).map((wallId) => {
                const active = door.wall === wallId;
                return (
                  <button
                    key={wallId}
                    type="button"
                    onClick={() => onDoor({ wall: wallId })}
                    aria-pressed={active}
                    className={`min-w-0 rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'border-gold-400/50 bg-gold-400/15 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    <span className="block truncate">{getWallLabel(wallId)}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-3">
            <span className="text-[10px] font-semibold text-dark-400">Style d'entrée</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1">
              {DOOR_DESIGNS.map((design) => {
                const active = door.design === design.id;
                return (
                  <button
                    key={design.id}
                    type="button"
                    onClick={() => onDoor({ design: design.id })}
                    aria-pressed={active}
                    title={`Entrée ${design.label}`}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-0.5 py-2 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    <DoorGlyph design={design.id} />
                    {design.label}
                  </button>
                );
              })}
            </div>
          </div>

          {['portal', 'arch', 'tower'].includes(door.design) && (
            <>
              <div className="mt-3">
                <ColorField
                  label="Couleur de marque"
                  value={door.color}
                  onChange={(color) => onDoor({ color })}
                />
              </div>

              <div className="mt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-dark-400">
                    Enseigne du bandeau
                  </span>
                  <div className="flex rounded-lg border border-dark-800 bg-dark-950/60 p-0.5">
                    <button
                      type="button"
                      onClick={() => onDoor({ signAssetId: null })}
                      aria-pressed={!door.signAssetId}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                        !door.signAssetId
                          ? 'bg-gold-400/15 text-gold-400'
                          : 'text-dark-400 hover:text-dark-100'
                      }`}
                    >
                      Texte
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!door.signAssetId) setLogoPickerOpen(true);
                      }}
                      aria-pressed={!!door.signAssetId}
                      className={`rounded-md px-2 py-1 text-[10px] font-bold transition-colors ${
                        door.signAssetId
                          ? 'bg-gold-400/15 text-gold-400'
                          : 'text-dark-400 hover:text-dark-100'
                      }`}
                    >
                      Logo
                    </button>
                  </div>
                </div>

                {door.signAssetId && signAsset ? (
                  <div className="mt-2 flex items-center gap-2.5 rounded-xl border border-dark-700/70 bg-dark-950/60 p-2">
                    <div
                      className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg"
                      style={CHECKER_STYLE}
                    >
                      {signAssetData && (
                        <img
                          src={signAssetData}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] font-semibold text-dark-100">
                        {signAsset.name}
                      </p>
                      <div className="mt-0.5 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setLogoPickerOpen(true)}
                          className="text-[10px] font-semibold text-gold-400 hover:text-gold-300"
                        >
                          Remplacer
                        </button>
                        <button
                          type="button"
                          onClick={() => onDoor({ signAssetId: null })}
                          className="text-[10px] font-semibold text-dark-400 hover:text-red-400"
                        >
                          Retirer
                        </button>
                      </div>
                    </div>
                  </div>
                ) : door.signAssetId ? (
                  <button
                    type="button"
                    onClick={() => setLogoPickerOpen(true)}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-dark-600 px-3 py-2.5 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Choisir un logo
                  </button>
                ) : (
                  <>
                    <input
                      type="text"
                      value={door.sign}
                      maxLength={42}
                      placeholder="Ex. VILLAGE MAGGI"
                      onChange={(e) => onDoor({ sign: e.target.value })}
                      className="mt-2 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-[13px] font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-400 focus:border-gold-400/60"
                    />
                    <div className="mt-2.5">
                      <ColorField
                        label="Couleur du texte"
                        value={door.textColor}
                        onChange={(textColor) => onDoor({ textColor })}
                      />
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {door.design === 'svg' && (
            <div className="mt-3">
              <span className="text-[10px] font-semibold text-dark-400">
                Portail vectoriel SVG (Illustrator)
              </span>
              {door.svgAssetId && assetData[door.svgAssetId] ? (
                <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-dark-700/70 bg-dark-950/60 p-2">
                  <div
                    className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg"
                    style={CHECKER_STYLE}
                  >
                    <img
                      src={assetData[door.svgAssetId]}
                      alt="Portail SVG"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-dark-200">
                      Portail SVG importé
                    </p>
                    <p className="text-[10px] leading-relaxed text-dark-400">
                      Extrudé en volume (18 cm) : formes pleines et couleurs conservées.
                    </p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => svgInputRef.current?.click()}
                        className="text-[10px] font-semibold text-gold-400 hover:text-gold-300"
                      >
                        Remplacer
                      </button>
                      <button
                        type="button"
                        onClick={() => onDoor({ svgAssetId: null })}
                        className="text-[10px] font-semibold text-dark-400 hover:text-red-400"
                      >
                        Retirer
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={svgBusy}
                  onClick={() => svgInputRef.current?.click()}
                  className="mt-1.5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-dark-600 bg-dark-950/40 px-3 py-3 text-[11px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400 disabled:opacity-60"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {svgBusy ? 'Import du SVG…' : 'Importer un portail SVG'}
                </button>
              )}
              <input
                ref={svgInputRef}
                type="file"
                accept="image/svg+xml,.svg"
                className="hidden"
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.currentTarget.value = '';
                  importDoorSvg(files);
                }}
              />
              {door.svgAssetId && (
                <div className="mt-2.5">
                  <NumberField
                    label="Hauteur du portail"
                    value={door.svgHeight ?? 2.6}
                    onChange={(v) => onDoor({ svgHeight: v })}
                    min={LIMITS.doorSvgHeightMin}
                    max={LIMITS.doorSvgHeightMax}
                    unit="m"
                    decimals={2}
                  />
                </div>
              )}
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                Dans Illustrator : textes convertis en contours, contours développés (formes
                pleines). Les dégradés et images bitmap ne sont pas extrudés (la couleur de
                marque prend le relais).
              </p>
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <NumberField
              label="Largeur de porte"
              value={door.width}
              onChange={(v) => onDoor({ width: v })}
              min={LIMITS.doorWidthMin}
              max={maxDoorWidth}
              unit="m"
              decimals={2}
            />
            <NumberField
              label="Hauteur de porte"
              value={door.height}
              onChange={(v) => onDoor({ height: v })}
              min={Math.min(LIMITS.doorHeightMin, Math.max(0.1, venue.wallHeight - 0.02))}
              max={Math.max(0.1, venue.wallHeight - 0.02)}
              unit="m"
              decimals={2}
            />
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[10px] font-semibold text-dark-400">
              <span>Position sur le mur</span>
              <span className="font-mono text-dark-300">{Math.round(offsetRatio * 100)} %</span>
            </div>
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={0.001}
              value={door.offset}
              onChange={(e) => onDoor({ offset: parseFloat(e.target.value) })}
              className="mt-2 w-full"
              aria-label="Position de la porte sur le mur"
            />
          </div>
        </Collapsible>

        {/* Finitions */}
        <Collapsible
          title="Finitions"
          summary={`${FLOOR_LABELS[venue.floor]} · ${WALL_LABELS[venue.walls]} · ${AMBIENCE_LABELS[ambience]}`}
          open={openSection === 'finish'}
          onToggle={sectionToggle('finish')}
        >
          <div className="space-y-3">
            <div>
              <span className="text-[11px] font-semibold text-dark-400">Sol</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(Object.keys(FLOOR_LABELS) as Array<keyof typeof FLOOR_LABELS>).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onVenue({ floor: id })}
                    aria-pressed={venue.floor === id}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                      venue.floor === id
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {FLOOR_LABELS[id]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] font-semibold text-dark-400">Murs</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(Object.keys(WALL_LABELS) as Array<keyof typeof WALL_LABELS>).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onVenue({ walls: id })}
                    aria-pressed={venue.walls === id}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                      venue.walls === id
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {WALL_LABELS[id]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] font-semibold text-dark-400">Ambiance lumineuse</span>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                {AMBIENCES.map((item) => {
                  const Icon = item.icon;
                  const active = ambience === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onAmbience(item.id)}
                      aria-pressed={active}
                      className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Collapsible>
      </div>

      <ConfirmDialog
        open={resetConfirm}
        title="Réinitialiser l’espace ?"
        description="La forme, les dimensions et les entrées reviennent aux valeurs de départ. Les panneaux existants sont réajustés sur la nouvelle forme. Vous pourrez annuler avec ⌘Z."
        cancelLabel="Garder mon espace"
        confirmLabel="Réinitialiser"
        onConfirm={() =>
          onReplaceVenue({
            ...DEFAULT_VENUE,
            doors: DEFAULT_VENUE.doors.map((d) => ({ ...d }))
          })
        }
        onClose={() => setResetConfirm(false)}
      />
      <AssetPickerModal
        open={logoPickerOpen}
        assets={assets}
        assetData={assetData}
        onPick={handlePickLogo}
        onClose={() => setLogoPickerOpen(false)}
        onImport={handleLogoImport}
      />
    </div>
  );
};

export default SetupWizard;
