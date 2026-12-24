import { AnnexSpace, DroneFlightSettings, VenueSpec } from '../types';
import { getDoorWorld, getRoomBounds, ResolvedVenue } from './room';
import { resolveFocusSpace } from './spaceFocus';

// ─────────────────────────────────────────────────────────────
//  Vue drone cinématique : un seul vol continu qui fait le tour
//  de l’espace, entre par l’entrée, balaie le côté puis finit
//  sur une vue d’ensemble. Mathématique pure, testable, utilisée
//  à l’identique par l’aperçu studio et l’export vidéo.
// ─────────────────────────────────────────────────────────────

export type DronePhaseId =
  | 'orbit'
  | 'entrance'
  | 'transition1'
  | 'side'
  | 'transition2'
  | 'hero'
  | 'loop';

export interface DronePhase {
  id: DronePhaseId;
  label: string;
  start: number;
  end: number;
}

export interface DronePose {
  position: [number, number, number];
  target: [number, number, number];
}

export const DRONE_PHASE_DURATIONS: Record<DronePhaseId, number> = {
  orbit: 10,
  entrance: 6,
  transition1: 1.5,
  side: 6,
  transition2: 1.5,
  hero: 3.5,
  loop: 2
};

const DRONE_PHASE_LABELS: Record<DronePhaseId, string> = {
  orbit: 'Orbite 360°',
  entrance: 'Travelling depuis l’entrée',
  transition1: 'Transition',
  side: 'Travelling latéral',
  transition2: 'Transition',
  hero: 'Vue d’ensemble',
  loop: 'Retour au début'
};

export const DRONE_TOTAL_SECONDS = (
  Object.keys(DRONE_PHASE_DURATIONS) as DronePhaseId[]
).reduce((sum, id) => sum + DRONE_PHASE_DURATIONS[id], 0);

export const DRONE_ALTITUDE_OFFSET_DEFAULT = 0.8;
export const DRONE_DISTANCE_MIN = 0.55;
export const DRONE_DISTANCE_MAX = 1.8;
export const DRONE_DURATION_MIN = 10;
export const DRONE_DURATION_MAX = 120;

export interface NormalizedDroneSettings {
  altitudeOffset: number;
  distanceFactor: number;
  duration: number;
}

