import { PolygonPoint } from '../types';

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Longueurs réelles des côtés d'un polygone fermé (P_i vers P_{i+1}). */
export function polygonSideLengths(points: PolygonPoint[]): number[] {
  if (!Array.isArray(points) || points.length < 2) return [];
  return points.map((p, i) => {
    const q = points[(i + 1) % points.length];
    return Math.hypot(q.x - p.x, q.z - p.z);
  });
}

/** Surface d'un polygone régulier à partir du nombre de côtés et de la longueur d'un côté. */
export function regularPolygonAreaFromSide(sides: number, side: number): number {
  const n = Math.max(3, Math.min(12, Math.round(sides)));
  const s = Math.max(0.01, side);
  return (n * s * s) / (4 * Math.tan(Math.PI / n));
}

/** Longueur d'un côté d'un polygone régulier à partir de la surface. */
export function regularPolygonSideFromArea(sides: number, area: number): number {
  const n = Math.max(3, Math.min(12, Math.round(sides)));
  const a = Math.max(0.01, area);
  return Math.sqrt((4 * a * Math.tan(Math.PI / n)) / n);
}

function rotateAndCenter(points: PolygonPoint[], reference?: PolygonPoint[]): PolygonPoint[] {
  let pts = points.map((p) => ({ ...p }));
  if (reference && reference.length >= 2) {
    const refAngle = Math.atan2(reference[1].z - reference[0].z, reference[1].x - reference[0].x);
    const genAngle = Math.atan2(pts[1].z - pts[0].z, pts[1].x - pts[0].x);
    const delta = refAngle - genAngle;
    const c = Math.cos(delta);
    const s = Math.sin(delta);
    pts = pts.map((p) => ({ x: p.x * c - p.z * s, z: p.x * s + p.z * c }));
  }
  // Recentre sur le centre de la boîte englobante pour rester lisible dans l'éditeur.
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minZ = Math.min(...pts.map((p) => p.z));
  const maxZ = Math.max(...pts.map((p) => p.z));
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  return pts.map((p) => ({ x: round3(p.x - cx), z: round3(p.z - cz) }));
}

/**
 * Construit un polygone convexe cyclique à partir des longueurs de ses côtés,
 * dans l'ordre. Retourne null si l'inégalité polygonale n'est pas respectée.
 * Les longueurs sont respectées exactement (aux arrondis d'affichage près).
 */
export function polygonFromSideLengths(
  lengths: number[],
  reference?: PolygonPoint[]
): PolygonPoint[] | null {
  if (!Array.isArray(lengths) || lengths.length < 3 || lengths.length > 12) return null;
  const L = lengths.map((v) => Number(v));
  if (L.some((v) => !Number.isFinite(v) || v <= 0)) return null;
  const sum = L.reduce((acc, v) => acc + v, 0);
  const max = Math.max(...L);
  if (max >= sum - max - 1e-6) return null;
  const n = L.length;

  const minorAngles = (R: number, skip = -1): number[] =>
    L.map((len, i) =>
      i === skip ? 0 : 2 * Math.asin(Math.min(1, len / (2 * R)))
    );

  const fCenterInside = (R: number) =>
    minorAngles(R).reduce((acc, a) => acc + a, 0) - Math.PI * 2;

  let arcs: number[] = [];
  const Rmin = max / 2 + 1e-9;
  const fMin = fCenterInside(Rmin);
  if (fMin >= -1e-9) {
    // Centre du cercle à l'intérieur (ou sur un côté) : tous les arcs sont mineurs.
    let lo = Rmin;
    let hi = Math.max(Rmin * 2, max);
    let guard = 0;
    while (fCenterInside(hi) > 0 && guard < 80) {
      hi *= 2;
      guard += 1;
    }
    for (let i = 0; i < 110; i += 1) {
      const mid = (lo + hi) / 2;
      if (fCenterInside(mid) > 0) lo = mid;
      else hi = mid;
    }
    const R = (lo + hi) / 2;
    arcs = minorAngles(R);
  } else {
    // Centre à l'extérieur : le plus grand côté utilise l'arc majeur.
    const maxIdx = L.indexOf(max);
    const g = (R: number) => {
      const angles = minorAngles(R);
      const others = angles.reduce((acc, a, i) => (i === maxIdx ? acc : acc + a), 0);
      return others - angles[maxIdx];
    };
    let lo = Rmin;
    let hi = Math.max(Rmin * 2, max);
    let guard = 0;
    while (g(hi) < 0 && guard < 80) {
      hi *= 2;
      guard += 1;
    }
    for (let i = 0; i < 110; i += 1) {
      const mid = (lo + hi) / 2;
      if (g(mid) < 0) lo = mid;
      else hi = mid;
    }
    const R = (lo + hi) / 2;
    const angles = minorAngles(R);
    arcs = angles.map((a, i) => (i === maxIdx ? Math.PI * 2 - a : a));
  }

  if (arcs.some((a) => !Number.isFinite(a) || a <= 0)) return null;
  const total = arcs.reduce((acc, a) => acc + a, 0);
  if (Math.abs(total - Math.PI * 2) > 1e-3) return null;

  const R = (() => {
    // Retrouve le rayon à partir du premier côté et de son arc.
    const s = Math.sin(arcs[0] / 2);
    return s > 1e-9 ? L[0] / (2 * s) : null;
  })();
  if (!R || !Number.isFinite(R)) return null;

  const pts: PolygonPoint[] = [];
  let theta = -Math.PI / 2;
  for (let i = 0; i < n; i += 1) {
    pts.push({ x: R * Math.cos(theta), z: R * Math.sin(theta) });
    theta += arcs[i];
  }
  return rotateAndCenter(pts, reference);
}
