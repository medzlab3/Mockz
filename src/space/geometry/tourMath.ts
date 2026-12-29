// ─────────────────────────────────────────────────────────────
//  Parcours POV — logique pure (aucune dépendance Three.js)
//  Chemin lissé (Catmull-Rom centripète), longueurs d'arc, timeline
//  (pauses + déplacements) et résolution des regards.
// ─────────────────────────────────────────────────────────────

import { PanelRun, Stand, Waypoint } from '../types';
import {
  getCirclePoint,
  getRoomBounds,
  getWallFrame,
  ResolvedVenue
} from './room';
import { findPanelInRuns, layoutRun } from './panels';

export type Vec3 = [number, number, number];

export interface TourPath {
  /** Échantillons du chemin avec leur abscisse curvale cumulée `s` */
  points: Array<{ x: number; z: number; s: number }>;
  /** Abscisse curvale de chaque point de passage (début du segment i) */
  segmentStarts: number[];
  /** Longueur de chaque segment entre points de passage */
  segmentLengths: number[];
  total: number;
}

export interface TourStep {
  kind: 'dwell' | 'travel';
  from: number;
  to: number;
  start: number;
  duration: number;
  distanceFrom: number;
  distanceTo: number;
}

export interface TourTimeline {
  steps: TourStep[];
  total: number;
  /** Instant où la caméra arrive sur le point i (0 = départ) */
  arrivalTimes: number[];
  travelDurations: number[];
}

export interface TourEval {
  phase: 'dwell' | 'travel' | 'done';
  waypointIndex: number;
  stepIndex: number;
  /** Progression (0..1) dans l'étape courante */
  progress: number;
  /** Progression globale (0..1) */
  overall: number;
  /** Distance parcourue sur le chemin (m) */
  distance: number;
}

export interface TourPlayerData {
  path: TourPath;
  timeline: TourTimeline;
  lookPoints: Vec3[];
  waypoints: Array<{ x: number; z: number }>;
  labels: string[];
  waypointCount: number;
  eyeHeight: number;
  total: number;
  /** Champ de vision appliqué au lecteur (62° par défaut). */
  fov?: number;
  /** Avancée du regard automatique devant la caméra (1,4 m par défaut). */
  lookAhead?: number;
}

export const TOUR_EYE_MIN = 0.3;
export const TOUR_EYE_MAX = 3;
export const TOUR_SPEED_MIN = 0.3;
export const TOUR_SPEED_MAX = 5;
export const TOUR_FOV_DEFAULT = 62;
export const TOUR_FOV_MIN = 45;
export const TOUR_FOV_MAX = 95;
export const TOUR_LOOKAHEAD_DEFAULT = 1.4;
export const TOUR_LOOKAHEAD_MIN = 0.4;
export const TOUR_LOOKAHEAD_MAX = 4;

export interface TourPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

/**
 * Pose caméra du lecteur POV à un instant donné (secondes, borné à la timeline).
 * Même logique que TourController : pauses aux points, déplacement le long du
 * chemin lissé, regard interpolé entre les points visés.
 */
export function evaluateTourPoseAt(data: TourPlayerData, time: number): TourPose {
  const total = data.timeline.total;
  const t = Math.max(0, Math.min(total, time));
  const ev = evaluateTourTimeline(data.timeline, t);
  const lastIdx = Math.max(0, data.waypoints.length - 1);
  let x: number;
  let z: number;
  let look: Vec3;
  if (ev.phase === 'travel') {
    const step = data.timeline.steps[ev.stepIndex];
    const p = pathPointAt(data.path, ev.distance);
    x = p.x;
    z = p.z;
    const a = data.lookPoints[step.from] ?? data.lookPoints[step.to];
    const b = data.lookPoints[step.to] ?? a;
    const k = ev.progress;
    look = [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k
    ];
  } else {
    const idx = Math.max(0, Math.min(lastIdx, ev.waypointIndex));
    const s = data.path.segmentStarts[idx] ?? 0;
    const p = pathPointAt(data.path, s);
    x = p.x;
    z = p.z;
    const ahead = data.lookAhead ?? TOUR_LOOKAHEAD_DEFAULT;
    look = data.lookPoints[idx] ?? [p.x + p.tx * ahead, data.eyeHeight, p.z + p.tz * ahead];
  }
  return {
    position: [x, data.eyeHeight, z],
    target: look,
    fov: data.fov ?? TOUR_FOV_DEFAULT
  };
}

export function normalizeTourFov(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(TOUR_FOV_MIN, Math.min(TOUR_FOV_MAX, value))
    : TOUR_FOV_DEFAULT;
}

