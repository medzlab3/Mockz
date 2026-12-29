import type {
  FreePanelItem,
  FurnitureItem,
  SpaceProject,
  SpaceZone
} from './types';
import { FURNITURE_SPECS } from './furniture';
import { makeId } from './utils/format';

// ─────────────────────────────────────────────────────────────
//  Modèles d'aménagement : une sélection enregistrée (mobilier,
//  panneaux libres, zones) réutilisable dans n'importe quel projet.
//  Positions stockées relatives au centre de la sélection.
// ─────────────────────────────────────────────────────────────

export type TemplateFurniture = {
  type: 'furniture';
  dx: number;
  dz: number;
  item: Omit<FurnitureItem, 'id' | 'x' | 'z'>;
};
export type TemplatePanel = {
  type: 'freePanel';
  dx: number;
  dz: number;
  item: Omit<FreePanelItem, 'id' | 'x' | 'z'>;
};
export type TemplateZone = {
  type: 'zone';
  dx: number;
  dz: number;
  item: Omit<SpaceZone, 'id' | 'x' | 'z'>;
};
export type TemplateEntry = TemplateFurniture | TemplatePanel | TemplateZone;

export interface SpaceTemplate {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Encombrement de la sélection d'origine (m). */
  width: number;
  depth: number;
  entries: TemplateEntry[];
}

export const TEMPLATES_KEY = 'mockz-space-templates-v1';
export const MAX_TEMPLATE_ENTRIES = 120;
export const MAX_TEMPLATES = 40;

export interface TemplateSelection {
  furnitureIds?: string[];
  freePanelIds?: string[];
  zoneIds?: string[];
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const finite = (v: unknown, fallback = 0) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

interface Box2D {
  x: number;
  z: number;
  width: number;
  depth: number;
}

function boxOf(item: Box2D): Box2D {
  const w = Math.max(0.05, finite(item.width, 1));
  const d = Math.max(0.05, finite(item.depth, 1));
  return { x: finite(item.x), z: finite(item.z), width: w, depth: d };
}

function envelopeOf(boxes: Box2D[]): { centerX: number; centerZ: number; width: number; depth: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x - b.width / 2);
    maxX = Math.max(maxX, b.x + b.width / 2);
    minZ = Math.min(minZ, b.z - b.depth / 2);
    maxZ = Math.max(maxZ, b.z + b.depth / 2);
  }
  if (!Number.isFinite(minX)) return { centerX: 0, centerZ: 0, width: 0, depth: 0 };
  return {
    centerX: (minX + maxX) / 2,
    centerZ: (minZ + maxZ) / 2,
    width: round2(maxX - minX),
    depth: round2(maxZ - minZ)
  };
}

/** Extrait une sélection en modèle réutilisable. Renvoie null si la sélection est vide. */
export function extractTemplate(
  name: string,
  source: Pick<SpaceProject, 'furniture' | 'freePanels' | 'zones'>,
  selection: TemplateSelection,
  now: Date = new Date()
): SpaceTemplate | null {
  const furnIds = new Set(selection.furnitureIds ?? []);
  const panelIds = new Set(selection.freePanelIds ?? []);
  const zoneIds = new Set(selection.zoneIds ?? []);
  const furn = (source.furniture ?? []).filter((f) => furnIds.has(f.id));
  const panels = (source.freePanels ?? []).filter((p) => panelIds.has(p.id));
  const zones = (source.zones ?? []).filter((z) => zoneIds.has(z.id));
  if (furn.length + panels.length + zones.length === 0) return null;
  const env = envelopeOf([
    ...furn.map(boxOf),
    ...panels.map(boxOf),
    ...zones.map(boxOf)
  ]);
  const entries: TemplateEntry[] = [];
  for (const f of furn) {
    const { id: _id, x, z, ...rest } = f;
    entries.push({
      type: 'furniture',
      dx: round2(x - env.centerX),
      dz: round2(z - env.centerZ),
      item: rest
    });
  }
  for (const p of panels) {
    const { id: _id, x, z, ...rest } = p;
    entries.push({
      type: 'freePanel',
      dx: round2(x - env.centerX),
      dz: round2(z - env.centerZ),
      item: rest
    });
  }
  for (const z of zones) {
    const { id: _id, x, z: zi, ...rest } = z;
    entries.push({
      type: 'zone',
      dx: round2(x - env.centerX),
      dz: round2(zi - env.centerZ),
      item: rest
    });
  }
  const stamp = now.toISOString();
  return {
    id: makeId('tpl'),
    name: (name.trim() || 'Modèle').slice(0, 40),
    createdAt: stamp,
    updatedAt: stamp,
    width: env.width,
    depth: env.depth,
    entries: entries.slice(0, MAX_TEMPLATE_ENTRIES)
  };
}

/** Encombrement d'un modèle (pour l'affichage). */
export function templateEnvelope(entries: TemplateEntry[]): { width: number; depth: number } {
  const boxes = entries.map((e) => ({
    x: e.dx,
    z: e.dz,
    width: Math.max(0.05, finite((e.item as { width?: number }).width, 1)),
    depth: Math.max(0.05, finite((e.item as { depth?: number }).depth, 1))
  }));
  const env = envelopeOf(boxes);
  return { width: env.width, depth: env.depth };
}

