import {
  PageFormat,
  PageSlot,
  PageTemplateLayoutId,
  PageTemplateValues,
  PageTone
} from '../types';
import { printSize } from './printFormat';
import { ImageSlot, imageSlots } from './pageImages';

export interface TemplateFieldDef {
  key: 'title' | 'subtitle' | 'body' | 'footer';
  label: string;
  multiline?: boolean;
  placeholder?: string;
}

export interface TemplateDef {
  id: PageTemplateLayoutId;
  label: string;
  description: string;
  fields: TemplateFieldDef[];
  supportsImages: boolean;
}

const TITLE_FIELD: TemplateFieldDef = { key: 'title', label: 'Titre', placeholder: 'Titre de la page' };
const SUBTITLE_FIELD: TemplateFieldDef = {
  key: 'subtitle',
  label: 'Sous-titre',
  placeholder: 'Sous-titre ou édition'
};
const BODY_FIELD: TemplateFieldDef = {
  key: 'body',
  label: 'Texte',
  multiline: true,
  placeholder: 'Votre texte…'
};
const FOOTER_FIELD: TemplateFieldDef = {
  key: 'footer',
  label: 'Pied de page',
  placeholder: 'MARQUE'
};

/** Modèles de pages intégrés. */
export const PAGE_TEMPLATES: TemplateDef[] = [
  {
    id: 'cover',
    label: 'Couverture',
    description: 'Titre, sous-titre et visuel plein cadre sur la moitié haute.',
    fields: [TITLE_FIELD, SUBTITLE_FIELD, FOOTER_FIELD],
    supportsImages: true
  },
  {
    id: 'section',
    label: 'Ouverture de section',
    description: 'Sur-titre, grand titre et sous-titre sur fond plein.',
    fields: [SUBTITLE_FIELD, TITLE_FIELD, FOOTER_FIELD],
    supportsImages: false
  },
  {
    id: 'text',
    label: 'Texte courant',
    description: 'Titre, filet d’accent et texte long en colonne.',
    fields: [TITLE_FIELD, BODY_FIELD, FOOTER_FIELD],
    supportsImages: false
  },
  {
    id: 'quote',
    label: 'Citation',
    description: 'Grande citation et attribution.',
    fields: [BODY_FIELD, TITLE_FIELD, FOOTER_FIELD],
    supportsImages: false
  },
  {
    id: 'grid',
    label: 'Galerie 1 à 4 images',
    description: 'Titre et zone de 1 à 4 visuels (ajoutez les images dans Design).',
    fields: [TITLE_FIELD, SUBTITLE_FIELD, FOOTER_FIELD],
    supportsImages: true
  },
  {
    id: 'contact',
    label: 'Contact & infos',
    description: 'Titre, coordonnées et pied de page.',
    fields: [TITLE_FIELD, BODY_FIELD, FOOTER_FIELD],
    supportsImages: false
  },
  {
    id: 'summary',
    label: 'Sommaire automatique',
    description: 'Liste les pages qui portent un titre, mise à jour à chaque modification.',
    fields: [TITLE_FIELD, SUBTITLE_FIELD, FOOTER_FIELD],
    supportsImages: false
  }
];

export function getTemplateDef(layoutId: PageTemplateLayoutId): TemplateDef {
  return PAGE_TEMPLATES.find((t) => t.id === layoutId) || PAGE_TEMPLATES[0];
}

export const DEFAULT_TEMPLATE_VALUES: Record<PageTemplateLayoutId, PageTemplateValues> = {
  cover: {
    title: 'Votre titre',
    subtitle: 'Sous-titre · Édition',
    body: '',
    footer: 'MARQUE',
    accent: '#ffc300',
    tone: 'dark'
  },
  section: {
    title: 'Section 01',
    subtitle: 'Titre de la section',
    body: '',
    footer: '',
    accent: '#ffc300',
    tone: 'light'
  },
  text: {
    title: 'Titre du chapitre',
    subtitle: '',
    body: 'Écrivez ici votre texte.\n\nUn second paragraphe pour détailler.',
    footer: '',
    accent: '#ffc300',
    tone: 'light'
  },
  quote: {
    title: '',
    subtitle: '— Auteur',
    body: '« Une citation qui marque l’esprit. »',
    footer: '',
    accent: '#ffc300',
    tone: 'light'
  },
  grid: {
    title: 'Galerie',
    subtitle: 'Quatre regards',
    body: '',
    footer: '',
    accent: '#ffc300',
    tone: 'light'
  },
  contact: {
    title: 'Contact',
    subtitle: '',
    body: '12 rue des Ateliers\n75011 Paris\nbonjour@exemple.fr\n+33 1 23 45 67 89',
    footer: 'MARQUE',
    accent: '#ffc300',
    tone: 'kraft'
  },
  summary: {
    title: 'Sommaire',
    subtitle: '',
    body: '',
    footer: 'MARQUE',
    accent: '#ffc300',
    tone: 'light'
  }
};