export function normalizeTourLookAhead(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(TOUR_LOOKAHEAD_MIN, Math.min(TOUR_LOOKAHEAD_MAX, value))
    : TOUR_LOOKAHEAD_DEFAULT;
}

// ── Catmull-Rom centripète 2D ──────────────────────────────

type P2 = [number, number];

function catmullRom2D(p0: P2, p1: P2, p2: P2, p3: P2, t: number): P2 {
  const dist = (a: P2, b: P2) => Math.max(1e-4, Math.hypot(b[0] - a[0], b[1] - a[1]));
  const t0 = 0;
  const t1 = t0 + Math.sqrt(dist(p0, p1));
  const t2 = t1 + Math.sqrt(dist(p1, p2));
  const t3 = t2 + Math.sqrt(dist(p2, p3));
  const tt = t1 + (t2 - t1) * t;
  const mix = (a: P2, b: P2, ta: number, tb: number, u: number): P2 => {
    const k = tb - ta > 1e-9 ? (u - ta) / (tb - ta) : 0;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const a1 = mix(p0, p1, t0, t1, tt);
  const a2 = mix(p1, p2, t1, t2, tt);
  const a3 = mix(p2, p3, t2, t3, tt);
  const b1 = mix(a1, a2, t0, t2, tt);
  const b2 = mix(a2, a3, t1, t3, tt);
  return mix(b1, b2, t1, t2, tt);
}

/**
 * Construit un chemin lissé passant exactement par tous les points de passage.
 * Chaque segment i (point i → i+1) est échantillonné en `samplesPerSegment` pas.
 */
export function buildTourPath(
  waypoints: Array<{ x: number; z: number }>,
  samplesPerSegment = 20
): TourPath {
  const n = waypoints.length;
  if (n === 0) return { points: [], segmentStarts: [], segmentLengths: [], total: 0 };
  if (n === 1) {
    return {
      points: [{ x: waypoints[0].x, z: waypoints[0].z, s: 0 }],
      segmentStarts: [0],
      segmentLengths: [],
      total: 0
    };
  }
  const samples = Math.max(2, Math.floor(samplesPerSegment));
  const pts: Array<{ x: number; z: number; s: number }> = [];
  let s = 0;
  const push = (x: number, z: number) => {
    const last = pts[pts.length - 1];
    if (last) s += Math.hypot(x - last.x, z - last.z);
    pts.push({ x, z, s });
  };
  push(waypoints[0].x, waypoints[0].z);
  const segmentStarts: number[] = [0];
  const segmentLengths: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    // Points virtuels aux extrémités : symétrie par rapport au point voisin
    // (évite les doublons qui déforment la courbe au départ et à l'arrivée).
    const p0 =
      i > 0
        ? waypoints[i - 1]
        : { x: 2 * p1.x - p2.x, z: 2 * p1.z - p2.z };
    const p3 =
      i + 2 < n
        ? waypoints[i + 2]
        : { x: 2 * p2.x - p1.x, z: 2 * p2.z - p1.z };
    const startS = s;
    for (let k = 1; k <= samples; k++) {
      const [x, z] = catmullRom2D([p0.x, p0.z], [p1.x, p1.z], [p2.x, p2.z], [p3.x, p3.z], k / samples);
      push(x, z);
    }
    segmentLengths.push(s - startS);
    segmentStarts.push(s);
  }
  return { points: pts, segmentStarts, segmentLengths, total: s };
}

/** Position + tangente sur le chemin à une distance donnée (m). */
export function pathPointAt(
  path: TourPath,
  distance: number
): { x: number; z: number; tx: number; tz: number } {
  const pts = path.points;
  if (pts.length === 0) return { x: 0, z: 0, tx: 0, tz: -1 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, tx: 0, tz: -1 };
  const d = Math.max(0, Math.min(path.total, distance));
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].s <= d) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const span = b.s - a.s;
  const t = span > 1e-9 ? (d - a.s) / span : 0;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz);
  return {
    x: a.x + dx * t,
    z: a.z + dz * t,
    tx: len > 1e-9 ? dx / len : 0,
    tz: len > 1e-9 ? dz / len : 1
  };
}

/**
 * Timeline de lecture : pour chaque point i → pause (dwell) puis trajet i→i+1.
 * La durée d'un trajet vaut max(1,2 s, longueur / vitesse) pour garder un
 * rythme lisible même sur les petits segments.
 */
