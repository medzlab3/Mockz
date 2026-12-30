import type {
  FreePanelItem,
  FurnitureItem,
  SpaceProject,
  SpaceZone,
  Ambience,
  SavedView,
  Tour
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

export interface TemplateMeta {
  tour?: Tour;
  ambience?: Ambience;
  views?: SavedView[];
}

export interface SpaceTemplate {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  /** Encombrement de la sélection d'origine (m). */
  width: number;
  depth: number;
  entries: TemplateEntry[];
  /** Parcours POV, ambiance et vues enregistrées joints au modèle. */
  meta?: TemplateMeta;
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
  source: Pick<SpaceProject, 'furniture' | 'freePanels' | 'zones'> &
    Partial<Pick<SpaceProject, 'tour' | 'ambience' | 'views'>>,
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
  const meta: TemplateMeta | undefined =
    source.tour || source.ambience || (source.views && source.views.length > 0)
      ? {
          ...(source.tour ? { tour: JSON.parse(JSON.stringify(source.tour)) as Tour } : {}),
          ...(source.ambience ? { ambience: source.ambience } : {}),
          ...(source.views && source.views.length > 0
            ? { views: JSON.parse(JSON.stringify(source.views)) as SavedView[] }
            : {})
        }
      : undefined;
  const stamp = now.toISOString();
  return {
    id: makeId('tpl'),
    name: (name.trim() || 'Modèle').slice(0, 40),
    createdAt: stamp,
    updatedAt: stamp,
    width: env.width,
    depth: env.depth,
    entries: entries.slice(0, MAX_TEMPLATE_ENTRIES),
    ...(meta ? { meta } : {})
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
  meta?: TemplateMeta;
}

/** Crée les éléments d'un modèle autour d'un centre, avec de nouveaux identifiants. */
export function instantiateTemplate(
  template: SpaceTemplate,
  opts: InstantiateOptions = {}
): InstantiatedTemplate {
  const center = opts.center ?? { x: 0, z: 0 };
  const out: InstantiatedTemplate = {
    furniture: [],
    freePanels: [],
    zones: [],
    ...(template.meta ? { meta: JSON.parse(JSON.stringify(template.meta)) as TemplateMeta } : {})
  };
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


/** Exporte un modèle en fichier JSON (échange entre postes). */
export function templateToJson(template: SpaceTemplate): string {
  return JSON.stringify({ format: 'mockz-template', version: 1, template }, null, 2);
}

/** Relit un modèle exporté en JSON (enveloppe ou modèle brut). */
export function parseTemplateJson(text: string): SpaceTemplate | null {
  try {
    const data = JSON.parse(text) as { format?: string; template?: unknown } | SpaceTemplate;
    const raw = (data as { template?: unknown }).template ?? data;
    const sanitized = sanitizeTemplate(raw);
    if (!sanitized) return null;
    const metaRaw = (raw as { meta?: unknown } | null)?.meta;
    if (metaRaw && typeof metaRaw === 'object') {
      sanitized.meta = JSON.parse(JSON.stringify(metaRaw)) as TemplateMeta;
    }
    return sanitized;
  } catch {
    return null;
  }
}

/** Vignette SVG d'aperçu du modèle (plan miniature coloré). */
export function templatePreviewSvg(template: SpaceTemplate, size = 120): string {
  const w = Math.max(0.5, template.width);
  const d = Math.max(0.5, template.depth);
  const pad = 6;
  const scale = Math.min((size - pad * 2) / w, (size - pad * 2) / d);
  const ox = pad + (size - pad * 2 - w * scale) / 2;
  const oy = pad + (size - pad * 2 - d * scale) / 2;
  const rects = template.entries.map((e) => {
    const it = e.item as { width?: number; depth?: number; color?: string };
    const ew = Math.max(0.05, it.width ?? 0.4) * scale;
    const ed = Math.max(0.05, it.depth ?? 0.4) * scale;
    const cx = ox + (e.dx + w / 2) * scale;
    const cy = oy + (e.dz + d / 2) * scale;
    const fill =
      e.type === 'zone'
        ? typeof e.item.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(e.item.color)
          ? e.item.color
          : '#8a6a3a'
        : e.type === 'freePanel'
          ? '#6aa9ff'
          : '#ffc300';
    return `<rect x="${(cx - ew / 2).toFixed(1)}" y="${(cy - ed / 2).toFixed(1)}" width="${Math.max(1.5, ew).toFixed(1)}" height="${Math.max(1.5, ed).toFixed(1)}" fill="${fill}" opacity="0.8"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="10" fill="#14100c"/>${rects.join('')}</svg>`;
}

export function templatePreviewDataUrl(template: SpaceTemplate, size = 120): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(templatePreviewSvg(template, size))}`;
}

/** Télécharge un modèle en fichier .mockz-template.json (navigateur). */
export function downloadTemplateFile(template: SpaceTemplate): string {
  const name = `${(template.name || 'modele').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'modele'}.mockz-template.json`;
  if (typeof document !== 'undefined') {
    try {
      const blob = new Blob([templateToJson(template)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      /* ignore */
    }
  }
  return name;
}

// ── Suivi d'utilisation des modèles (pour proposer la purge des inutilisés) ──
const TEMPLATE_USAGE_KEY = 'mockz-space-template-usage';

export function readTemplateUsage(): Record<string, string> {
  try {
    const raw = localStorage.getItem(TEMPLATE_USAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) if (typeof v === 'string') out[k] = v;
    return out;
  } catch {
    return {};
  }
}

export function touchTemplateUsage(id: string, now: Date = new Date()): void {
  try {
    const usage = readTemplateUsage();
    usage[id] = now.toISOString();
    localStorage.setItem(TEMPLATE_USAGE_KEY, JSON.stringify(usage));
  } catch {
    /* ignore */
  }
}

/**
 * Modèles inutilisés : jamais utilisés et créés depuis plus de `minAgeDays`
 * jours, ou dernière utilisation plus ancienne que `idleDays` jours.
 */
export function unusedTemplateIds(
  templates: SpaceTemplate[],
  now: Date = new Date(),
  minAgeDays = 7,
  idleDays = 60
): string[] {
  const usage = readTemplateUsage();
  const out: string[] = [];
  for (const tpl of templates) {
    const used = usage[tpl.id];
    if (used) {
      const ts = new Date(used).getTime();
      if (Number.isFinite(ts) && now.getTime() - ts > idleDays * 86_400_000) out.push(tpl.id);
    } else {
      const created = new Date(tpl.createdAt).getTime();
      if (Number.isFinite(created) && now.getTime() - created > minAgeDays * 86_400_000) out.push(tpl.id);
    }
  }
  return out;
}