const TONES: Record<PageTone, { bg: string; text: string; muted: string; line: string }> = {
  light: { bg: '#fbf8f0', text: '#1b1814', muted: '#6d6455', line: '#d8cfbd' },
  dark: { bg: '#15110b', text: '#f6f0e1', muted: '#b8ab8f', line: '#3a3225' },
  kraft: { bg: '#d9c19a', text: '#2e2318', muted: '#5c4630', line: '#b39a70' }
};

const HEX_RE = /^#[0-9a-f]{6}$/i;
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS = "'Helvetica Neue', Helvetica, Arial, sans-serif";

export function escapeXml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function sanitizeTemplateValues(
  layoutId: PageTemplateLayoutId,
  raw: unknown
): PageTemplateValues {
  const base = DEFAULT_TEMPLATE_VALUES[layoutId] || DEFAULT_TEMPLATE_VALUES.cover;
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const str = (key: keyof PageTemplateValues, max: number): string => {
    const v = r[key];
    return typeof v === 'string' ? v.slice(0, max) : String(base[key]);
  };
  const tone = r.tone === 'light' || r.tone === 'dark' || r.tone === 'kraft' ? r.tone : base.tone;
  const accentRaw = typeof r.accent === 'string' && HEX_RE.test(r.accent) ? r.accent : base.accent;
  return {
    title: str('title', 120),
    subtitle: str('subtitle', 120),
    body: str('body', 600),
    footer: str('footer', 60),
    accent: accentRaw.toLowerCase(),
    tone
  };
}

