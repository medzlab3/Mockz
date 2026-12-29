import type { PlanBackground, SafetyKind, SafetyMarker, SpaceZone } from './types';
import { makeId } from './utils/format';

/** Modèles de zones proposés à la création (nom + couleur). */
export const ZONE_PRESETS: Array<{ name: string; color: string }> = [
  { name: 'Accueil', color: '#ffc300' },
  { name: 'Bar', color: '#e0664a' },
  { name: 'Scène', color: '#6aa9ff' },
  { name: 'Réserve', color: '#9b8cff' },
  { name: 'Boutique', color: '#5ad2a0' },
  { name: 'Atelier', color: '#e78fd0' }
];

/** Palette courte pour recolorer une zone. */
export const ZONE_COLORS: string[] = [
  '#ffc300',
  '#e0664a',
  '#6aa9ff',
  '#9b8cff',
  '#5ad2a0',
  '#e78fd0',
  '#f0a35e',
  '#8a94a6'
];

export const SAFETY_KINDS: Array<{
  kind: SafetyKind;
  label: string;
  short: string;
  color: string;
}> = [
  { kind: 'extinguisher', label: 'Extincteur', short: 'EX', color: '#c0392b' },
  { kind: 'firstaid', label: 'Poste de secours', short: 'PS', color: '#2e8b57' },
  { kind: 'exit', label: 'Issue de secours', short: 'IS', color: '#2e8b57' }
];

export const ZONE_MIN_SIZE = 0.5;
export const ZONE_MAX_SIZE = 60;

export function safetyKindMeta(kind: SafetyKind) {
  return SAFETY_KINDS.find((s) => s.kind === kind) ?? SAFETY_KINDS[0];
}

/** Aimante les bords d'une zone sur les murs / le centre de la pièce (bord à bord). */
export function snapZoneToRoom(
  zone: { width: number; depth: number },
  room: { minX: number; maxX: number; minZ: number; maxZ: number },
  x: number,
  z: number,
  threshold = 0.14
): { x: number; z: number } {
  const cx = (room.minX + room.maxX) / 2;
  const cz = (room.minZ + room.maxZ) / 2;
  let nx = x;
  let nz = z;
  const xs: Array<[number, number]> = [
    [room.minX + zone.width / 2, Math.abs(x - (room.minX + zone.width / 2))],
    [room.maxX - zone.width / 2, Math.abs(x - (room.maxX - zone.width / 2))],
    [cx, Math.abs(x - cx)]
  ];
  for (const [cand, d] of xs) if (d < threshold) nx = cand;
  const zs: Array<[number, number]> = [
    [room.minZ + zone.depth / 2, Math.abs(z - (room.minZ + zone.depth / 2))],
    [room.maxZ - zone.depth / 2, Math.abs(z - (room.maxZ - zone.depth / 2))],
    [cz, Math.abs(z - cz)]
  ];
  for (const [cand, d] of zs) if (d < threshold) nz = cand;
  return {
    x: Math.round(Math.max(room.minX + zone.width / 2, Math.min(room.maxX - zone.width / 2, nx)) * 100) / 100,
    z: Math.round(Math.max(room.minZ + zone.depth / 2, Math.min(room.maxZ - zone.depth / 2, nz)) * 100) / 100
  };
}

export function zoneArea(zone: Pick<SpaceZone, 'width' | 'depth'>): number {
  return Math.max(0, zone.width) * Math.max(0, zone.depth);
}

/** Crée une zone centrée en (x, z) avec un nom unique dans le projet. */
export function createZone(
  preset: { name: string; color: string },
  x: number,
  z: number,
  width: number,
  depth: number,
  existing: Array<Pick<SpaceZone, 'name'>> = []
): SpaceZone {
  const names = new Set(existing.map((e) => e.name));
  let name = preset.name;
  if (names.has(name)) {
    let i = 2;
    while (names.has(`${preset.name} ${i}`)) i += 1;
    name = `${preset.name} ${i}`;
  }
  return {
    id: makeId('zone'),
    name,
    color: preset.color,
    x: Math.round(x * 100) / 100,
    z: Math.round(z * 100) / 100,
    width: Math.round(Math.max(ZONE_MIN_SIZE, width) * 100) / 100,
    depth: Math.round(Math.max(ZONE_MIN_SIZE, depth) * 100) / 100
  };
}

export function createSafetyMarker(kind: SafetyKind, x: number, z: number): SafetyMarker {
  return {
    id: makeId('saf'),
    kind,
    x: Math.round(x * 100) / 100,
    z: Math.round(z * 100) / 100
  };
}

const asNumber = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

const clampNum = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Filtre et borne les zones relues depuis un projet enregistré. */
export function sanitizeZones(raw: unknown): SpaceZone[] {
  if (!Array.isArray(raw)) return [];
  const out: SpaceZone[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const z = entry as Partial<SpaceZone>;
    if (typeof z.id !== 'string' || !z.id) continue;
    out.push({
      id: z.id,
      name: typeof z.name === 'string' && z.name.trim() ? z.name.slice(0, 40) : 'Zone',
      color: typeof z.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(z.color) ? z.color : ZONE_PRESETS[0].color,
      x: clampNum(asNumber(z.x, 0), -200, 200),
      z: clampNum(asNumber(z.z, 0), -200, 200),
      width: clampNum(asNumber(z.width, 2), ZONE_MIN_SIZE, ZONE_MAX_SIZE),
      depth: clampNum(asNumber(z.depth, 2), ZONE_MIN_SIZE, ZONE_MAX_SIZE)
    });
  }
  return out;
}

/** Filtre et borne les équipements de sécurité relus depuis un projet enregistré. */
export function sanitizeSafety(raw: unknown): SafetyMarker[] {
  if (!Array.isArray(raw)) return [];
  const kinds = new Set<SafetyKind>(SAFETY_KINDS.map((s) => s.kind));
  const out: SafetyMarker[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const m = entry as Partial<SafetyMarker>;
    if (typeof m.id !== 'string' || !m.id) continue;
    if (!kinds.has(m.kind as SafetyKind)) continue;
    if (typeof m.x !== 'number' || typeof m.z !== 'number') continue;
    if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
    out.push({
      id: m.id,
      kind: m.kind as SafetyKind,
      x: clampNum(m.x, -200, 200),
      z: clampNum(m.z, -200, 200)
    });
  }
  return out;
}

/** Filtre le fond de plan relu depuis un projet enregistré. */
export function sanitizePlanBackground(raw: unknown): PlanBackground | null {
  if (!raw || typeof raw !== 'object') return null;
  const bg = raw as Partial<PlanBackground>;
  if (typeof bg.dataUrl !== 'string' || !bg.dataUrl.startsWith('data:image/')) return null;
  return {
    dataUrl: bg.dataUrl,
    name: typeof bg.name === 'string' ? bg.name.slice(0, 80) : undefined,
    x: clampNum(asNumber(bg.x, 0), -200, 200),
    z: clampNum(asNumber(bg.z, 0), -200, 200),
    width: clampNum(asNumber(bg.width, 4), 0.5, 200),
    height: clampNum(asNumber(bg.height, 3), 0.5, 200),
    rotation: asNumber(bg.rotation, 0),
    opacity: clampNum(asNumber(bg.opacity, 0.55), 0.05, 1),
    visible: bg.visible !== false
  };
}
