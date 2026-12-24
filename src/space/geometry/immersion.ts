import {
  AnnexSpace,
  FreePanelItem,
  FurnitureItem,
  ImmersionFlightSettings,
  VenueSpec
} from '../types';
import { resolveFocusSpace } from './spaceFocus';
import type { DronePose } from './drone';

// ─────────────────────────────────────────────────────────────
//  Vue Immersion : vol bas (≈ 1,9 m) à l'intérieur de l'espace
//  sélectionné, qui passe entre les éléments grâce à un chemin
//  calculé autour de leurs empreintes (A* sur grille + lissage).
//  Boucle fermée : aller par un côté, retour par un autre.
// ─────────────────────────────────────────────────────────────

export interface ImmersionPlan {
  spaceId: string;
  height: number;
  targetHeight: number;
  lookAhead: number;
  totalSeconds: number;
  totalLength: number;
  reverse: boolean;
  samples: Array<{ x: number; z: number; s: number }>;
}

export const IMMERSION_TOTAL_SECONDS = 18;
export const IMMERSION_HEIGHT_DEFAULT = 1.9;
export const IMMERSION_CLEARANCE_DEFAULT = 0.28;
export const IMMERSION_LOOKAHEAD_DEFAULT = 1.45;
export const IMMERSION_HEIGHT_MIN = 0.5;
export const IMMERSION_HEIGHT_MAX = 4;
export const IMMERSION_CLEARANCE_MIN = 0.06;
export const IMMERSION_CLEARANCE_MAX = 1.5;
export const IMMERSION_LOOKAHEAD_MIN = 0.4;
export const IMMERSION_LOOKAHEAD_MAX = 3;
export const IMMERSION_DURATION_MIN = 6;
export const IMMERSION_DURATION_MAX = 120;

export interface NormalizedImmersionSettings {
  /** null = hauteur automatique selon les murs. */
  height: number | null;
  clearance: number;
  lookAhead: number;
  duration: number;
  reverse: boolean;
}