export function buildTourTimeline(
  waypoints: Array<{ pauseMs: number }>,
  path: TourPath,
  speed: number
): TourTimeline {
  const n = waypoints.length;
  const steps: TourStep[] = [];
  const arrivalTimes: number[] = new Array(n).fill(0);
  const travelDurations: number[] = [];
  if (n === 0) return { steps, total: 0, arrivalTimes, travelDurations };
  const safeSpeed = Math.max(TOUR_SPEED_MIN, speed);
  let t = 0;
  for (let i = 0; i < n; i++) {
    const startDistance = path.segmentStarts[i] ?? 0;
    const dwell = Math.max(0, waypoints[i].pauseMs ?? 0) / 1000;
    if (dwell > 0) {
      steps.push({
        kind: 'dwell',
        from: i,
        to: i,
        start: t,
        duration: dwell,
        distanceFrom: startDistance,
        distanceTo: startDistance
      });
      t += dwell;
    }
    if (i < n - 1) {
      const len = path.segmentLengths[i] ?? 0;
      const duration = Math.max(1.2, len / safeSpeed);
      const endDistance = path.segmentStarts[i + 1] ?? startDistance + len;
      travelDurations.push(duration);
      steps.push({
        kind: 'travel',
        from: i,
        to: i + 1,
        start: t,
        duration,
        distanceFrom: startDistance,
        distanceTo: endDistance
      });
      t += duration;
      arrivalTimes[i + 1] = t;
    }
  }
  return { steps, total: t, arrivalTimes, travelDurations };
}

/** Évalue la timeline à un instant (s). */
export function evaluateTourTimeline(timeline: TourTimeline, time: number): TourEval {
  if (timeline.steps.length === 0) {
    return {
      phase: 'done',
      waypointIndex: 0,
      stepIndex: -1,
      progress: 1,
      overall: 1,
      distance: 0
    };
  }
  const t = Math.max(0, time);
  if (t >= timeline.total - 1e-9) {
    const last = timeline.steps[timeline.steps.length - 1];
    return {
      phase: 'done',
      waypointIndex: last.to,
      stepIndex: timeline.steps.length - 1,
      progress: 1,
      overall: 1,
      distance: last.distanceTo
    };
  }
  for (let i = 0; i < timeline.steps.length; i++) {
    const step = timeline.steps[i];
    if (t < step.start + step.duration - 1e-9) {
      const local = Math.max(0, Math.min(1, (t - step.start) / Math.max(1e-6, step.duration)));
      const distance =
        step.kind === 'travel'
          ? step.distanceFrom + (step.distanceTo - step.distanceFrom) * local
          : step.distanceFrom;
      return {
        phase: step.kind,
        waypointIndex: step.from,
        stepIndex: i,
        progress: local,
        overall: timeline.total > 0 ? Math.min(1, t / timeline.total) : 1,
        distance
      };
    }
  }
  const last = timeline.steps[timeline.steps.length - 1];
  return {
    phase: 'done',
    waypointIndex: last.to,
    stepIndex: timeline.steps.length - 1,
    progress: 1,
    overall: 1,
    distance: last.distanceTo
  };
}

// ── Regards & préparation du lecteur ───────────────────────

export interface TourContext {
  wallHeight: number;
  panelCenter: (id: string) => Vec3 | null;
  standCenter: (id: string) => Vec3 | null;
}

/** Centre 3D d'un panneau (pour cibler un regard). */
export function getPanelCenter(rv: ResolvedVenue, runs: PanelRun[], panelId: string): Vec3 | null {
  const found = findPanelInRuns(runs, panelId);
  if (!found) return null;
  const placed = layoutRun(rv, found.run).placed.find((p) => p.panel.id === panelId);
  if (!placed) return null;
  return [placed.x, Math.max(0.15, placed.y), placed.z];
}

export function getStandCenter(stands: Stand[], standId: string): Vec3 | null {
  const st = stands.find((s) => s.id === standId);
  if (!st) return null;
  return [st.x, Math.max(0.15, st.height * 0.5), st.z];
}

/** Point visé par le regard pour chaque point de passage (auto = tangente). */
export function resolveLookPoints(
  waypoints: Waypoint[],
  path: TourPath,
  eyeHeight: number,
  ctx: TourContext,
  lookAhead: number = TOUR_LOOKAHEAD_DEFAULT
): Vec3[] {
  const ahead = normalizeTourLookAhead(lookAhead);
  return waypoints.map((wp, i) => {
    const s = path.segmentStarts[i] ?? 0;
    const p = pathPointAt(path, s);
    const auto: Vec3 = [p.x + p.tx * ahead, eyeHeight, p.z + p.tz * ahead];
    if (wp.target.kind === 'point') {
      return [
        wp.target.x,
        Math.min(1.3, Math.max(0.2, ctx.wallHeight * 0.5)),
        wp.target.z
      ];
    }
    if (wp.target.kind === 'panel') {
      const c = ctx.panelCenter(wp.target.id);
      if (c) return c;
    }
    if (wp.target.kind === 'stand') {
      const c = ctx.standCenter(wp.target.id);
      if (c) return c;
    }
    return auto;
  });
}

