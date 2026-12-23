import React, { useRef, useState } from 'react';
import {
  Circle as CircleIcon,
  RectangleHorizontal,
  Square as SquareIcon,
  RotateCcw,
  Sun,
  Sunrise,
  Moon,
  Upload
} from 'lucide-react';
import {
  Ambience,
  AssetMeta,
  DEFAULT_VENUE,
  DoorDesign,
  DoorSpec,
  SpaceShape,
  VenueSpec,
  WallId
} from '../types';
import {
  clamp,
  getCirclePoint,
  getDoorOffsetRange,
  getDoorPlacement,
  getWallFrame,
  resolveVenue
} from '../geometry/room';
import { DOOR_COLORS, DOOR_DESIGNS } from '../panelMaterials';
import { NumberField, fmtNumber as fmt } from './NumberField';
import { CHECKER_STYLE } from './uiStyles';

// ─────────────────────────────────────────────────────────────
//  Assistant — Étape 1 : la pièce (forme, surface, porte, finitions)
// ─────────────────────────────────────────────────────────────

interface SetupWizardProps {
  venue: VenueSpec;
  ambience: Ambience;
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
    className="h-6 w-6"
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

// ── Sélecteur de porte au plan (cliquer = placer la porte) ──

const PLAN_W = 200;
const PLAN_H = 140;
const PLAN_PAD = 16;

const DoorPlanPicker: React.FC<{
  venue: VenueSpec;
  onDoor: (patch: Partial<DoorSpec>) => void;
}> = ({ venue, onDoor }) => {
  const rv = resolveVenue(venue);
  const dp = getDoorPlacement(rv);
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

  // Segment de porte + flèche d'entrée
  let p0: [number, number];
  let p1: [number, number];
  let center: [number, number];
  let inward: [number, number];
  let tangent: [number, number];

  if (isCircle) {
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

  return (
    <svg
      viewBox={`0 0 ${PLAN_W} ${PLAN_H}`}
      preserveAspectRatio="none"
      onClick={handleClick}
      role="img"
      aria-label="Plan de la pièce — cliquez pour déplacer la porte"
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

      <line
        x1={s0[0]}
        y1={s0[1]}
        x2={s1[0]}
        y2={s1[1]}
        stroke="#ffc300"
        strokeWidth={4}
        strokeLinecap="round"
      />
      <circle cx={cSvg[0]} cy={cSvg[1]} r={5} fill="#ffc300" />
      <polygon
        points={`${apex[0]},${apex[1]} ${baseA[0]},${baseA[1]} ${baseB[0]},${baseB[1]}`}
        fill="#ffc300"
        opacity={0.85}
      />
    </svg>
  );
};

// ── Section repliable visuelle ─────────────────────────────

const Section: React.FC<{ title: string; hint?: string; children: React.ReactNode }> = ({
  title,
  hint,
  children
}) => (
  <section>
    <div className="flex items-baseline justify-between gap-2">
      <h3 className="text-[11px] font-bold uppercase tracking-wider text-dark-300">{title}</h3>
      {hint && <span className="text-[10px] text-dark-500">{hint}</span>}
    </div>
    <div className="mt-3">{children}</div>
  </section>
);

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

export const SetupWizard: React.FC<SetupWizardProps> = ({
  venue,
  ambience,
  assetData,
  importFiles,
  onVenue,
  onReplaceVenue,
  onAmbience
}) => {
  const rv = resolveVenue(venue);
  const svgInputRef = useRef<HTMLInputElement>(null);
  const [svgBusy, setSvgBusy] = useState(false);

  const onDoor = (patch: Partial<DoorSpec>) =>
    onVenue({ door: { ...venue.door, ...patch } });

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
          svgHeight: venue.door.svgHeight ?? Math.max(2.4, venue.wallHeight)
        });
      }
    } finally {
      setSvgBusy(false);
    }
  };

  const range = getDoorOffsetRange(rv, venue.door);
  const offsetRatio =
    (venue.door.offset - range.min) / Math.max(0.0001, range.max - range.min);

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

  return (
    <div className="flex flex-col">
      {/* En-tête */}
      <div className="border-b border-dark-700/60 p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-400">
            Étape 1 · Espace
          </span>
          <button
            type="button"
            onClick={() => onReplaceVenue({ ...DEFAULT_VENUE, door: { ...DEFAULT_VENUE.door } })}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400"
            title="Réinitialiser l'espace (20 m², rectangle)"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser
          </button>
        </div>
        <h2 className="mt-1.5 text-lg font-bold tracking-tight text-dark-50">La pièce</h2>
        <p className="mt-1 text-xs leading-relaxed text-dark-400">
          Forme, surface et porte : tout se met à jour en direct dans l'aperçu 3D.
        </p>
      </div>

      <div className="space-y-6 p-5">
        {/* Forme */}
        <Section title="Forme de l'espace">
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
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-semibold transition-all active:scale-95 ${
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
        </Section>

        {/* Surface & dimensions */}
        <Section title="Surface & dimensions" hint={`Périmètre ${fmt(rv.perimeter, 1)} m`}>
          <NumberField
            label="Surface au sol"
            value={venue.area}
            onChange={(v) => onVenue({ area: v })}
            min={4}
            max={400}
            unit="m²"
            decimals={1}
          />

          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {venue.shape === 'rect' && (
              <>
                <NumberField
                  label="Largeur"
                  value={rv.width}
                  onChange={setWidth}
                  min={1.2}
                  max={30}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label="Profondeur"
                  value={rv.depth}
                  onChange={setDepth}
                  min={1.2}
                  max={30}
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
                  max={20}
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
                  max={22}
                  unit="m"
                  decimals={2}
                />
              </div>
            )}
          </div>

          <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
            {venue.shape === 'rect'
              ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m · ratio ${fmt(rv.width / rv.depth, 2)}`
              : venue.shape === 'square'
                ? `Emprise ${fmt(rv.width, 2)} × ${fmt(rv.depth, 2)} m`
                : `Rayon ${fmt(rv.radius, 2)} m · emprise ${fmt(rv.radius * 2, 2)} m`}
          </p>
        </Section>

        {/* Hauteur */}
        <Section title="Hauteur des murs">
          <NumberField
            label="Hauteur sous plafond"
            value={venue.wallHeight}
            onChange={(v) => onVenue({ wallHeight: v })}
            min={2}
            max={6}
            unit="m"
            decimals={2}
          />
        </Section>

        {/* Porte */}
        <Section title="Porte d'entrée" hint={isCircle ? 'Mur circulaire' : WALL_OPTIONS.find((w) => w.wall === venue.door.wall)?.label}>
          <DoorPlanPicker venue={venue} onDoor={onDoor} />
          <p className="mt-2 text-[10px] leading-relaxed text-dark-500">
            Cliquez sur le plan pour déplacer la porte : le mur et la position s'ajustent.
          </p>

          {!isCircle && (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {WALL_OPTIONS.map((opt) => {
                const active = venue.door.wall === opt.wall;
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
                const active = venue.door.design === design.id;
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

          {['portal', 'arch', 'tower'].includes(venue.door.design) && (
            <>
              <div className="mt-3">
                <span className="text-[10px] font-semibold text-dark-500">Couleur de marque</span>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {DOOR_COLORS.map((color) => {
                    const active = venue.door.color.toLowerCase() === color.toLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => onDoor({ color })}
                        aria-pressed={active}
                        aria-label={`Couleur ${color}`}
                        title={color}
                        className={`h-7 w-7 rounded-full border transition-transform hover:scale-105 ${
                          active
                            ? 'border-gold-400 ring-2 ring-gold-400/40'
                            : 'border-dark-600'
                        }`}
                        style={{ backgroundColor: color }}
                      />
                    );
                  })}
                  <label
                    className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-dark-500 text-[10px] font-bold text-dark-300 hover:border-gold-400/60 hover:text-gold-400"
                    title="Couleur personnalisée"
                  >
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{ backgroundColor: venue.door.color }}
                    />
                    <input
                      type="color"
                      value={venue.door.color}
                      onChange={(e) => onDoor({ color: e.target.value })}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      aria-label="Couleur personnalisée"
                    />
                  </label>
                </div>
              </div>

              <label className="mt-3 block">
                <span className="text-[10px] font-semibold text-dark-500">
                  Enseigne du bandeau
                </span>
                <input
                  type="text"
                  value={venue.door.sign}
                  maxLength={42}
                  placeholder="Ex. VILLAGE MAGGI"
                  onChange={(e) => onDoor({ sign: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-sm font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-600 focus:border-gold-400/60"
                />
              </label>
            </>
          )}

          {venue.door.design === 'svg' && (
            <div className="mt-3">
              <span className="text-[10px] font-semibold text-dark-500">
                Portail vectoriel SVG (Illustrator)
              </span>
              {venue.door.svgAssetId && assetData[venue.door.svgAssetId] ? (
                <div className="mt-1.5 flex items-center gap-2.5 rounded-xl border border-dark-700/70 bg-dark-950/60 p-2">
                  <div
                    className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg"
                    style={CHECKER_STYLE}
                  >
                    <img
                      src={assetData[venue.door.svgAssetId]}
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
              {venue.door.svgAssetId && (
                <div className="mt-2.5">
                  <NumberField
                    label="Hauteur du portail"
                    value={venue.door.svgHeight ?? 2.6}
                    onChange={(v) => onDoor({ svgHeight: v })}
                    min={1.6}
                    max={4.5}
                    unit="m"
                    decimals={2}
                  />
                </div>
              )}
              <p className="mt-2 text-[9px] leading-relaxed text-dark-500">
                Dans Illustrator : textes convertis en contours, contours développés
                (formes pleines). Les dégradés et images bitmap ne sont pas extrudés
                (la couleur de marque prend le relais).
              </p>
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <NumberField
              label="Largeur de porte"
              value={venue.door.width}
              onChange={(v) => onDoor({ width: v })}
              min={0.6}
              max={2.2}
              unit="m"
              decimals={2}
            />
            <NumberField
              label="Hauteur de porte"
              value={venue.door.height}
              onChange={(v) => onDoor({ height: v })}
              min={1.8}
              max={Math.max(1.8, venue.wallHeight - 0.2)}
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
              value={venue.door.offset}
              onChange={(e) => onDoor({ offset: parseFloat(e.target.value) })}
              className="mt-2 w-full"
              aria-label="Position de la porte sur le mur"
            />
          </div>
        </Section>

        {/* Finitions */}
        <Section title="Finitions">
          <div className="space-y-2.5">
            <div>
              <span className="text-[10px] font-semibold text-dark-500">Sol</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'concrete', label: 'Béton ciré' },
                    { id: 'oak', label: 'Chêne clair' },
                    { id: 'red', label: 'Tapis rouge' },
                    { id: 'dark', label: 'Sol noir' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onVenue({ floor: opt.id })}
                    aria-pressed={venue.floor === opt.id}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                      venue.floor === opt.id
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[10px] font-semibold text-dark-500">Murs</span>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'white', label: 'Blanc chaud' },
                    { id: 'warm', label: 'Sable' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onVenue({ walls: opt.id })}
                    aria-pressed={venue.walls === opt.id}
                    className={`rounded-xl border px-3 py-2 text-[11px] font-semibold transition-colors ${
                      venue.walls === opt.id
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* Ambiance */}
        <Section title="Ambiance lumineuse">
          <div className="grid grid-cols-3 gap-2">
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
        </Section>
      </div>
    </div>
  );
};

export default SetupWizard;
