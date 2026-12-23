import React, { useEffect, useRef, useState } from 'react';
import {
  Circle as CircleIcon,
  RectangleHorizontal,
  Square as SquareIcon,
  RotateCcw,
  Sun,
  Sunrise,
  Moon,
  Upload,
  Plus,
  Trash2,
  Image as ImageIcon,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  Ambience,
  AssetMeta,
  DEFAULT_DOOR,
  DEFAULT_VENUE,
  DoorDesign,
  DoorSpec,
  SpaceShape,
  VenueSpec,
  WallId
} from '../types';
import {
  clamp,
  DoorPlacement,
  getCirclePoint,
  getDoorOffsetRange,
  getDoorPlacement,
  getWallFrame,
  getWallIdsForShape,
  getWallLength,
  LIMITS,
  resolveVenue
} from '../geometry/room';
import { DOOR_DESIGNS } from '../panelMaterials';
import { NumberField, fmtNumber as fmt } from './NumberField';
import { CHECKER_STYLE } from './uiStyles';
import { Collapsible } from './Collapsible';
import { ColorField } from './ColorField';
import { AssetPickerModal } from './AssetPickerModal';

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

// ── Formulaire principal ───────────────────────────────────

const SHAPES: Array<{
  id: SpaceShape;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'rect', label: 'Rectangle', icon: RectangleHorizontal },
  { id: 'square', label: 'Carré', icon: SquareIcon },
  { id: 'circle', label: 'Cercle', icon: CircleIcon }
];