export function immersionFlightSettings(
  settings?: ImmersionFlightSettings
): NormalizedImmersionSettings {
  const toNum = (v: unknown, fallback: number, min: number, max: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : fallback;
  return {
    height:
      typeof settings?.height === 'number' && Number.isFinite(settings.height)
        ? clamp(settings.height, IMMERSION_HEIGHT_MIN, IMMERSION_HEIGHT_MAX)
        : null,
    clearance: toNum(
      settings?.clearance,
      IMMERSION_CLEARANCE_DEFAULT,
      IMMERSION_CLEARANCE_MIN,
      IMMERSION_CLEARANCE_MAX
    ),
    lookAhead: toNum(
      settings?.lookAhead,
      IMMERSION_LOOKAHEAD_DEFAULT,
      IMMERSION_LOOKAHEAD_MIN,
      IMMERSION_LOOKAHEAD_MAX
    ),
    duration: toNum(
      settings?.duration,
      IMMERSION_TOTAL_SECONDS,
      IMMERSION_DURATION_MIN,
      IMMERSION_DURATION_MAX
    ),
    reverse: !!settings?.reverse
  };
}

interface Obstacle {
  x: number;
  z: number;
  hw: number;
  hd: number;
  rot: number;
}

interface Pt {
  x: number;
  z: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function insideObstacle(p: Pt, o: Obstacle, margin: number): boolean {
  const rad = (o.rot * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = p.x - o.x;
  const dz = p.z - o.z;
  const lx = dx * c + dz * s;
  const lz = -dx * s + dz * c;
  return Math.abs(lx) < o.hw + margin && Math.abs(lz) < o.hd + margin;
}

function buildData(furniture: FurnitureItem[], freePanels: FreePanelItem[], height: number) {
  const obstacles: Obstacle[] = [];
  for (const f of furniture) {
    if (f.height < height - 0.4) continue;
    obstacles.push({
      x: f.x,
      z: f.z,
      hw: Math.max(0.05, f.width / 2),
      hd: Math.max(0.05, f.depth / 2),
      rot: f.rotation ?? 0
    });
  }
  for (const fp of freePanels) {
    const bottom = Math.max(0, fp.elevation ?? 0);
    const top = bottom + fp.height;
    if (top < height - 0.35 || bottom > height + 0.35) continue;
    obstacles.push({
      x: fp.x,
      z: fp.z,
      hw: Math.max(0.05, fp.width / 2),
      hd: Math.max(0.06, fp.depth / 2),
      rot: fp.rotation ?? 0
    });
  }
  return { height, obstacles };
}

export function createImmersionPlan(
  venue: VenueSpec,
  annexes: AnnexSpace[] = [],
  spaceId: string | null = null,
  furniture: FurnitureItem[] = [],
  freePanels: FreePanelItem[] = [],
  settings?: ImmersionFlightSettings
): ImmersionPlan {
  const space = resolveFocusSpace(venue, annexes, spaceId);
  const norm = immersionFlightSettings(settings);
  const autoHeight = Math.max(0.9, Math.min(1.9, space.wallHeight - 0.25));
  const height = norm.height ?? autoHeight;
  const clearance = norm.clearance;
  const { obstacles } = buildData(furniture, freePanels, height);
  const b = space.bounds;
  const edge = 0.26;
  const minX = b.minX + edge;
  const maxX = b.maxX - edge;
  const minZ = b.minZ + edge;
  const maxZ = b.maxZ - edge;
  const width = Math.max(0.4, maxX - minX);
  const depth = Math.max(0.4, maxZ - minZ);
  const step = Math.max(0.35, Math.min(0.6, Math.max(width, depth) / 36));
  const nx = Math.max(2, Math.ceil(width / step));
  const nz = Math.max(2, Math.ceil(depth / step));

  const pointBlocked = (x: number, z: number, margin = clearance): boolean => {
    if (x < minX || x > maxX || z < minZ || z > maxZ) return true;
    const p = { x, z };
    for (const o of obstacles) {
      if (insideObstacle(p, o, margin)) return true;
    }
    return false;
  };

  const clampedStart = {
    x: clamp(space.centerX - space.door.inward[0] * space.extentAlong * 0.74, minX, maxX),
    z: clamp(space.centerZ - space.door.inward[1] * space.extentAlong * 0.74, minZ, maxZ)
  };
  const clampedEnd = {
    x: clamp(space.centerX + space.door.inward[0] * space.extentAlong * 0.68, minX, maxX),
    z: clamp(space.centerZ + space.door.inward[1] * space.extentAlong * 0.68, minZ, maxZ)
  };

  const cellCenter = (ix: number, iz: number): Pt => ({
    x: minX + (ix + 0.5) * (width / nx),
    z: minZ + (iz + 0.5) * (depth / nz)
  });
  const cellBlocked = new Uint8Array(nx * nz);
  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const c = cellCenter(ix, iz);
      cellBlocked[iz * nx + ix] = pointBlocked(c.x, c.z) ? 1 : 0;
    }
  }
  const nearestFree = (p: Pt): number => {
    let best = -1;
    let bestD = Infinity;
    for (let iz = 0; iz < nz; iz += 1) {
      for (let ix = 0; ix < nx; ix += 1) {
        const idx = iz * nx + ix;
        if (cellBlocked[idx]) continue;
        const c = cellCenter(ix, iz);
        const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = idx;
        }
      }
    }
    return best;
  };
  const startCell = nearestFree(clampedStart);
  const endCell = nearestFree(clampedEnd);

  const findPath = (
    from: number,
    to: number,
    penalty?: Set<number>
  ): number[] | null => {
    if (from < 0 || to < 0) return null;
    if (from === to) return [from];
    const n = nx * nz;
    const g = new Float32Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const h = (idx: number): number => {
      const ax = idx % nx;
      const az = Math.floor(idx / nx);
      const bx = to % nx;
      const bz = Math.floor(to / nx);
      const dx = Math.abs(ax - bx);
      const dz = Math.abs(az - bz);
      return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
    };
    const open = [from];
    g[from] = 0;
    let guard = 0;
    while (open.length > 0 && guard < 24000) {
      guard += 1;
      let bestI = 0;
      let bestF = Infinity;
      for (let i = 0; i < open.length; i += 1) {
        const f = g[open[i]] + h(open[i]);
        if (f < bestF) {
          bestF = f;
          bestI = i;
        }
      }
      const cur = open.splice(bestI, 1)[0];
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (cur === to) break;
      const cx = cur % nx;
      const cz = Math.floor(cur / nx);
      for (let dz = -1; dz <= 1; dz += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dz === 0) continue;
          const xx = cx + dx;
          const zz = cz + dz;
          if (xx < 0 || xx >= nx || zz < 0 || zz >= nz) continue;
          const nb = zz * nx + xx;
          if (cellBlocked[nb] || closed[nb]) continue;
          if (dx !== 0 && dz !== 0) {
            const a = cz * nx + xx;
            const b2 = zz * nx + cx;
            if (cellBlocked[a] || cellBlocked[b2]) continue;
          }
          const stepCost = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
          const extra = penalty?.has(nb) ? 6 : 0;
          const ng = g[cur] + stepCost + extra;
          if (ng < g[nb]) {
            g[nb] = ng;
            came[nb] = cur;
            open.push(nb);
          }
        }
      }
    }
    if (came[to] === -1) return null;
    const path: number[] = [];
    let cur = to;
    while (cur !== -1) {
      path.push(cur);
      if (cur === from) break;
      cur = came[cur];
    }
    return path.reverse();
  };

  const cellsToPoints = (cells: number[], from: Pt, to: Pt): Pt[] => {
    const pts = cells.map((id) => cellCenter(id % nx, Math.floor(id / nx)));
    if (pts.length === 0) return [from, to];
    pts[0] = from;
    pts[pts.length - 1] = to;
    return pts;
  };

  const lineClear = (a: Pt, b2: Pt): boolean => {
    const dist = Math.hypot(b2.x - a.x, b2.z - a.z);
    const steps = Math.max(2, Math.ceil(dist / 0.12));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      if (
        pointBlocked(
          a.x + (b2.x - a.x) * t,
          a.z + (b2.z - a.z) * t,
          Math.max(0.06, clearance * 0.7)
        )
      ) {
        return false;
      }
    }
    return true;
  };
  const simplify = (pts: Pt[]): Pt[] => {
    if (pts.length <= 2) return pts;
    const out: Pt[] = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !lineClear(pts[i], pts[j])) j -= 1;
      out.push(pts[j]);
      i = j;
    }
    return out;
  };

  let loop: Pt[];
  const forwardCells = startCell >= 0 && endCell >= 0 ? findPath(startCell, endCell) : null;
  if (!forwardCells) {
    loop = [clampedStart, clampedEnd, clampedStart];
  } else {
    const forward = simplify(cellsToPoints(forwardCells, clampedStart, clampedEnd));
    const penalty = new Set(forwardCells);
    const backCells =
      startCell === endCell ? null : findPath(endCell, startCell, penalty);
    const back = backCells
      ? simplify(cellsToPoints(backCells, clampedEnd, clampedStart))
      : [...forward].reverse();
    loop = [...forward];
    for (let i = 1; i < back.length; i += 1) loop.push(back[i]);
    if (loop.length > 1) {
      const first = loop[0];
      const last = loop[loop.length - 1];
      if (Math.hypot(first.x - last.x, first.z - last.z) < 0.05) loop.pop();
    }
  }
  if (loop.length < 3) {
    const r = Math.max(0.25, Math.min(space.halfX, space.halfZ) * 0.35);
    loop = [
      { x: space.centerX - r, z: space.centerZ - r * 0.4 },
      { x: space.centerX, z: space.centerZ - r },
      { x: space.centerX + r, z: space.centerZ + r * 0.4 },
      { x: space.centerX, z: space.centerZ + r }
    ];
  }

  // Lissage Catmull-Rom fermé + table de longueur d'arc.
  const dense: Pt[] = [];
  const n = loop.length;
  const segSamples = 10;
  for (let i = 0; i < n; i += 1) {
    const p0 = loop[(i - 1 + n) % n];
    const p1 = loop[i];
    const p2 = loop[(i + 1) % n];
    const p3 = loop[(i + 2) % n];
    for (let j = 0; j < segSamples; j += 1) {
      const t = j / segSamples;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      dense.push({ x, z });
    }
  }
  const samples: Array<{ x: number; z: number; s: number }> = [];
  let acc = 0;
  for (let i = 0; i < dense.length; i += 1) {
    const cur = dense[i];
    if (i > 0) {
      const prev = dense[i - 1];
      acc += Math.hypot(cur.x - prev.x, cur.z - prev.z);
    }
    samples.push({ x: cur.x, z: cur.z, s: acc });
  }
  // Point de fermeture pour un modulo propre.
  samples.push({ x: dense[0].x, z: dense[0].z, s: acc });
  const totalLength = Math.max(0.1, acc);

  return {
    spaceId: space.id,
    height,
    targetHeight: Math.max(0.35, Math.min(1.05, height * 0.5)),
    lookAhead: norm.lookAhead,
    totalSeconds: norm.duration,
    totalLength,
    reverse: norm.reverse,
    samples
  };
}

function sampleAt(plan: ImmersionPlan, s: number): Pt {
  const total = plan.totalLength;
  let d = s % total;
  if (d < 0) d += total;
  const arr = plan.samples;
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].s <= d) lo = mid;
    else hi = mid;
  }
  const a = arr[lo];
  const b = arr[Math.min(arr.length - 1, lo + 1)];
  const span = Math.max(1e-5, b.s - a.s);
  const k = Math.max(0, Math.min(1, (d - a.s) / span));
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
}

export function getImmersionPoseAt(plan: ImmersionPlan, timeSeconds: number): DronePose {
  const total = Math.max(0.001, plan.totalSeconds);
  let time = timeSeconds % total;
  if (time < 0) time += total;
  const frac = time / total;
  const dir = plan.reverse ? -1 : 1;
  const s = (plan.reverse ? 1 - frac : frac) * plan.totalLength;
  const pos = sampleAt(plan, s);
  const target = sampleAt(plan, s + dir * plan.lookAhead);
  return {
    position: [pos.x, plan.height, pos.z],
    target: [target.x, plan.targetHeight, target.z]
  };
}