/** Marge intérieure historique (conservée pour compatibilité). */
export function getTourInset(rv: ResolvedVenue): number {
  const b = getRoomBounds(rv);
  return Math.min(0.35, Math.max(0.05, b.inradius * 0.5));
}

export const TOUR_EXTERIOR_MARGIN_MIN = 2.5;
export const TOUR_EXTERIOR_MARGIN_MAX = 8;

/**
 * Marge autorisée hors de la pièce pour le parcours POV : un point peut sortir
 * de l'enceinte (façade, parvis, chemin d'accès) et le parcours peut commencer
 * à l'extérieur. La marge reste bornée pour garder les points sur le plan.
 */
export function getTourExteriorMargin(rv: ResolvedVenue): number {
  const b = getRoomBounds(rv);
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  return Math.min(TOUR_EXTERIOR_MARGIN_MAX, Math.max(TOUR_EXTERIOR_MARGIN_MIN, span * 0.6));
}

/** Bornes du plan de parcours : la pièce plus une marge extérieure cliquable. */
export function clampWaypointPosition(rv: ResolvedVenue, x: number, z: number): [number, number] {
  const b = getRoomBounds(rv);
  const m = getTourExteriorMargin(rv);
  if (rv.shape === 'circle') {
    const maxR = rv.radius + m;
    const d = Math.hypot(x, z);
    if (d <= maxR || d < 1e-6) return [x, z];
    const k = maxR / d;
    return [x * k, z * k];
  }
  return [
    Math.max(b.minX - m, Math.min(b.maxX + m, x)),
    Math.max(b.minZ - m, Math.min(b.maxZ + m, z))
  ];
}

/**
 * Prépare toutes les données du lecteur POV à partir du projet : positions
 * bornées dans la pièce, chemin, timeline, points de regard, libellés.
 */
export function prepareTourPlayerData(
  waypoints: Waypoint[],
  rv: ResolvedVenue,
  runs: PanelRun[],
  stands: Stand[],
  eyeHeight: number,
  speed: number,
  fov: number = TOUR_FOV_DEFAULT,
  lookAhead: number = TOUR_LOOKAHEAD_DEFAULT
): TourPlayerData | null {
  if (waypoints.length === 0) return null;
  const eye = Math.max(TOUR_EYE_MIN, Math.min(TOUR_EYE_MAX, eyeHeight || 1.6));
  const safeFov = normalizeTourFov(fov);
  const safeLookAhead = normalizeTourLookAhead(lookAhead);
  const clamped = waypoints.map((wp) => {
    const [x, z] = clampWaypointPosition(rv, wp.x, wp.z);
    return { x, z };
  });
  const path = buildTourPath(clamped);
  const timeline = buildTourTimeline(waypoints, path, speed);
  const ctx: TourContext = {
    wallHeight: rv.wallHeight,
    panelCenter: (id) => getPanelCenter(rv, runs, id),
    standCenter: (id) => getStandCenter(stands, id)
  };
  const lookPoints = resolveLookPoints(waypoints, path, eye, ctx, safeLookAhead);
  const labels = waypoints.map((wp, i) =>
    wp.label && wp.label.trim() ? wp.label.trim() : `Point ${i + 1}`
  );
  return {
    path,
    timeline,
    lookPoints,
    waypoints: clamped,
    labels,
    waypointCount: waypoints.length,
    eyeHeight: eye,
    total: timeline.total,
    fov: safeFov,
    lookAhead: safeLookAhead
  };
}

// ── Plan 2D (projection des entités) ───────────────────────

export function wallSegmentToWorld(
  rv: ResolvedVenue,
  wall: PanelRun['wall'],
  sStart: number,
  sEnd: number
): { x1: number; z1: number; x2: number; z2: number } {
  if (rv.shape === 'circle') {
    const a = getCirclePoint(rv, sStart);
    const b = getCirclePoint(rv, sEnd);
    return { x1: a.x, z1: a.z, x2: b.x, z2: b.z };
  }
  const frame = getWallFrame(rv, wall);
  return {
    x1: frame.origin[0] + frame.tangent[0] * sStart,
    z1: frame.origin[1] + frame.tangent[1] * sStart,
    x2: frame.origin[0] + frame.tangent[0] * sEnd,
    z2: frame.origin[1] + frame.tangent[1] * sEnd
  };
}
