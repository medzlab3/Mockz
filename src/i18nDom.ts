// Traduction automatique du document (studio, tableau de bord, Print) en anglais.
// Les textes sources restent français dans le code ; cette couche remplace les
// nœuds texte et attributs visibles quand la langue active est « en ».
import { getLang, EN } from './i18n';
import { STUDIO_EN, STUDIO_EN_TEMPLATES } from './i18nStudio';

const ATTRS = ['title', 'aria-label', 'placeholder', 'alt'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'TITLE', 'SVG']);

interface TemplateRule {
  re: RegExp;
  dst: string;
}

function buildRules(): TemplateRule[] {
  const rules: TemplateRule[] = [];
  for (const [src, dst] of STUDIO_EN_TEMPLATES) {
    if (!src.includes('⟦')) continue;
    const plain = src.replace(/⟦\d+⟧/g, '').trim();
    if (plain.length < 4) continue;
    const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = escaped.replace(/⟦\d+⟧/g, '(.+?)');
    try {
      rules.push({ re: new RegExp(`^${pattern}$`), dst });
    } catch {
      /* motif invalide ignoré */
    }
  }
  return rules.sort((a, b) => a.dst.length - b.dst.length);
}

const DICT: Record<string, string> = { ...EN, ...STUDIO_EN };
let RULES: TemplateRule[] | null = null;

function lookup(trimmed: string): string | null {
  const exact = DICT[trimmed];
  if (typeof exact === 'string' && exact.trim() && exact.trim() !== trimmed) return exact.trim();
  if (!RULES) RULES = buildRules();
  for (const rule of RULES) {
    const m = rule.re.exec(trimmed);
    if (m) {
      const out = rule.dst.replace(/⟦(\d+)⟧/g, (_, idx: string) => m[Number(idx) + 1] ?? '');
      if (out.trim() && out.trim() !== trimmed) return out;
    }
  }
  return null;
}

function lookupNormalized(trimmed: string): string | null {
  const direct = lookup(trimmed);
  if (direct) return direct;
  const norm = trimmed.replace(/\s+/g, ' ').trim();
  if (norm !== trimmed) return lookup(norm);
  return null;
}

function translateCore(trimmed: string): string | null {
  const safety1 = /^(\d+) personne pour (\d+) places debout \(([\d,]+) m² par personne\)\.$/.exec(trimmed);
  if (safety1) {
    const p = Number(safety1[1]);
    const s = Number(safety1[2]);
    return `${p} person${p === 1 ? '' : 's'} for ${s} standing place${s === 1 ? '' : 's'} (${safety1[3]} m² per person).`;
  }
  const safety2 = /^(\d+) issue · ([\d,]+) m de passage pour ([\d,]+) m requis \(effectif (\d+)\)\.$/.exec(trimmed);
  if (safety2) {
    const n = Number(safety2[1]);
    return `${n} exit${n === 1 ? '' : 's'} · ${safety2[2]} m passage for ${safety2[3]} m required (headcount ${safety2[4]}).`;
  }
  const safety3 = /^(\d+) extincteur repéré pour (\d+) conseillé \(([\d,]+) m²\)\.$/.exec(trimmed);
  if (safety3) {
    const a = Number(safety3[1]);
    const b = Number(safety3[2]);
    return `${a} extinguisher${a === 1 ? '' : 's'} found for ${b} recommended (${safety3[3]} m²).`;
  }
  const scene = /^Scène 3D : (\d+) panneaux? mura(?:l|x), (\d+) (?:éléments? de mobilier|items? de mobilier|éléments?|items?)(?:, (\d+) éléments? sélectionnés?)?\.$/.exec(trimmed);
  if (scene) {
    const p = Number(scene[1]);
    const f = Number(scene[2]);
    let out = `3D scene: ${p} wall panel${p === 1 ? '' : 's'}, ${f} furniture item${f === 1 ? '' : 's'}`;
    if (scene[3]) {
      const sel = Number(scene[3]);
      out += `, ${sel} selected item${sel === 1 ? '' : 's'}`;
    }
    return out + '.';
  }
  const direct = lookupNormalized(trimmed);
  if (direct) return direct;
  // Ponctuation finale ou initiale séparée dans le DOM : « panneau mural, »
  const m = /^(.*?)([.,:;!?…]+)$/.exec(trimmed);
  if (m && m[1].trim().length > 1) {
    const core = lookupNormalized(m[1].trim());
    if (core) return core + m[2];
  }
  const m2 = /^([.,:;!?…]+)\s*(.+)$/.exec(trimmed);
  if (m2 && m2[2].trim().length > 1) {
    const core = lookupNormalized(m2[2].trim());
    if (core) return m2[1] + core;
  }
  return null;
}