export interface InstantiateOptions {
  /** Centre d'insertion dans le projet (m). */
  center?: { x: number; z: number };
  /** Borne une position finale (par exemple dans l'enceinte). */
  clamp?: (x: number, z: number, width: number, depth: number) => { x: number; z: number };
}

export interface InstantiatedTemplate {
  furniture: FurnitureItem[];
  freePanels: FreePanelItem[];
  zones: SpaceZone[];
}

/** Crée les éléments d'un modèle autour d'un centre, avec de nouveaux identifiants. */
export function instantiateTemplate(
  template: SpaceTemplate,
  opts: InstantiateOptions = {}
): InstantiatedTemplate {
  const center = opts.center ?? { x: 0, z: 0 };
  const out: InstantiatedTemplate = { furniture: [], freePanels: [], zones: [] };
  for (const entry of template.entries) {
    const x = round2(center.x + entry.dx);
    const z = round2(center.z + entry.dz);
    if (entry.type === 'furniture') {
      const it = entry.item as Omit<FurnitureItem, 'id' | 'x' | 'z'>;
      const clamped = opts.clamp ? opts.clamp(x, z, it.width, it.depth) : { x, z };
      out.furniture.push({
        ...it,
        id: makeId('fur'),
        x: round2(clamped.x),
        z: round2(clamped.z),
        hidden: false,
        locked: false,
        groupId: null
      });
    } else if (entry.type === 'freePanel') {
      const it = entry.item as Omit<FreePanelItem, 'id' | 'x' | 'z'>;
      const clamped = opts.clamp ? opts.clamp(x, z, it.width, it.depth) : { x, z };
      out.freePanels.push({
        ...it,
        id: makeId('fpl'),
        x: round2(clamped.x),
        z: round2(clamped.z),
        hidden: false,
        locked: false,
        groupId: null
      });
    } else {
      const it = entry.item as Omit<SpaceZone, 'id' | 'x' | 'z'>;
      const clamped = opts.clamp ? opts.clamp(x, z, it.width, it.depth) : { x, z };
      out.zones.push({
        ...it,
        id: makeId('zone'),
        x: round2(clamped.x),
        z: round2(clamped.z)
      });
    }
  }
  return out;
}

/** Nettoie un modèle relu du stockage local. */
export function sanitizeTemplate(raw: unknown): SpaceTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<SpaceTemplate>;
  if (typeof t.id !== 'string' || !t.id) return null;
  if (!Array.isArray(t.entries)) return null;
  const entries: TemplateEntry[] = [];
  for (const rawEntry of t.entries) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const e = rawEntry as Partial<TemplateEntry> & { item?: Record<string, unknown> };
    if (!e.item || typeof e.item !== 'object') continue;
    const dx = finite(e.dx);
    const dz = finite(e.dz);
    if (e.type === 'furniture') {
      const kind = e.item.kind as keyof typeof FURNITURE_SPECS;
      if (typeof kind !== 'string' || !FURNITURE_SPECS[kind]) continue;
      entries.push({ type: 'furniture', dx, dz, item: e.item as TemplateFurniture['item'] });
    } else if (e.type === 'freePanel') {
      if (typeof e.item.width !== 'number' || typeof e.item.height !== 'number') continue;
      entries.push({ type: 'freePanel', dx, dz, item: e.item as unknown as TemplatePanel['item'] });
    } else if (e.type === 'zone') {
      if (typeof e.item.name !== 'string') continue;
      entries.push({ type: 'zone', dx, dz, item: e.item as unknown as TemplateZone['item'] });
    }
    if (entries.length >= MAX_TEMPLATE_ENTRIES) break;
  }
  if (entries.length === 0) return null;
  const env = templateEnvelope(entries);
  const stamp = typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString();
  return {
    id: t.id,
    name: typeof t.name === 'string' && t.name.trim() ? t.name.slice(0, 40) : 'Modèle',
    createdAt: stamp,
    updatedAt: typeof t.updatedAt === 'string' ? t.updatedAt : stamp,
    width: round2(finite(t.width, env.width)),
    depth: round2(finite(t.depth, env.depth)),
    entries
  };
}

// ── Stockage local (tolérant aux erreurs et au quota) ─────────

export function loadTemplates(): SpaceTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeTemplate)
      .filter((t): t is SpaceTemplate => !!t)
      .slice(0, MAX_TEMPLATES);
  } catch {
    return [];
  }
}

function writeTemplates(list: SpaceTemplate[]): void {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(list.slice(0, MAX_TEMPLATES)));
  } catch {
    /* quota ou mode privé : le modèle reste en mémoire de session */
  }
}

export function addTemplate(template: SpaceTemplate): SpaceTemplate[] {
  const list = [template, ...loadTemplates().filter((t) => t.id !== template.id)].slice(
    0,
    MAX_TEMPLATES
  );
  writeTemplates(list);
  return list;
}

export function removeTemplate(id: string): SpaceTemplate[] {
  const list = loadTemplates().filter((t) => t.id !== id);
  writeTemplates(list);
  return list;
}

export function renameTemplate(id: string, name: string): SpaceTemplate[] {
  const clean = name.trim().slice(0, 40);
  if (!clean) return loadTemplates();
  const list = loadTemplates().map((t) =>
    t.id === id ? { ...t, name: clean, updatedAt: new Date().toISOString() } : t
  );
  writeTemplates(list);
  return list;
}
