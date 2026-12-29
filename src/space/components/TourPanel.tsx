import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Play,
  RotateCcw,
  Square,
  Trash2
} from 'lucide-react';
import { SavedView, SpaceProject, Tour, Waypoint } from '../types';
import {
  clampWaypointPosition,
  getTourExteriorMargin,
  buildTourPath,
  wallSegmentToWorld,
  TOUR_FOV_DEFAULT,
  TOUR_FOV_MIN,
  TOUR_FOV_MAX,
  TOUR_LOOKAHEAD_DEFAULT,
  TOUR_LOOKAHEAD_MIN,
  TOUR_LOOKAHEAD_MAX
} from '../geometry/tourMath';
import { FURNITURE_SPECS } from '../furniture';
import { resolveAnnex } from '../geometry/annexes';
import {
  getDoorPlacement,
  getRoomBounds,
  resolveVenue
} from '../geometry/room';
import { layoutRun } from '../geometry/panels';
import { NumberField, fmtNumber } from './NumberField';
import { getWallLabel } from './uiStyles';
import { Collapsible } from './Collapsible';
import { SidebarHeader } from './SidebarHeader';

interface TourPanelProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  onStartTour: () => void;
  onStopTour: () => void;
  tourActive: boolean;
  onApplyView: (view: SavedView) => void;
  /** Intégré dans Présenter : masque l'en-tête Visite pour éviter le doublon. */
  bare?: boolean;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export const TourPanel: React.FC<TourPanelProps> = ({
  project,
  mutateProject,
  onStartTour,
  onStopTour,
  tourActive,
  onApplyView,
  bare = false
}) => {
  const rv = resolveVenue(project.venue);
  const waypoints = project.tour.waypoints;
  const [selectedId, setSelectedId] = useState<string | null>(waypoints[0]?.id ?? null);
  const [drag, setDrag] = useState<{ id: string; x: number; z: number } | null>(null);
  const [openSettings, setOpenSettings] = useState<'settings' | 'views' | null>(null);
  const dragMovedRef = useRef(false);
  const dragStartRef = useRef<{ x: number; z: number } | null>(null);
  const suppressClickRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const selectedIndex = waypoints.findIndex((w) => w.id === selectedId);
  const selectedWp = selectedIndex >= 0 ? waypoints[selectedIndex] : null;
  const panelTargetId =
    selectedWp && selectedWp.target.kind === 'panel' ? selectedWp.target.id : '';

  // Positions affichées (bornées dans la pièce, avec le glisser en cours)
  const positions = waypoints.map((w) => {
    const wx = drag && drag.id === w.id ? drag.x : w.x;
    const wz = drag && drag.id === w.id ? drag.z : w.z;
    const [x, z] = clampWaypointPosition(rv, wx, wz);
    return { x, z };
  });
  const path = buildTourPath(positions);

  const bounds = getRoomBounds(rv);
  const pad = Math.max(0.35, Math.max(rv.width, rv.depth) * 0.06);
  // Le plan du parcours montre aussi l'extérieur : on peut y placer un point
  // de départ ou une étape hors de la pièce (parvis, façade, chemin).
  const ext = getTourExteriorMargin(rv);
  const view = {
    x: bounds.minX - ext - pad,
    y: bounds.minZ - ext - pad,
    w: bounds.maxX - bounds.minX + (ext + pad) * 2,
    h: bounds.maxZ - bounds.minZ + (ext + pad) * 2
  };
  const markerR = Math.max(0.1, view.w * 0.022);
  const markerFont = markerR * 1.1;
  const dotR = Math.max(0.04, markerR * 0.34);
  const furnitureItems = project.furniture ?? [];
  const freePanels = project.freePanels ?? [];
  const stands = project.stands ?? [];
  const annexes = project.annexes ?? [];

  const groupColor: Record<string, string> = {
    mobilier: '#5fb4ff',
    scene: '#ff9a55',
    circulation: '#7cd992',
    decor: '#c39bff'
  };
  const furnitureColor = (kind: string) =>
    groupColor[FURNITURE_SPECS[kind as keyof typeof FURNITURE_SPECS]?.group ?? 'mobilier'] ??
    '#5fb4ff';
  const furnitureLabel = (kind: string) =>
    FURNITURE_SPECS[kind as keyof typeof FURNITURE_SPECS]?.label ?? kind;
  const elemsOnMap = furnitureItems.length + freePanels.length + stands.length;

  const panelOptions = project.runs.flatMap((run) =>
    layoutRun(rv, run).placed.map((pp) => ({
      id: pp.panel.id,
      label: `#${pp.index + 1} · ${getWallLabel(run.wall)}`,
    }))
  );

  // ── Mutations ─────────────────────────────────────────────

  const setWaypoints = (updater: (wps: Waypoint[]) => Waypoint[]) => {
    if (tourActive) onStopTour();
    mutateProject((prev) => ({
      ...prev,
      tour: { ...prev.tour, waypoints: updater(prev.tour.waypoints) }
    }));
  };

  const patchTour = (patch: Partial<Tour>) => {
    if (tourActive) onStopTour();
    mutateProject((prev) => ({ ...prev, tour: { ...prev.tour, ...patch } }));
  };

  const addWaypointAt = (wx: number, wz: number) => {
    const [x, z] = clampWaypointPosition(rv, wx, wz);
    const wp: Waypoint = {
      id: `wp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      x: round3(x),
      z: round3(z),
      pauseMs: 1500,
      label: '',
      target: { kind: 'auto' }
    };
    setWaypoints((wps) => [...wps, wp]);
    setSelectedId(wp.id);
  };

  const patchSelected = (patch: Partial<Waypoint>) => {
    if (!selectedWp) return;
    setWaypoints((wps) => wps.map((w) => (w.id === selectedWp.id ? { ...w, ...patch } : w)));
  };

  const setSelectedTarget = (target: Waypoint['target']) => patchSelected({ target });

  const moveWaypoint = (id: string, dir: -1 | 1) => {
    setWaypoints((wps) => {
      const i = wps.findIndex((w) => w.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= wps.length) return wps;
      const next = [...wps];
      const [moved] = next.splice(i, 1);
      next.splice(j, 0, moved);
      return next;
    });
  };

  const removeWaypoint = (id: string) => {
    const i = waypoints.findIndex((w) => w.id === id);
    const next = waypoints.filter((w) => w.id !== id);
    setWaypoints(() => next);
    setSelectedId(next[Math.max(0, Math.min(i, next.length - 1))]?.id ?? null);
  };

  const clearTour = () => {
    setWaypoints(() => []);
    setSelectedId(null);
  };

  const renameView = (id: string, name: string) => {
    mutateProject((prev) => ({
      ...prev,
      views: prev.views.map((v) => (v.id === id ? { ...v, name } : v))
    }));
  };

  const deleteView = (id: string) => {
    mutateProject((prev) => ({ ...prev, views: prev.views.filter((v) => v.id !== id) }));
  };

  // ── Plan : clic pour ajouter, glisser pour déplacer ───────

  const clientToWorld = (clientX: number, clientY: number): [number, number] | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return [pt.x, pt.y];
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (tourActive) return;
    const w = clientToWorld(e.clientX, e.clientY);
    if (!w) return;
    addWaypointAt(w[0], w[1]);
  };

  const startDrag = (e: React.PointerEvent<SVGGElement>, wpId: string) => {
    e.stopPropagation();
    setSelectedId(wpId);
    if (tourActive) return;
    const idx = waypoints.findIndex((w) => w.id === wpId);
    const pos = positions[idx];
    if (!pos) return;
    setDrag({ id: wpId, x: pos.x, z: pos.z });
    dragStartRef.current = { x: pos.x, z: pos.z };
    dragMovedRef.current = false;
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const w = clientToWorld(e.clientX, e.clientY);
    if (!w) return;
    const [x, z] = clampWaypointPosition(rv, w[0], w[1]);
    const start = dragStartRef.current;
    if (start && Math.hypot(x - start.x, z - start.z) > Math.max(0.04, rv.width * 0.008)) {
      dragMovedRef.current = true;
    }
    setDrag({ id: drag.id, x, z });
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    const d = drag;
    const moved = dragMovedRef.current;
    setDrag(null);
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (moved) {
      setWaypoints((wps) =>
        wps.map((w) => (w.id === d.id ? { ...w, x: round3(d.x), z: round3(d.z) } : w))
      );
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 80);
    }
  };

  // ── Rendu ─────────────────────────────────────────────────

  return (
    <div className="flex flex-col">
      {!bare && (
        <SidebarHeader
          eyebrow="Présenter"
          title="Vues & parcours"
          description="Tracez un parcours POV sur le plan, puis prévisualisez-le comme un client."
          action={
            waypoints.length > 0 ? (
              <button
                type="button"
                onClick={clearTour}
                title="Effacer tous les points du parcours"
                className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-red-500/40 hover:text-red-400"
              >
                <Trash2 className="h-3 w-3" />
                Effacer
              </button>
            ) : undefined
          }
        />
      )}

      <div className="space-y-3 px-4 pb-4 pt-4">
        {/* Plan du parcours */}
        <div className="overflow-hidden rounded-2xl border border-dark-800 bg-dark-950/50">
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-dark-200">
              Parcours POV
            </span>
            <span className="font-mono text-[10px] text-dark-400">
              {waypoints.length} point{waypoints.length > 1 ? 's' : ''}
              {path.total > 0 ? ` · ${fmtNumber(path.total, 1)} m` : ''}
            </span>
          </div>
          <svg
            ref={svgRef}
            viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
            preserveAspectRatio="xMidYMid meet"
            onClick={handleSvgClick}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            role="img"
            aria-label="Plan du parcours · cliquez pour ajouter un point, glissez pour déplacer"
            className="block w-full touch-none select-none border-y border-dark-800/80 bg-dark-950/70"
            style={{ aspectRatio: `${view.w} / ${view.h}`, cursor: drag ? 'grabbing' : 'crosshair' }}
          >
            {/* Contour de la pièce */}
            {rv.shape === 'circle' ? (
              <circle
                cx={0}
                cy={0}
                r={rv.radius}
                fill="rgba(255,195,0,0.035)"
                stroke="#52452f"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            ) : rv.shape === 'polygon' && rv.polygonPoints ? (
              <polygon
                points={rv.polygonPoints.map((p) => `${p.x},${p.z}`).join(' ')}
                fill="rgba(255,195,0,0.035)"
                stroke="#52452f"
                strokeWidth={2}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : (
              <rect
                x={-rv.width / 2}
                y={-rv.depth / 2}
                width={rv.width}
                height={rv.depth}
                fill="rgba(255,195,0,0.035)"
                stroke="#52452f"
                strokeWidth={2}
                vectorEffect="non-scaling-stroke"
              />
            )}

            {/* Bandes de panneaux */}
            {project.runs.map((run) =>
              layoutRun(rv, run).placed.map((pp) => {
                const seg = wallSegmentToWorld(rv, run.wall, pp.sStart, pp.sEnd);
                return (
                  <line
                    key={`${run.wall}-${pp.panel.id}`}
                    x1={seg.x1}
                    y1={seg.z1}
                    x2={seg.x2}
                    y2={seg.z2}
                    stroke="#b89140"
                    strokeWidth={5}
                    strokeLinecap="butt"
                    vectorEffect="non-scaling-stroke"
                    opacity={0.6}
                  />
                );
              })
            )}

            {/* Entrées */}
            {rv.doors.map((door, i) => {
              const dp = getDoorPlacement(rv, door);
              const seg = wallSegmentToWorld(
                rv,
                dp.isCircle ? 'circle' : dp.wall,
                dp.start,
                dp.end
              );
              return (
                <line
                  key={`door-${i}`}
                  x1={seg.x1}
                  y1={seg.z1}
                  x2={seg.x2}
                  y2={seg.z2}
                  stroke="#e0512e"
                  strokeWidth={6}
                  strokeLinecap="butt"
                  vectorEffect="non-scaling-stroke"
                  opacity={0.85}
                />
              );
            })}

            {/* Espaces annexes (repères de contexte) */}
            {annexes.map((anx) => {
              const arv = resolveAnnex(anx);
              return (
                <g
                  key={`anx-${anx.id}`}
                  transform={`translate(${anx.x} ${anx.z})`}
                  pointerEvents="none"
                >
                  {arv.shape === 'circle' ? (
                    <circle
                      cx={0}
                      cy={0}
                      r={arv.radius}
                      fill="rgba(120,150,180,0.04)"
                      stroke="#4c5a6b"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : arv.shape === 'polygon' && arv.polygonPoints ? (
                    <polygon
                      points={arv.polygonPoints.map((p) => `${p.x},${p.z}`).join(' ')}
                      fill="rgba(120,150,180,0.04)"
                      stroke="#4c5a6b"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  ) : (
                    <rect
                      x={-arv.width / 2}
                      y={-arv.depth / 2}
                      width={arv.width}
                      height={arv.depth}
                      fill="rgba(120,150,180,0.04)"
                      stroke="#4c5a6b"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      vectorEffect="non-scaling-stroke"
                    />
                  )}
                </g>
              );
            })}

            {/* Éléments de la scène : empreintes et points de repère */}
            {elemsOnMap > 0 && (
              <g className="tour-elements">
                {furnitureItems.map((f) => {
                  const color = furnitureColor(f.kind);
                  return (
                    <g
                      key={`fur-${f.id}`}
                      transform={`rotate(${(((f.rotation ?? 0) * 180) / Math.PI).toFixed(1)} ${f.x} ${f.z})`}
                    >
                      <title>{furnitureLabel(f.kind)}</title>
                      <rect
                        x={f.x - Math.max(0.06, f.width) / 2}
                        y={f.z - Math.max(0.06, f.depth) / 2}
                        width={Math.max(0.06, f.width)}
                        height={Math.max(0.06, f.depth)}
                        rx={Math.min(0.16, Math.min(f.width, f.depth) * 0.22)}
                        fill={color}
                        fillOpacity={0.15}
                        stroke={color}
                        strokeOpacity={0.7}
                        strokeWidth={1}
                        vectorEffect="non-scaling-stroke"
                      />
                    </g>
                  );
                })}
                {furnitureItems.map((f) => (
                  <circle
                    key={`furd-${f.id}`}
                    cx={f.x}
                    cy={f.z}
                    r={dotR}
                    fill={furnitureColor(f.kind)}
                    stroke="#12100c"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                ))}
                {freePanels.map((fp) => (
                  <g
                    key={`fp-${fp.id}`}
                    transform={`rotate(${(((fp.rotation ?? 0) * 180) / Math.PI).toFixed(1)} ${fp.x} ${fp.z})`}
                  >
                    <title>{fp.label?.trim() || 'Panneau libre'}</title>
                    <rect
                      x={fp.x - Math.max(0.06, fp.width) / 2}
                      y={fp.z - Math.max(0.05, fp.depth) / 2}
                      width={Math.max(0.06, fp.width)}
                      height={Math.max(0.05, fp.depth)}
                      fill="#4fd1c5"
                      fillOpacity={0.2}
                      stroke="#4fd1c5"
                      strokeOpacity={0.85}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
                {freePanels.map((fp) => (
                  <circle
                    key={`fpd-${fp.id}`}
                    cx={fp.x}
                    cy={fp.z}
                    r={dotR}
                    fill="#4fd1c5"
                    stroke="#12100c"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                ))}
                {stands.map((st) => (
                  <g
                    key={`st-${st.id}`}
                    transform={`rotate(${(((st.rotation ?? 0) * 180) / Math.PI).toFixed(1)} ${st.x} ${st.z})`}
                  >
                    <title>{st.name?.trim() || 'Stand'}</title>
                    <rect
                      x={st.x - Math.max(0.08, st.width) / 2}
                      y={st.z - Math.max(0.08, st.depth) / 2}
                      width={Math.max(0.08, st.width)}
                      height={Math.max(0.08, st.depth)}
                      fill="#f472b6"
                      fillOpacity={0.16}
                      stroke="#f472b6"
                      strokeOpacity={0.8}
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                ))}
                {stands.map((st) => (
                  <circle
                    key={`std-${st.id}`}
                    cx={st.x}
                    cy={st.z}
                    r={dotR}
                    fill="#f472b6"
                    stroke="#12100c"
                    strokeWidth={1}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                  />
                ))}
              </g>
            )}

            {/* Chemin lissé */}
            {path.points.length > 1 && (
              <polyline
                points={path.points.map((p) => `${p.x},${p.z}`).join(' ')}
                fill="none"
                stroke="#ffc300"
                strokeWidth={2}
                strokeDasharray="5 4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                opacity={0.8}
              />
            )}

            {/* Points de passage */}
            {waypoints.map((wp, i) => {
              const pos = positions[i];
              const active = wp.id === selectedId;
              return (
                <g
                  key={wp.id}
                  onPointerDown={(e) => startDrag(e, wp.id)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedId(wp.id);
                  }}
                  style={{ cursor: 'grab' }}
                >
                  <circle
                    cx={pos.x}
                    cy={pos.z}
                    r={markerR}
                    fill={active ? '#ffc300' : '#241f18'}
                    stroke={active ? '#fff3c9' : '#ffc300'}
                    strokeWidth={active ? 2 : 1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                  <text
                    x={pos.x}
                    y={pos.z + markerFont * 0.36}
                    textAnchor="middle"
                    fontSize={markerFont}
                    fontWeight="800"
                    fill={active ? '#17130c' : '#ffc300'}
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    {i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-dark-800/70 px-3.5 py-2 text-[10px] font-semibold text-dark-400">
            {furnitureItems.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: '#5fb4ff' }}
                />
                Mobilier
              </span>
            )}
            {freePanels.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: '#4fd1c5' }}
                />
                Panneaux libres
              </span>
            )}
            {stands.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{ background: '#f472b6' }}
                />
                Stands
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-3 rounded-full"
                style={{ background: '#b89140' }}
              />
              Panneaux muraux
            </span>
            <span className="inline-flex items-center gap-1">
              <span
                aria-hidden="true"
                className="inline-block h-0.5 w-3 rounded-full"
                style={{ background: '#e0512e' }}
              />
              Entrées
            </span>
            {annexes.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 rounded-sm border border-dashed"
                  style={{ borderColor: '#4c5a6b' }}
                />
                Annexes
              </span>
            )}
          </div>
          <p className="border-t border-dark-800/70 px-3.5 py-2 text-[10px] leading-relaxed text-dark-400">
            Cliquez sur le plan pour ajouter un point, glissez-le pour déplacer. Les éléments de
            la scène sont repérés par leur empreinte et un point coloré : posez vos points autour
            pour savoir où passer.
          </p>
        </div>

        {/* Aperçu POV — action principale, juste sous le plan */}
        {tourActive ? (
          <button
            type="button"
            onClick={onStopTour}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-300 transition-colors hover:bg-red-500/20"
          >
            <Square className="h-3.5 w-3.5" />
            Arrêter l'aperçu
          </button>
        ) : (
          <button
            type="button"
            onClick={onStartTour}
            disabled={waypoints.length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold-400 px-4 py-2.5 text-xs font-bold text-dark-950 shadow-lg shadow-gold-500/20 transition-all hover:bg-gold-300 active:scale-95 disabled:cursor-default disabled:bg-dark-800 disabled:text-dark-400 disabled:shadow-none"
          >
            <Play className="h-3.5 w-3.5" />
            {waypoints.length === 0 ? 'Ajoutez un point sur le plan' : "Lancer l'aperçu POV"}
          </button>
        )}

        {/* Liste des points */}
        {waypoints.length > 0 && (
          <div className="space-y-1.5">
            {waypoints.map((wp, i) => {
              const active = wp.id === selectedId;
              return (
                <div
                  key={wp.id}
                  className={`flex items-center gap-1 rounded-xl border px-2 py-1.5 transition-colors ${
                    active
                      ? 'border-gold-400/50 bg-gold-400/10'
                      : 'border-dark-700/60 bg-dark-950/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(wp.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <span
                      className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-[10px] font-black ${
                        active ? 'bg-gold-400 text-dark-950' : 'bg-dark-800 text-gold-400'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span
                      className={`truncate text-[11px] font-semibold ${
                        active ? 'text-gold-300' : 'text-dark-200'
                      }`}
                    >
                      {wp.label?.trim() || `Point ${i + 1}`}
                    </span>
                    <span className="ml-auto flex-shrink-0 font-mono text-[10px] text-dark-400">
                      {wp.pauseMs > 0 ? `${fmtNumber(wp.pauseMs / 1000, 1)} s` : '—'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWaypoint(wp.id, -1)}
                    disabled={i === 0}
                    title="Monter le point"
                    aria-label="Monter le point"
                    className="rounded-lg p-1 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWaypoint(wp.id, 1)}
                    disabled={i === waypoints.length - 1}
                    title="Descendre le point"
                    aria-label="Descendre le point"
                    className="rounded-lg p-1 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400 disabled:opacity-30"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeWaypoint(wp.id)}
                    title="Supprimer le point"
                    aria-label="Supprimer le point"
                    className="rounded-lg p-1 text-dark-400 transition-colors hover:bg-dark-800 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Éditeur du point sélectionné */}
        {selectedWp && (
          <div className="rounded-2xl border border-dark-700/60 bg-dark-950/35 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-dark-300">
                Point {selectedIndex + 1}
              </span>
              <span className="font-mono text-[10px] text-dark-400">
                {fmtNumber(selectedWp.x, 2)} ; {fmtNumber(selectedWp.z, 2)} m
              </span>
            </div>

            <div className="mt-2.5 flex flex-col gap-2.5">
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Libellé (optionnel)</span>
                <input
                  type="text"
                  value={selectedWp.label ?? ''}
                  maxLength={32}
                  placeholder={`Point ${selectedIndex + 1}`}
                  onChange={(e) => patchSelected({ label: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
                />
              </label>
              <NumberField
                label="Pause sur ce point"
                value={selectedWp.pauseMs / 1000}
                onChange={(v) => patchSelected({ pauseMs: Math.round(Math.max(0, v) * 1000) })}
                min={0}
                max={10}
                unit="s"
                decimals={1}
              />
              <div className="min-w-0">
                <span className="text-[10px] font-semibold text-dark-400">Regard</span>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {(
                    [
                      ['auto', 'Auto', true],
                      ['panel', 'Panneau', panelOptions.length > 0],
                      ['point', 'Point', true],
                      ['stand', 'Stand', project.stands.length > 0]
                    ] as Array<[Waypoint['target']['kind'], string, boolean]>
                  )
                    .filter(([, , available]) => available)
                    .map(([kind, label]) => {
                      const active = selectedWp.target.kind === kind;
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => {
                            if (kind === 'auto') setSelectedTarget({ kind: 'auto' });
                            else if (kind === 'panel')
                              setSelectedTarget({
                                kind: 'panel',
                                id:
                                  selectedWp.target.kind === 'panel'
                                    ? selectedWp.target.id
                                    : panelOptions[0].id
                              });
                            else if (kind === 'point')
                              setSelectedTarget({ kind: 'point', x: 0, z: 0 });
                            else
                              setSelectedTarget({
                                kind: 'stand',
                                id:
                                  selectedWp.target.kind === 'stand'
                                    ? selectedWp.target.id
                                    : project.stands[0].id
                              });
                          }}
                          aria-pressed={active}
                          className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/15 text-gold-400'
                              : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                </div>
              </div>
            </div>

            {selectedWp.target.kind === 'panel' && (
              <label className="mt-2.5 block">
                <span className="text-[10px] font-semibold text-dark-400">Panneau visé</span>
                <select
                  value={panelTargetId}
                  onChange={(e) => setSelectedTarget({ kind: 'panel', id: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-dark-700/70 bg-dark-950/70 px-3 py-2 text-xs font-semibold text-dark-50 outline-none focus:border-gold-400/60"
                >
                  {!panelOptions.some((p) => p.id === panelTargetId) && (
                    <option value={panelTargetId}>Panneau supprimé</option>
                  )}
                  {panelOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {selectedWp.target.kind === 'point' && (
              <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                <NumberField
                  label="Point visé · X"
                  value={selectedWp.target.x}
                  onChange={(v) =>
                    setSelectedTarget({
                      kind: 'point',
                      x: round3(v),
                      z: (selectedWp.target as { x: number; z: number }).z
                    })
                  }
                  min={-120}
                  max={120}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label="Point visé · Z"
                  value={selectedWp.target.z}
                  onChange={(v) =>
                    setSelectedTarget({
                      kind: 'point',
                      x: (selectedWp.target as { x: number; z: number }).x,
                      z: round3(v)
                    })
                  }
                  min={-120}
                  max={120}
                  unit="m"
                  decimals={2}
                />
              </div>
            )}

            <p className="mt-2 text-[10px] leading-snug text-dark-400">
              {selectedWp.target.kind === 'auto'
                ? 'Le regard suit automatiquement la direction du chemin.'
                : selectedWp.target.kind === 'panel'
                  ? 'La caméra tourne son regard vers le panneau choisi en arrivant sur ce point.'
                  : selectedWp.target.kind === 'stand'
                    ? 'La caméra tourne son regard vers le stand choisi.'
                    : 'La caméra regarde ce point de la pièce en arrivant (coordonnées en mètres, 0 = centre).'}
            </p>
          </div>
        )}

        {/* Réglages du parcours */}
        <Collapsible
          title="Réglages du parcours"
          summary={`Œil ${fmtNumber(project.tour.eyeHeight, 2)} m · ${fmtNumber(
            project.tour.speed,
            1
          )} m/s · ${Math.round(project.tour.fov ?? TOUR_FOV_DEFAULT)}°`}
          open={openSettings === 'settings'}
          onToggle={() =>
            setOpenSettings((prev) => (prev === 'settings' ? null : 'settings'))
          }
        >
          <div className="grid grid-cols-2 gap-2.5">
            <NumberField
              label="Hauteur d'œil"
              value={project.tour.eyeHeight}
              onChange={(v) => patchTour({ eyeHeight: v })}
              min={0.3}
              max={3}
              unit="m"
              decimals={2}
            />
            <NumberField
              label="Vitesse de marche"
              value={project.tour.speed}
              onChange={(v) => patchTour({ speed: v })}
              min={0.3}
              max={5}
              unit="m/s"
              decimals={1}
            />
            <NumberField
              label="Champ de vision"
              value={project.tour.fov ?? TOUR_FOV_DEFAULT}
              onChange={(v) => patchTour({ fov: v })}
              min={TOUR_FOV_MIN}
              max={TOUR_FOV_MAX}
              unit="°"
              decimals={0}
            />
            <NumberField
              label="Regard devant"
              value={project.tour.lookAhead ?? TOUR_LOOKAHEAD_DEFAULT}
              onChange={(v) => patchTour({ lookAhead: v })}
              min={TOUR_LOOKAHEAD_MIN}
              max={TOUR_LOOKAHEAD_MAX}
              unit="m"
              decimals={2}
            />
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
            Champ de vision : plus la valeur est haute, plus la vue est large en POV. Regard
            devant : distance du point visé devant la caméra quand le regard est automatique.
          </p>
          <button
            type="button"
            onClick={() =>
              patchTour({
                eyeHeight: 1.6,
                speed: 1.2,
                fov: TOUR_FOV_DEFAULT,
                lookAhead: TOUR_LOOKAHEAD_DEFAULT
              })
            }
            title="Réinitialiser les réglages du parcours POV"
            className="mt-2.5 inline-flex items-center gap-1 rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Réinitialiser
          </button>
        </Collapsible>

        {/* Vues enregistrées */}
        <Collapsible
          title="Vues enregistrées"
          summary={
            project.views.length > 0
              ? `${project.views.length} vue${project.views.length > 1 ? 's' : ''}`
              : 'Aucune vue'
          }
          open={openSettings === 'views'}
          onToggle={() => setOpenSettings((prev) => (prev === 'views' ? null : 'views'))}
        >
          {project.views.length === 0 ? (
            <p className="text-[10px] leading-relaxed text-dark-400">
              Aucune vue pour l'instant. Positionnez la caméra puis cliquez l'icône{' '}
              <span className="font-semibold text-dark-300">marque-page</span> dans la barre
              de vues (en haut à droite).
            </p>
          ) : (
            <div className="space-y-1.5">
              {project.views.map((v) => (
                <div
                  key={v.id}
                  className="flex items-center gap-1 rounded-xl border border-dark-700/60 bg-dark-950/40 p-1"
                >
                  <input
                    type="text"
                    value={v.name}
                    maxLength={24}
                    onChange={(e) => renameView(v.id, e.target.value)}
                    aria-label="Nom de la vue"
                    className="min-w-0 flex-1 rounded-lg bg-transparent px-1.5 py-1.5 text-[11px] font-semibold text-dark-100 outline-none focus:bg-dark-900"
                  />
                  <button
                    type="button"
                    onClick={() => onApplyView(v)}
                    title="Afficher cette vue"
                    aria-label={`Afficher la vue ${v.name}`}
                    className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-gold-400"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteView(v.id)}
                    title="Supprimer la vue"
                    aria-label={`Supprimer la vue ${v.name}`}
                    className="rounded-lg p-1.5 text-dark-400 transition-colors hover:bg-dark-800 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </Collapsible>
      </div>
    </div>
  );
};

export default TourPanel;