export function translateStudioText(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const core = translateCore(trimmed);
  if (!core) return null;
  const start = raw.indexOf(trimmed);
  return raw.slice(0, start) + core + raw.slice(start + trimmed.length);
}

export function startDocumentI18n(): () => void {
  if (typeof document === 'undefined') return () => {};
  const lang = getLang();
  document.documentElement.lang = lang;
  if (lang !== 'en') return () => {};

  let active = true;
  let observer: MutationObserver | null = null;
  const origText = new WeakMap<Text, string>();
  const origAttrs = new WeakMap<Element, Map<string, string>>();
  const trackedText = new Set<Text>();
  const trackedEls = new Set<Element>();

  const skipEl = (el: Element | null): boolean => {
    if (!el) return true;
    if (SKIP_TAGS.has(el.tagName)) return true;
    if ((el as HTMLElement).isContentEditable) return true;
    return false;
  };

  const handleText = (node: Text) => {
    if (!active) return;
    if (skipEl(node.parentElement)) return;
    const current = node.nodeValue ?? '';
    let orig = origText.get(node);
    if (orig === undefined) {
      orig = current;
      origText.set(node, orig);
      trackedText.add(node);
    } else if (current !== orig) {
      const prevTr = translateStudioText(orig);
      if (current !== prevTr) {
        orig = current;
        origText.set(node, orig);
      }
    }
    const next = translateStudioText(orig);
    if (next !== null) {
      if (current !== next) node.nodeValue = next;
    } else if (current !== orig) {
      node.nodeValue = orig;
    }
  };

  const handleAttr = (el: Element, name: string) => {
    if (!active) return;
    if (skipEl(el)) return;
    const current = el.getAttribute(name);
    if (current === null) return;
    let map = origAttrs.get(el);
    if (!map) {
      map = new Map();
      origAttrs.set(el, map);
    }
    let orig = map.get(name);
    if (orig === undefined) {
      orig = current;
      map.set(name, orig);
      trackedEls.add(el);
    } else if (current !== orig) {
      const prevTr = translateStudioText(orig);
      if (current !== prevTr) {
        orig = current;
        map.set(name, orig);
      }
    }
    const next = translateStudioText(orig);
    if (next !== null) {
      if (current !== next) el.setAttribute(name, next);
    } else if (current !== orig) {
      el.setAttribute(name, orig);
    }
  };

  const visit = (root: Node) => {
    if (!active) return;
    if (root.nodeType === 3) {
      handleText(root as Text);
      return;
    }
    if (root.nodeType !== 1) return;
    const el = root as Element;
    if (skipEl(el)) return;
    for (const a of ATTRS) if (el.hasAttribute(a)) handleAttr(el, a);
    for (const child of Array.from(el.childNodes)) visit(child);
  };

  visit(document.body);
  observer = new MutationObserver((mutations) => {
    if (!active) return;
    for (const m of mutations) {
      if (m.type === 'characterData') handleText(m.target as Text);
      else if (m.type === 'attributes' && m.attributeName && ATTRS.includes(m.attributeName)) {
        handleAttr(m.target as Element, m.attributeName);
      } else if (m.type === 'childList') {
        for (const n of Array.from(m.addedNodes)) visit(n);
      }
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS
  });

  return () => {
    active = false;
    observer?.disconnect();
    observer = null;
    for (const node of trackedText) {
      const orig = origText.get(node);
      if (orig !== undefined && node.isConnected) node.nodeValue = orig;
    }
    for (const el of trackedEls) {
      const map = origAttrs.get(el);
      if (!map || !el.isConnected) continue;
      for (const [name, orig] of map) el.setAttribute(name, orig);
    }
  };
}