/** Découpe un texte en lignes d'au plus `maxChars` caractères. */
export function wrapText(text: string, maxChars: number): string[] {
  const max = Math.max(4, Math.floor(maxChars));
  const out: string[] = [];
  for (const para of String(text ?? '').split(/\r?\n/)) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      if (!line) line = w;
      else if ((line + ' ' + w).length <= max) line += ' ' + w;
      else {
        out.push(line);
        line = w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

interface TextBlockOptions {
  lines: string[];
  x: number;
  y: number;
  size: number;
  lineHeight: number;
  fill: string;
  font: string;
  weight?: string;
  italic?: boolean;
  anchor?: 'start' | 'middle' | 'end';
  opacity?: number;
  letterSpacing?: number;
}

function textBlock(o: TextBlockOptions): string {
  const attrs = [
    `x="${o.x}"`,
    `y="${o.y}"`,
    `font-family="${o.font}"`,
    `font-size="${o.size}"`,
    `fill="${o.fill}"`,
    o.weight ? `font-weight="${o.weight}"` : '',
    o.italic ? 'font-style="italic"' : '',
    o.anchor ? `text-anchor="${o.anchor}"` : '',
    o.opacity !== undefined ? `opacity="${o.opacity}"` : '',
    o.letterSpacing ? `letter-spacing="${o.letterSpacing}"` : ''
  ]
    .filter(Boolean)
    .join(' ');
  const spans = o.lines
    .map(
      (line, i) =>
        `<tspan x="${o.x}" dy="${i === 0 ? 0 : o.lineHeight}">${escapeXml(line) || ' '}</tspan>`
    )
    .join('');
  return `<text ${attrs}>${spans}</text>`;
}

function footerBlock(values: PageTemplateValues, tone: { muted: string; line: string }, W: number, H: number, M: number): string {
  if (!values.footer.trim()) return '';
  return (
    `<line x1="${M}" y1="${H - M - 26}" x2="${W - M}" y2="${H - M - 26}" stroke="${tone.line}" stroke-width="2"/>` +
    textBlock({
      lines: [values.footer.trim()],
      x: M,
      y: H - M + 6,
      size: 20,
      lineHeight: 26,
      fill: tone.muted,
      font: SANS,
      weight: '600',
      letterSpacing: 4
    }) +
    `<rect x="${W - M - 40}" y="${H - M - 10}" width="40" height="14" fill="${values.accent}"/>`
  );
}

function rule(x: number, y: number, w: number, h: number, fill: string): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
}

function clampLines(lines: string[], max: number): string[] {
  if (lines.length <= max) return lines;
  const cut = lines.slice(0, max);
  const last = cut[max - 1];
  cut[max - 1] = (last.length > 1 ? last.slice(0, -1) : last) + '…';
  return cut;
}

export interface SummaryEntry {
  page: number;
  title: string;
  subtitle?: string;
}

function summaryBlock(
  entries: SummaryEntry[],
  values: PageTemplateValues,
  tone: { text: string; muted: string; line: string },
  W: number,
  H: number,
  M: number
): string {
  const top = M + 178;
  const bottom = H - M - 60;
  const maxRows = Math.max(1, Math.floor((bottom - top) / 54));
  const rows = entries.slice(0, maxRows);
  if (rows.length === 0) {
    return textBlock({
      lines: wrapText('Ajoutez un titre aux pages pour les retrouver ici.', 40),
      x: M,
      y: top + 30,
      size: 26,
      lineHeight: 38,
      fill: tone.muted,
      font: SANS,
      italic: true
    });
  }
  let out = '';
  rows.forEach((entry, i) => {
    const y = top + i * 54;
    const title = entry.title.length > 42 ? `${entry.title.slice(0, 41)}…` : entry.title;
    out += textBlock({
      lines: [title],
      x: M,
      y,
      size: 28,
      lineHeight: 34,
      fill: tone.text,
      font: SANS,
      weight: '600'
    });
    out += `<line x1="${M + 18}" y1="${y + 8}" x2="${W - M - 58}" y2="${y + 8}" stroke="${tone.line}" stroke-width="2" stroke-dasharray="1 8"/>`;
    out += textBlock({
      lines: [String(entry.page).padStart(2, '0')],
      x: W - M,
      y,
      size: 28,
      lineHeight: 34,
      fill: values.accent,
      font: SANS,
      weight: '700',
      anchor: 'end'
    });
  });
  return out;
}

/** Rend un modèle de page en SVG (dimensions réelles en mm, viewBox 1000). */
export function renderPageTemplateSvg(
  layoutId: PageTemplateLayoutId,
  rawValues: unknown,
  format: PageFormat,
  summaryEntries: SummaryEntry[] = []
): string {
  const values = sanitizeTemplateValues(layoutId, rawValues);
  const size = printSize(format);
  const W = 1000;
  const H = Math.round((W * size.heightMm) / size.widthMm);
  const M = 84;
  const tone = TONES[values.tone];
  const accent = values.accent;
  let body = '';

  if (layoutId === 'cover') {
    const top = Math.round(H * 0.58);
    const titleLines = clampLines(wrapText(values.title, 20), 2);
    const titleY = Math.round(H * 0.71);
    body += `<line x1="${M}" y1="${top}" x2="${W}" y2="${top}" stroke="${accent}" stroke-width="10"/>`;
    body += rule(M, Math.round(H * 0.645), 64, 8, accent);
    body += textBlock({
      lines: titleLines,
      x: M,
      y: titleY,
      size: 76,
      lineHeight: 86,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    const subY = titleY + titleLines.length * 86 + 22;
    body += textBlock({
      lines: clampLines(wrapText(values.subtitle, 34), 2),
      x: M,
      y: subY,
      size: 30,
      lineHeight: 40,
      fill: tone.muted,
      font: SANS
    });
  } else if (layoutId === 'section') {
    body += rule(M, M + 10, 12, Math.round(H * 0.2), accent);
    if (values.subtitle.trim()) {
      body += textBlock({
        lines: [values.subtitle.toUpperCase()],
        x: M + 40,
        y: M + 52,
        size: 24,
        lineHeight: 30,
        fill: accent,
        font: SANS,
        weight: '700',
        letterSpacing: 6
      });
    }
    const lines = clampLines(wrapText(values.title, 15), 3);
    body += textBlock({
      lines,
      x: M + 40,
      y: M + 168,
      size: 88,
      lineHeight: 102,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    body += `<circle cx="${W - M - 30}" cy="${H - M - 150}" r="26" fill="none" stroke="${accent}" stroke-width="7"/>`;
    body += `<line x1="${M}" y1="${H - M - 60}" x2="${W - M}" y2="${H - M - 60}" stroke="${tone.line}" stroke-width="2"/>`;
  } else if (layoutId === 'text') {
    body += textBlock({
      lines: clampLines(wrapText(values.title, 26), 2),
      x: M,
      y: M + 54,
      size: 62,
      lineHeight: 74,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    body += rule(M, M + 102, 140, 6, accent);
    const paras = wrapText(values.body, 46);
    body += textBlock({
      lines: paras,
      x: M,
      y: M + 190,
      size: 27,
      lineHeight: 44,
      fill: tone.text,
      font: SANS
    });
  } else if (layoutId === 'quote') {
    body += `<text x="${M - 10}" y="${M + 170}" font-family="${SERIF}" font-size="260" fill="${accent}" opacity="0.22">“</text>`;
    const quoteLines = clampLines(wrapText(values.body, 25), 6);
    const startY = Math.round(H * 0.3);
    body += textBlock({
      lines: quoteLines,
      x: M,
      y: startY,
      size: 50,
      lineHeight: 72,
      fill: tone.text,
      font: SERIF,
      italic: true
    });
    const afterY = startY + (quoteLines.length - 1) * 72 + 70;
    body += rule(M, afterY, 90, 6, accent);
    body += textBlock({
      lines: clampLines(wrapText(values.subtitle || values.title, 36), 2),
      x: M,
      y: afterY + 52,
      size: 28,
      lineHeight: 38,
      fill: tone.muted,
      font: SANS
    });
  } else if (layoutId === 'grid') {
    body += textBlock({
      lines: clampLines(wrapText(values.title, 30), 1),
      x: M,
      y: M + 56,
      size: 56,
      lineHeight: 66,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    body += rule(M, M + 82, 100, 6, accent);
    body += textBlock({
      lines: clampLines(wrapText(values.subtitle, 50), 1),
      x: M,
      y: M + 136,
      size: 26,
      lineHeight: 34,
      fill: tone.muted,
      font: SANS
    });
    const areaY = Math.round(H * 0.26);
    const areaH = Math.round(H * 0.62);
    body += textBlock({
      lines: ['Ajoutez 1 à 4 images dans « Design ».'],
      x: W / 2,
      y: areaY + areaH / 2,
      size: 24,
      lineHeight: 30,
      fill: tone.muted,
      font: SANS,
      anchor: 'middle',
      italic: true,
      opacity: 0.85
    });
  } else if (layoutId === 'contact') {
    body += textBlock({
      lines: clampLines(wrapText(values.title, 20), 1),
      x: M,
      y: M + 64,
      size: 66,
      lineHeight: 78,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    body += rule(M, M + 104, 120, 6, accent);
    body += `<circle cx="${W - M - 34}" cy="${M + 46}" r="26" fill="none" stroke="${accent}" stroke-width="7"/>`;
    body += textBlock({
      lines: wrapText(values.body, 40),
      x: M,
      y: M + 200,
      size: 30,
      lineHeight: 52,
      fill: tone.text,
      font: SANS
    });
  } else if (layoutId === 'summary') {
    body += textBlock({
      lines: clampLines(wrapText(values.title, 24), 1),
      x: M,
      y: M + 60,
      size: 66,
      lineHeight: 78,
      fill: tone.text,
      font: SERIF,
      weight: '700'
    });
    body += rule(M, M + 96, 120, 6, accent);
    if (values.subtitle.trim()) {
      body += textBlock({
        lines: [values.subtitle.trim()],
        x: M,
        y: M + 142,
        size: 26,
        lineHeight: 34,
        fill: tone.muted,
        font: SANS
      });
    }
    body += summaryBlock(summaryEntries, values, tone, W, H, M);
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size.widthMm}mm" height="${size.heightMm}mm" viewBox="0 0 ${W} ${H}">` +
    `<rect x="0" y="0" width="${W}" height="${H}" fill="${tone.bg}"/>` +
    body +
    footerBlock(values, tone, W, H, M) +
    `</svg>`
  );
}

/** Encode un SVG en data URL affichable dans une image ou une texture. */
export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Pages titrées, dans l'ordre, pour le sommaire automatique. */
export function buildSummaryEntries(pages: PageSlot[]): SummaryEntry[] {
  return pages
    .filter((p) => p.template?.layoutId !== 'summary' && !!p.title && p.title.trim().length > 0)
    .map((p) => ({
      page: p.index,
      title: p.title!.trim(),
      subtitle: p.template?.values.subtitle || ''
    }))
    .sort((a, b) => a.page - b.page);
}

/**
 * Régénère l'image des pages « Sommaire automatique » à partir des titres.
 * Renvoie le même tableau si rien n'a changé (pas de boucle de rendu).
 */
export function updateSummaryPages(pages: PageSlot[], format: PageFormat): PageSlot[] {
  const entries = buildSummaryEntries(pages);
  let changed = false;
  const next = pages.map((p) => {
    if (p.template?.layoutId !== 'summary') return p;
    const values = sanitizeTemplateValues('summary', p.template.values);
    const svg = renderPageTemplateSvg('summary', values, format, entries);
    const dataUrl = svgToDataUrl(svg);
    if (dataUrl === p.imageUrl) return p;
    changed = true;
    return { ...p, template: { ...p.template, values }, imageUrl: dataUrl };
  });
  return changed ? next : pages;
}

/** Cadres (0..1) réservés aux visuels selon le modèle de page. */
export function templateImageSlots(
  layoutId: PageTemplateLayoutId | undefined,
  count: number
): ImageSlot[] {
  if (!layoutId) return imageSlots(count);
  if (layoutId === 'cover') {
    const topH = 0.58;
    if (count <= 1) return [{ x: 0, y: 0, w: 1, h: topH }];
    return imageSlots(count).map((s) => ({ x: s.x, y: s.y * topH, w: s.w, h: s.h * topH }));
  }
  if (layoutId === 'grid') {
    const area: ImageSlot = { x: 0.06, y: 0.26, w: 0.88, h: 0.62 };
    return imageSlots(count).map((s) => ({
      x: area.x + s.x * area.w,
      y: area.y + s.y * area.h,
      w: s.w * area.w,
      h: s.h * area.h
    }));
  }
  return imageSlots(count);
}

// ── Modèles personnalisés enregistrés (locaux au navigateur) ──────────────

export const PAGE_TEMPLATES_KEY = 'mockz-print-templates-v1';
export const MAX_SAVED_TEMPLATES = 24;

export interface SavedPageTemplate {
  id: string;
  name: string;
  layoutId: PageTemplateLayoutId;
  values: PageTemplateValues;
  createdAt: string;
}

function readStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadSavedPageTemplates(): SavedPageTemplate[] {
  const store = readStorage();
  if (!store) return [];
  try {
    const raw = JSON.parse(store.getItem(PAGE_TEMPLATES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((t) => t && typeof t === 'object' && typeof t.name === 'string')
      .map((t) => ({
        id: typeof t.id === 'string' && t.id ? t.id : `tpl-${Math.random().toString(36).slice(2, 8)}`,
        name: t.name.slice(0, 40),
        layoutId: (PAGE_TEMPLATES.some((d) => d.id === t.layoutId)
          ? t.layoutId
          : 'text') as PageTemplateLayoutId,
        values: sanitizeTemplateValues(
          (PAGE_TEMPLATES.some((d) => d.id === t.layoutId) ? t.layoutId : 'text') as PageTemplateLayoutId,
          t.values
        ),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString()
      }))
      .slice(0, MAX_SAVED_TEMPLATES);
  } catch {
    return [];
  }
}

function writeSaved(list: SavedPageTemplate[]): void {
  const store = readStorage();
  if (!store) return;
  try {
    store.setItem(PAGE_TEMPLATES_KEY, JSON.stringify(list.slice(0, MAX_SAVED_TEMPLATES)));
  } catch {
    /* stockage indisponible */
  }
}

export function savePageTemplate(input: {
  name: string;
  layoutId: PageTemplateLayoutId;
  values: unknown;
}): SavedPageTemplate[] {
  const layoutId = PAGE_TEMPLATES.some((d) => d.id === input.layoutId) ? input.layoutId : 'text';
  const def = getTemplateDef(layoutId);
  const name = (input.name || def.label).trim().slice(0, 40) || def.label;
  const entry: SavedPageTemplate = {
    id: `ptpl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    layoutId,
    values: sanitizeTemplateValues(layoutId, input.values),
    createdAt: new Date().toISOString()
  };
  const list = [entry, ...loadSavedPageTemplates()].slice(0, MAX_SAVED_TEMPLATES);
  writeSaved(list);
  return list;
}

export function deletePageTemplate(id: string): SavedPageTemplate[] {
  const list = loadSavedPageTemplates().filter((t) => t.id !== id);
  writeSaved(list);
  return list;
}
