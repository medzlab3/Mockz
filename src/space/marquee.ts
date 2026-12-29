// ─────────────────────────────────────────────────────────────
//  Sélection par rectangle : union, remplacement, soustraction
//  (Alt) et prise en compte des éléments dont la surface entre
//  dans le rectangle même si leur centre est dehors.
// ─────────────────────────────────────────────────────────────

export interface MarqueeItem {
  type: 'furniture' | 'freePanel';
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Points d'échantillonnage écran (centre + coins de l'emprise). */
  points: Array<{ x: number; y: number }>;
}

export interface MarqueeScreenRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function pointInside(pt: { x: number; y: number }, r: MarqueeScreenRect): boolean {
  return pt.x >= r.x1 && pt.x <= r.x2 && pt.y >= r.y1 && pt.y <= r.y2;
}

/** Un élément entre dans la sélection si son centre OU un coin est dans le rectangle. */
export function itemInMarquee(item: MarqueeItem, rect: MarqueeScreenRect): boolean {
  const center = item.points[0];
  if (center && pointInside(center, rect)) return true;
  return item.points.slice(1).some((pt) => pointInside(pt, rect));
}

export type MarqueeMode = 'replace' | 'add' | 'subtract';

export function marqueeModeFor(additive: boolean, subtract: boolean): MarqueeMode {
  if (subtract) return 'subtract';
  return additive ? 'add' : 'replace';
}

/**
 * Applique la sélection par rectangle à la sélection courante.
 * - replace : la sélection devient les éléments touchés ;
 * - add : union avec la sélection courante ;
 * - subtract (Alt) : retire les éléments touchés.
 */
export function applyMarqueeSelection(
  current: Array<{ type: string; id: string }>,
  hits: Array<{ type: string; id: string }>,
  mode: MarqueeMode
): Array<{ type: string; id: string }> {
  const key = (e: { type: string; id: string }) => `${e.type}:${e.id}`;
  if (mode === 'subtract') {
    const remove = new Set(hits.map(key));
    return current.filter((e) => !remove.has(key(e)));
  }
  const next = mode === 'add' ? [...current] : [];
  const seen = new Set(next.map(key));
  for (const h of hits) {
    if (!seen.has(key(h))) {
      next.push(h);
      seen.add(key(h));
    }
  }
  return next;
}