const WALL_OPTIONS: Array<{ wall: WallId; label: string }> = [
  { wall: 'n', label: 'Fond' },
  { wall: 's', label: 'Façade' },
  { wall: 'w', label: 'Gauche' },
  { wall: 'e', label: 'Droite' }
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
  // Accordéon exclusif : une seule section ouverte dans l'onglet Espace
  const [openSection, setOpenSection] = useState<'space' | 'doors' | 'finish' | null>('space');
  const sectionToggle = (id: 'space' | 'doors' | 'finish') => () =>
    setOpenSection((prev) => (prev === id ? null : id));

  const allWallIds = getWallIdsForShape(venue.shape);
  const allWallsHidden =
    allWallIds.length > 0 && allWallIds.every((w) => venue.hiddenWalls.includes(w));
  const toggleAllWalls = () =>
    onVenue({ hiddenWalls: allWallsHidden ? [] : [...allWallIds] });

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
      venue.shape === 'circle' ? 'circle' : door.wall === 'circle' ? 's' : door.wall;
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
    onVenue({ shape, ...(shape === 'square' ? { aspect: 1 } : {}) });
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
  const signAsset = door.signAssetId
    ? assets.find((a) => a.id === door.signAssetId) ?? null
    : null;
  const signAssetData = door.signAssetId ? assetData[door.signAssetId] : undefined;

  const doorWall: WallId = isCircle ? 'circle' : door.wall === 'circle' ? 's' : door.wall;
  const maxDoorWidth = isCircle
    ? Math.max(0.4, rv.perimeter * 0.8)
    : Math.max(0.4, Math.min(LIMITS.doorWidthMax, getWallLength(rv, doorWall) - 0.24));
  const designLabel = DOOR_DESIGNS.find((d) => d.id === door.design)?.label ?? door.design;
  const dimsSummary =
    venue.shape === 'rect'
      ? `${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m`
      : venue.shape === 'square'
        ? `${fmt(rv.width, 2)} m de côté`
        : `Ø ${fmt(rv.radius * 2, 2)} m`;
  const doorsSummary = `${venue.doors.length} entrée${venue.doors.length > 1 ? 's' : ''} · ${designLabel}`;

  return (
    <div className="flex flex-col">
      {/* En-tête */}
      <div className="border-b border-dark-700/60 p-5 pb-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
            Configuration
          </span>
          <button
            type="button"
            onClick={() =>
              onReplaceVenue({
                ...DEFAULT_VENUE,
                doors: DEFAULT_VENUE.doors.map((d) => ({ ...d }))
              })
            }
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400"
            title="Réinitialiser l'espace"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser
          </button>
        </div>
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-dark-50">Espace &amp; entrées</h2>
        <p className="mt-1 text-xs leading-relaxed text-dark-400">
          Forme, dimensions, portes et finitions — tout est personnalisable et mis à jour en
          direct.
        </p>
      </div>

      <div className="space-y-3 p-4">
        {/* Espace */}
        <Collapsible
          title="Espace"
          summary={`${fmt(rv.area, 1)} m² · ${dimsSummary} · H ${fmt(venue.wallHeight, 2)} m`}
          open={openSection === 'space'}
          onToggle={sectionToggle('space')}
        >
          <div className="grid grid-cols-3 gap-2">
            {SHAPES.map((shape) => {
              const Icon = shape.icon;
              const active = venue.shape === shape.id;
              return (
                <button
                  key={shape.id}
                  type="button"
                  onClick={() => setShape(shape.id)}
                  aria-pressed={active}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-2.5 text-[11px] font-semibold transition-all active:scale-95 ${
                    active
                      ? 'border-gold-400/60 bg-gold-400/10 text-gold-400 shadow-lg shadow-gold-500/10'
                      : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  {shape.label}
                </button>
              );
            })}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <NumberField
              label="Surface au sol"
              value={venue.area}
              onChange={(v) => onVenue({ area: v })}
              min={LIMITS.areaMin}
              max={LIMITS.areaMax}
              unit="m²"
              decimals={1}
            />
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
          </div>

          <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
            {venue.shape === 'rect'
              ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · ratio ${fmt(rv.width / rv.depth, 2)} · périmètre ${fmt(rv.perimeter, 1)} m`
              : venue.shape === 'square'
                ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · périmètre ${fmt(rv.perimeter, 1)} m`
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
            <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
              Cliquez sur le plan pour déplacer l'entrée active : le mur et la position
              s'ajustent. Les autres entrées restent visibles.
            </p>
          </div>

          {!isCircle && (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {WALL_OPTIONS.map((opt) => {
                const active = door.wall === opt.wall;
                return (
                  <button
                    key={opt.wall}
                    type="button"
                    onClick={() => onDoor({ wall: opt.wall })}
                    aria-pressed={active}
                    className={`rounded-lg border px-1.5 py-1.5 text-[10px] font-semibold transition-colors ${
                      active
                        ? 'border-gold-400/50 bg-gold-400/15 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="mt-3">
            <span className="text-[10px] font-semibold text-dark-500">Style d'entrée</span>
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
                    className={`flex flex-col items-center gap-1 rounded-xl border px-0.5 py-2 text-[9px] font-semibold transition-colors ${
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
                <span className="text-[10px] font-semibold text-dark-500">
                  Enseigne du bandeau
                </span>
                {door.signAssetId && signAsset ? (
                  <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-dark-700/70 bg-dark-950/60 p-2">
                    <div
                      className="h-12 w-12 flex-shrink-0 overflow-hidden rounded-lg"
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
                      <p className="truncate text-[11px] font-semibold text-dark-200">
                        {signAsset.name}
                      </p>
                      <p className="text-[9px] text-dark-500">
                        Logo sur le bandeau · fond couleur de marque
                      </p>
                      <div className="mt-1.5 flex items-center gap-3">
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
                ) : (
                  <>
                    <input
                      type="text"
                      value={door.sign}
                      maxLength={42}
                      placeholder="Ex. VILLAGE MAGGI"
                      onChange={(e) => onDoor({ sign: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-sm font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-600 focus:border-gold-400/60"
                    />
                    <div className="mt-2.5">
                      <ColorField
                        label="Couleur du texte"
                        value={door.textColor}
                        onChange={(textColor) => onDoor({ textColor })}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setLogoPickerOpen(true)}
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-dark-700/70 bg-dark-900 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      <ImageIcon className="h-3 w-3" />
                      Utiliser un logo / une image à la place du texte
                    </button>
                  </>
                )}
              </div>
            </>
          )}

          {door.design === 'svg' && (
            <div className="mt-3">
              <span className="text-[10px] font-semibold text-dark-500">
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
                    <p className="text-[9px] leading-relaxed text-dark-500">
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
              <p className="mt-2 text-[9px] leading-relaxed text-dark-500">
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

        {/* Finitions & ambiance */}
        <Collapsible
          title="Finitions & ambiance"
          summary={`${FLOOR_LABELS[venue.floor]} · ${WALL_LABELS[venue.walls]} · ${AMBIENCE_LABELS[ambience]}${allWallsHidden ? ' · murs masqués' : ''}`}
          open={openSection === 'finish'}
          onToggle={sectionToggle('finish')}
        >
          <div className="space-y-3">
            {/* Murs de la pièce : un seul clic masque tous les murs, quelle que soit la forme */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-dark-700/60 bg-dark-950/40 px-3 py-2">
              <div className="min-w-0">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-dark-300">
                  {allWallsHidden ? (
                    <EyeOff className="h-3.5 w-3.5 flex-shrink-0 text-gold-400" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 flex-shrink-0 text-dark-400" />
                  )}
                  Murs de la pièce
                </span>
                <p className="text-[9px] leading-snug text-dark-500">
                  {allWallsHidden
                    ? 'Masqués : les panneaux font le mur (tailles conservées).'
                    : 'Visibles derrière les panneaux. Un clic masque tous les murs.'}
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
            <div>
              <span className="text-[10px] font-semibold text-dark-500">Sol</span>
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
              <span className="text-[10px] font-semibold text-dark-500">Murs</span>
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
              <span className="text-[10px] font-semibold text-dark-500">Ambiance lumineuse</span>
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