function clampN(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function droneFlightSettings(settings?: DroneFlightSettings): NormalizedDroneSettings {
  const offset =
    typeof settings?.altitudeOffset === 'number' && Number.isFinite(settings.altitudeOffset)
      ? settings.altitudeOffset
      : DRONE_ALTITUDE_OFFSET_DEFAULT;
  const distance =
    typeof settings?.distanceFactor === 'number' && Number.isFinite(settings.distanceFactor)
      ? settings.distanceFactor
      : 1;
  const duration =
    typeof settings?.duration === 'number' && Number.isFinite(settings.duration)
      ? settings.duration
      : DRONE_TOTAL_SECONDS;
  return {
    altitudeOffset: clampN(offset, -2, 12),
    distanceFactor: clampN(distance, DRONE_DISTANCE_MIN, DRONE_DISTANCE_MAX),
    duration: clampN(duration, DRONE_DURATION_MIN, DRONE_DURATION_MAX)
  };
}

export interface DronePlanInput {
  centerX: number;
  centerZ: number;
  halfX: number;
  halfZ: number;
  wallHeight: number;
  outward: [number, number];
  altitudeOffset?: number;
  distanceFactor?: number;
  duration?: number;
}

export interface DronePlan {
  centerX: number;
  centerZ: number;
  halfX: number;
  halfZ: number;
  radius: number;
  wallHeight: number;
  focusY: number;
  altitude: number;
  orbitR: number;
  inward: [number, number];
  outward: [number, number];
  right: [number, number];
  orbitStart: DronePose;
  entranceEnd: DronePose;
  sideStart: DronePose;
  sideEnd: DronePose;
  heroStart: DronePose;
  heroEnd: DronePose;
  phases: DronePhase[];
  totalSeconds: number;
}

function normalize2(v: [number, number]): [number, number] {
  const len = Math.hypot(v[0], v[1]);
  if (len < 1e-6) return [0, 1];
  return [v[0] / len, v[1] / len];
}

function smooth(u: number): number {
  const t = Math.max(0, Math.min(1, u));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function lerpPose(a: DronePose, b: DronePose, k: number): DronePose {
  return {
    position: [
      lerp(a.position[0], b.position[0], k),
      lerp(a.position[1], b.position[1], k),
      lerp(a.position[2], b.position[2], k)
    ],
    target: [
      lerp(a.target[0], b.target[0], k),
      lerp(a.target[1], b.target[1], k),
      lerp(a.target[2], b.target[2], k)
    ]
  };
}

function buildPhases(scale = 1): DronePhase[] {
  const order: DronePhaseId[] = [
    'orbit',
    'entrance',
    'transition1',
    'side',
    'transition2',
    'hero',
    'loop'
  ];
  let cursor = 0;
  return order.map((id) => {
    const start = cursor;
    const end = cursor + DRONE_PHASE_DURATIONS[id] * scale;
    cursor = end;
    return { id, label: DRONE_PHASE_LABELS[id], start, end };
  });
}

export function createDronePlanFromInput(input: DronePlanInput): DronePlan {
  const halfX = Math.max(0.5, input.halfX);
  const halfZ = Math.max(0.5, input.halfZ);
  const centerX = input.centerX;
  const centerZ = input.centerZ;
  const outward = normalize2(input.outward);
  const inward: [number, number] = [-outward[0], -outward[1]];
  // Repère droite quand on regarde depuis l’entrée vers le fond.
  const right: [number, number] = [-inward[1], inward[0]];
  const wallHeight = Math.max(0.5, input.wallHeight);
  const focusY = Math.min(1.25, Math.max(0.25, wallHeight * 0.35));
  const radius = Math.hypot(halfX, halfZ);
  const settings = droneFlightSettings({
    altitudeOffset: input.altitudeOffset,
    distanceFactor: input.distanceFactor,
    duration: input.duration
  });
  const orbitR = Math.max(1.2, (radius * 2 + 0.8) * settings.distanceFactor);
  // Toujours en l'air mais au plus près : on garde la ligne de vue au-dessus
  // du mur d'entrée, puis l'utilisateur peut relever via l'élévation.
  const rimRatio = orbitR / Math.max(0.6, radius);
  const clearanceAlt =
    focusY + Math.max(0.4, wallHeight - focusY) * Math.min(2.8, rimRatio) * 1.04;
  const baseAlt = Math.max(wallHeight + 0.8, wallHeight * 1.2, clearanceAlt);
  const altitude = Math.max(wallHeight + 0.6, baseAlt + settings.altitudeOffset);
  const extentAlong = Math.abs(inward[0]) * halfX + Math.abs(inward[1]) * halfZ;
  const extentRight = Math.abs(right[0]) * halfX + Math.abs(right[1]) * halfZ;
  const centerTarget: [number, number, number] = [centerX, focusY, centerZ];

  // Position de départ : face à l’entrée, en hauteur.
  const orbitStart: DronePose = {
    position: [centerX + outward[0] * orbitR, altitude, centerZ + outward[1] * orbitR],
    target: centerTarget
  };

  // Travelling depuis l’entrée jusqu’au fond, toujours en l’air.
  const entranceEnd: DronePose = {
    position: [
      centerX + inward[0] * extentAlong * 0.7,
      Math.max(wallHeight + 0.9, altitude * 0.94),
      centerZ + inward[1] * extentAlong * 0.7
    ],
    target: [
      centerX + inward[0] * extentAlong * 0.95,
      Math.max(0.45, focusY * 0.55),
      centerZ + inward[1] * extentAlong * 0.95
    ]
  };

  // Travelling latéral le long du côté droit : la caméra reste en retrait
  // de l’emprise, en hauteur, et glisse du devant vers le fond en regardant
  // l’intérieur. Elle ne survole jamais les éléments de près (aucun écran
  // bouché par un lettrage ou un stand) et garde toute la scène cadrée.
  const sideSetback = Math.max(2.4, radius * 0.6);
  const sideDist = extentRight + sideSetback;
  const sideAlt = Math.max(wallHeight + 0.9, altitude * 0.92);
  const sideAlong = extentAlong * 0.85;
  const sideStart: DronePose = {
    position: [
      centerX + right[0] * sideDist - inward[0] * sideAlong,
      sideAlt,
      centerZ + right[1] * sideDist - inward[1] * sideAlong
    ],
    target: centerTarget
  };
  const sideEnd: DronePose = {
    position: [
      centerX + right[0] * sideDist + inward[0] * sideAlong,
      sideAlt,
      centerZ + right[1] * sideDist + inward[1] * sideAlong
    ],
    target: centerTarget
  };

  // Vue d’ensemble finale, trois quarts avant, légèrement plus haut.
  const heroDist = Math.max(extentAlong + 3.5, orbitR * 0.95);
  const heroRight = Math.max(extentRight + 2.5, orbitR * 0.52);
  const heroAlt = altitude * 1.05;
  const vx = outward[0] * heroDist + right[0] * heroRight;
  const vz = outward[1] * heroDist + right[1] * heroRight;
  const heroStart: DronePose = {
    position: [centerX + vx, heroAlt, centerZ + vz],
    target: centerTarget
  };
  const drift = -0.14;
  const cosD = Math.cos(drift);
  const sinD = Math.sin(drift);
  const heroEnd: DronePose = {
    position: [
      centerX + (vx * cosD - vz * sinD) * 0.94,
      heroAlt * 0.97,
      centerZ + (vx * sinD + vz * cosD) * 0.94
    ],
    target: centerTarget
  };

  const phases = buildPhases(settings.duration / DRONE_TOTAL_SECONDS);
  const totalSeconds = phases[phases.length - 1].end;

  return {
    centerX,
    centerZ,
    halfX,
    halfZ,
    radius,
    wallHeight,
    focusY,
    altitude,
    orbitR,
    inward,
    outward,
    right,
    orbitStart,
    entranceEnd,
    sideStart,
    sideEnd,
    heroStart,
    heroEnd,
    phases,
    totalSeconds
  };
}

export function getDronePoseAt(plan: DronePlan, timeSeconds: number): DronePose {
  const total = plan.totalSeconds;
  let time = timeSeconds % total;
  if (time < 0) time += total;
  const phase =
    plan.phases.find((p) => time >= p.start && time < p.end) ??
    plan.phases[plan.phases.length - 1];
  const span = Math.max(1e-6, phase.end - phase.start);
  const u = Math.max(0, Math.min(1, (time - phase.start) / span));

  if (phase.id === 'orbit') {
    const startAngle = Math.atan2(plan.outward[0], plan.outward[1]);
    const theta = startAngle + Math.PI * 2 * u;
    return {
      position: [
        plan.centerX + Math.sin(theta) * plan.orbitR,
        plan.altitude + Math.sin(Math.PI * u) * plan.altitude * 0.05,
        plan.centerZ + Math.cos(theta) * plan.orbitR
      ],
      target: [plan.centerX, plan.focusY, plan.centerZ]
    };
  }
  if (phase.id === 'entrance') {
    const k = smooth(u);
    return lerpPose(plan.orbitStart, plan.entranceEnd, k);
  }
  if (phase.id === 'transition1') {
    return lerpPose(plan.entranceEnd, plan.sideStart, smooth(u));
  }
  if (phase.id === 'side') {
    const k = smooth(u);
    const pose = lerpPose(plan.sideStart, plan.sideEnd, k);
    pose.position[1] += Math.sin(Math.PI * u) * 0.12;
    return pose;
  }
  if (phase.id === 'transition2') {
    return lerpPose(plan.sideEnd, plan.heroStart, smooth(u));
  }
  if (phase.id === 'hero') {
    return lerpPose(plan.heroStart, plan.heroEnd, smooth(u));
  }
  return lerpPose(plan.heroEnd, plan.orbitStart, smooth(u));
}

export function getDronePhaseAt(plan: DronePlan, timeSeconds: number): DronePhase {
  const total = plan.totalSeconds;
  let time = timeSeconds % total;
  if (time < 0) time += total;
  return (
    plan.phases.find((p) => time >= p.start && time < p.end) ??
    plan.phases[plan.phases.length - 1]
  );
}

/**
 * Plan drone centré exactement sur l'espace sélectionné (annexe `spaceId`,
 * ou pièce principale sinon). Ne prend jamais l'union de tous les espaces.
 */
export function createSceneDronePlan(
  venue: VenueSpec,
  annexes: AnnexSpace[] = [],
  spaceId?: string | null,
  settings?: DroneFlightSettings
): DronePlan {
  const space = resolveFocusSpace(venue, annexes, spaceId);
  const s = droneFlightSettings(settings);
  return createDronePlanFromInput({
    centerX: space.centerX,
    centerZ: space.centerZ,
    halfX: space.halfX,
    halfZ: space.halfZ,
    wallHeight: space.wallHeight,
    outward: space.door.outward,
    altitudeOffset: s.altitudeOffset,
    distanceFactor: s.distanceFactor,
    duration: s.duration
  });
}

/** Plan drone d’une pièce résolue seule (vue sans annexes). */
export function createResolvedDronePlan(
  rv: ResolvedVenue,
  settings?: DroneFlightSettings
): DronePlan {
  const bounds = getRoomBounds(rv);
  const door = getDoorWorld(rv, rv.door);
  const s = droneFlightSettings(settings);
  return createDronePlanFromInput({
    centerX: (bounds.minX + bounds.maxX) / 2,
    centerZ: (bounds.minZ + bounds.maxZ) / 2,
    halfX: (bounds.maxX - bounds.minX) / 2,
    halfZ: (bounds.maxZ - bounds.minZ) / 2,
    wallHeight: rv.wallHeight,
    outward: door.outward,
    altitudeOffset: s.altitudeOffset,
    distanceFactor: s.distanceFactor,
    duration: s.duration
  });
}
