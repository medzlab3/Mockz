import * as THREE from 'three';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';

/**
 * Extraction vectorielle d'un SVG importé (Illustrator) pour extrusion 3D.
 *
 * Deux chemins :
 *  - SVG simple (formes pleines vectorielles) : découpage direct par `SVGLoader`,
 *    chaque couleur de remplissage est conservée, les trous (`fill-rule`) aussi.
 *  - SVG complexe (motif Illustrator, `pattern`, masque, clip, image intégrée,
 *    texte, traits sans remplissage, ou dessin très dense comme une moucharabieh) :
 *    le SVG est rendu dans un canvas puis son canal alpha est vectorisé en contours
 *    (marching squares + simplification). Les zones transparentes deviennent de
 *    vrais vides : l'extrusion est ajourée et on voit à travers.
 *
 * Le chemin raster est asynchrone (décodage de l'image). Le résultat est mis en
 * cache et un événement `mockz:svg-extrusion-ready` prévient la scène de se
 * reconstruire ; les appels suivants sont synchrones.
 */

export interface SvgExtrusionLayer {
  /** Couleur de remplissage d'origine, ou null si inconnue (l'appelant met sa couleur). */
  color: string | null;
  shapes: THREE.Shape[];
}

export interface SvgExtrusionResult {
  layers: SvgExtrusionLayer[];
  raster: boolean;
}

export const SVG_EXTRUSION_READY_EVENT = 'mockz:svg-extrusion-ready';

const cache = new Map<string, SvgExtrusionResult | null>();
const pending = new Set<string>();

function hashText(text: string): string {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${h.toString(36)}-${text.length}`;
}

function svgFillIsNone(tag: string): boolean {
  const m = tag.match(/\bfill\s*=\s*["']([^"']*)["']/i) || tag.match(/\bfill\s*:\s*([^;"]+)/i);
  if (!m) return false;
  const v = m[1].trim().toLowerCase();
  return v === 'none' || v === 'transparent';
}

function svgFillIsUrl(tag: string): boolean {
  return /\bfill\s*=\s*["']\s*url\(/i.test(tag) || /\bfill\s*:\s*url\(/i.test(tag);
}

function svgHasStroke(tag: string): boolean {
  if (/\bstroke\s*=\s*["']\s*none/i.test(tag)) return false;
  return /\bstroke\s*=\s*["'][^"']+["']/i.test(tag) || /\bstroke\s*:\s*(?!none)[^;"]+/i.test(tag);
}

/**
 * Détecte les SVG dont le rendu ne peut pas être déduit des seuls chemins remplis :
 * motifs, masques, découpes, images, textes, traits, ou dessins très denses.
 */
export function svgNeedsRaster(svgText: string): boolean {
  if (
    /<(pattern|mask|clipPath|image|text|tspan|textPath|use|foreignObject|filter)\b/i.test(svgText)
  ) {
    return true;
  }
  if (/\bclip-path\s*=|style\s*=\s*["'][^"']*clip-path/i.test(svgText)) return true;
  if (/\bfill\s*=\s*["']\s*url\(/i.test(svgText) || /\bfill\s*:\s*url\(/i.test(svgText)) {
    return true;
  }
  const tags = svgText.match(/<(path|polygon|polyline|rect|circle|ellipse|line)\b[^>]*>/gi) ?? [];
  if (tags.length > 40) return true;
  let dLength = 0;
  let moveCount = 0;
  for (const tag of tags) {
    const dm = tag.match(/\bd\s*=\s*["']([^"']*)["']/i);
    if (dm) {
      dLength += dm[1].length;
      const moves = dm[1].match(/[Mm]/g);
      if (moves) moveCount += moves.length;
    }
    if (svgFillIsNone(tag) && svgHasStroke(tag)) return true;
    if (svgFillIsUrl(tag)) return true;
  }
  if (dLength > 30000) return true;
  if (moveCount > 30) return true;
  return false;
}

/** Découpage vectoriel simple, avec les trous, groupé par couleur de remplissage. */
export function extractVectorLayers(svgText: string): SvgExtrusionLayer[] | null {
  let parsed: ReturnType<SVGLoader['parse']>;
  try {
    parsed = new SVGLoader().parse(svgText);
  } catch {
    return null;
  }
  const byColor = new Map<string, THREE.Shape[]>();
  for (const path of parsed.paths) {
    const style = path.userData?.style as
      | { fill?: string; fillOpacity?: number }
      | undefined;
    const fill = style?.fill;
    if (!fill || fill === 'none' || fill === 'transparent') continue;
    let shapes: THREE.Shape[] = [];
    try {
      shapes = SVGLoader.createShapes(path);
    } catch {
      shapes = [];
    }
    if (!shapes.length) continue;
    const key = fill.startsWith('url(') ? '#fallback' : fill;
    const arr = byColor.get(key) ?? [];
    arr.push(...shapes);
    byColor.set(key, arr);
  }
  if (!byColor.size) return null;
  const layers: SvgExtrusionLayer[] = [];
  byColor.forEach((shapes, color) => {
    layers.push({ color: color === '#fallback' ? null : color, shapes });
  });
  return layers;
}

// ── Vectorisation du canal alpha (pure, testable sans DOM) ──────────────

interface RawLoop {
  pts: Array<[number, number]>;
  area: number;
  bbox: [number, number, number, number];
}

function loopMetrics(pts: Array<[number, number]>): RawLoop {
  let area = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    area += x1 * y2 - x2 * y1;
    if (x1 < minX) minX = x1;
    if (x1 > maxX) maxX = x1;
    if (y1 < minY) minY = y1;
    if (y1 > maxY) maxY = y1;
  }
  return { pts, area: area / 2, bbox: [minX, minY, maxX, maxY] };
}

function rdp(points: Array<[number, number]>, eps: number): Array<[number, number]> {
  const n = points.length;
  if (n < 3) return points;
  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;
  const stack: Array<[number, number]> = [[0, n - 1]];
  const epsSq = eps * eps;
  while (stack.length) {
    const [s, e] = stack.pop() as [number, number];
    if (e - s < 2) continue;
    const [x1, y1] = points[s];
    const [x2, y2] = points[e];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy || 1;
    let idx = -1;
    let maxD = epsSq;
    for (let i = s + 1; i < e; i += 1) {
      const [px, py] = points[i];
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
      const qx = x1 + t * dx;
      const qy = y1 + t * dy;
      const d = (px - qx) * (px - qx) + (py - qy) * (py - qy);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (idx >= 0) {
      keep[idx] = 1;
      stack.push([s, idx], [idx, e]);
    }
  }
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n; i += 1) if (keep[i]) out.push(points[i]);
  return out;
}

function simplifyClosedLoop(pts: Array<[number, number]>, eps: number): Array<[number, number]> {
  if (pts.length <= 4) return pts;
  // Coupe le cycle au point le plus éloigné du départ pour simplifier sans couture.
  let far = 0;
  let best = -1;
  const [x0, y0] = pts[0];
  for (let i = 1; i < pts.length; i += 1) {
    const d = (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
  }
  const a = rdp(pts.slice(0, far + 1), eps);
  const b = rdp([...pts.slice(far), pts[0]], eps);
  const out = [...a.slice(0, -1), ...b.slice(0, -1)];
  // Supprime les doublons consécutifs ou de fermeture.
  const clean: Array<[number, number]> = [];
  for (const p of out) {
    const prev = clean[clean.length - 1];
    if (!prev || Math.hypot(prev[0] - p[0], prev[1] - p[1]) > eps * 0.5) clean.push(p);
  }
  if (clean.length > 1) {
    const first = clean[0];
    const last = clean[clean.length - 1];
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) <= eps * 0.5) clean.pop();
  }
  return clean;
}

function pointInLoop(x: number, y: number, loop: RawLoop): boolean {
  const [minX, minY, maxX, maxY] = loop.bbox;
  if (x < minX || x > maxX || y < minY || y > maxY) return false;
  const pts = loop.pts;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function traceLoops(alpha: Uint8Array | Uint8ClampedArray, w: number, h: number): RawLoop[] {
  const T = 128;
  const get = (x: number, y: number): number => {
    if (x <= 0 || y <= 0 || x >= w + 1 || y >= h + 1) return 0;
    return alpha[(y - 1) * w + (x - 1)] ?? 0;
  };
  type Pt = [number, number];
  interface Seg {
    a: string;
    b: string;
    pa: Pt;
    pb: Pt;
  }
  const segments: Seg[] = [];
  const keyOf = (p: Pt): string => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  const pushSeg = (p: Pt, q: Pt): void => {
    const ka = keyOf(p);
    const kb = keyOf(q);
    if (ka === kb) return;
    segments.push({ a: ka, b: kb, pa: p, pb: q });
  };
  for (let cy = 0; cy <= h; cy += 1) {
    for (let cx = 0; cx <= w; cx += 1) {
      const a = get(cx, cy);
      const b = get(cx + 1, cy);
      const c = get(cx + 1, cy + 1);
      const d = get(cx, cy + 1);
      const ia = a >= T;
      const ib = b >= T;
      const ic = c >= T;
      const id = d >= T;
      if (ia === ib && ib === ic && ic === id) continue;
      const top = (): Pt => [cx + (T - a) / (b - a), cy];
      const right = (): Pt => [cx + 1, cy + (T - b) / (c - b)];
      const bottom = (): Pt => [cx + (T - d) / (c - d), cy + 1];
      const left = (): Pt => [cx, cy + (T - a) / (d - a)];
      const crossings: Array<{ edge: number; pt: Pt }> = [];
      if (ia !== ib) crossings.push({ edge: 0, pt: top() });
      if (ib !== ic) crossings.push({ edge: 1, pt: right() });
      if (ic !== id) crossings.push({ edge: 2, pt: bottom() });
      if (id !== ia) crossings.push({ edge: 3, pt: left() });
      if (crossings.length === 2) {
        pushSeg(crossings[0].pt, crossings[1].pt);
      } else if (crossings.length === 4) {
        const centerInside = (a + b + c + d) / 4 >= T;
        const cornerInside = [ia, ib, ic, id];
        const adj: number[][] = [
          [0, 3], // coin haut-gauche : top + left
          [0, 1], // haut-droit : top + right
          [1, 2], // bas-droit : right + bottom
          [2, 3] // bas-gauche : bottom + left
        ];
        const byEdge = new Map(crossings.map((c0) => [c0.edge, c0.pt]));
        for (let k = 0; k < 4; k += 1) {
          const use = centerInside ? !cornerInside[k] : cornerInside[k];
          if (!use) continue;
          const p1 = byEdge.get(adj[k][0]);
          const p2 = byEdge.get(adj[k][1]);
          if (p1 && p2) pushSeg(p1, p2);
        }
      }
    }
  }
  if (!segments.length) return [];

  const incident = new Map<string, number[]>();
  segments.forEach((s, idx) => {
    const la = incident.get(s.a);
    if (la) la.push(idx);
    else incident.set(s.a, [idx]);
    const lb = incident.get(s.b);
    if (lb) lb.push(idx);
    else incident.set(s.b, [idx]);
  });

  const used = new Uint8Array(segments.length);
  const loops: RawLoop[] = [];
  for (let startIdx = 0; startIdx < segments.length; startIdx += 1) {
    if (used[startIdx]) continue;
    const s0 = segments[startIdx];
    used[startIdx] = 1;
    let startKey = s0.a;
    let curKey = s0.b;
    let curEdge = startIdx;
    const pts: Pt[] = [s0.pa, s0.pb];
    let guard = 0;
    while (curKey !== startKey && guard < segments.length + 4) {
      guard += 1;
      const list = incident.get(curKey) ?? [];
      let nextIdx = -1;
      for (const candidate of list) {
        if (candidate !== curEdge && !used[candidate]) {
          nextIdx = candidate;
          break;
        }
      }
      if (nextIdx < 0) break;
      used[nextIdx] = 1;
      const seg = segments[nextIdx];
      const nextKey = seg.a === curKey ? seg.b : seg.a;
      const nextPt = seg.a === curKey ? seg.pb : seg.pa;
      pts.push(nextPt);
      curEdge = nextIdx;
      curKey = nextKey;
    }
    if (curKey !== startKey) continue; // boucle ouverte : à ignorer
    // Retire le point de fermeture égal au départ.
    if (pts.length > 2) {
      const first = pts[0];
      const last = pts[pts.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-3) pts.pop();
    }
    if (pts.length >= 3) {
      const loop = loopMetrics(pts);
      if (Math.abs(loop.area) > 0.5) loops.push(loop);
    }
  }
  return loops;
}

/**
 * Convertit un canal alpha (largeur w, hauteur h) en formes Three.js ajourées :
 * contours extérieurs et trous imbriqués. Les formes sont en coordonnées pixels.
 */
export function contoursToShapes(
  alpha: Uint8Array | Uint8ClampedArray,
  w: number,
  h: number,
  simplifyPx = 0.55
): THREE.Shape[] {
  const raw = traceLoops(alpha, w, h);
  if (!raw.length) return [];
  const loops: RawLoop[] = [];
  for (const loop of raw) {
    const simplified = simplifyClosedLoop(loop.pts, simplifyPx);
    if (simplified.length < 3) continue;
    const metrics = loopMetrics(simplified);
    if (Math.abs(metrics.area) < 0.65) continue;
    loops.push(metrics);
  }
  loops.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));

  interface Nest {
    depth: number;
    parent: number;
  }
  const nesting: Nest[] = loops.map(() => ({ depth: 0, parent: -1 }));
  for (let i = 0; i < loops.length; i += 1) {
    const pt = loops[i].pts[0];
    let parent = -1;
    let parentArea = Infinity;
    for (let j = 0; j < i; j += 1) {
      const absArea = Math.abs(loops[j].area);
      if (absArea < Math.abs(loops[i].area) || absArea >= parentArea) continue;
      if (!pointInLoop(pt[0], pt[1], loops[j])) continue;
      parent = j;
      parentArea = absArea;
    }
    nesting[i] = {
      depth: parent >= 0 ? nesting[parent].depth + 1 : 0,
      parent
    };
  }

  const shapes: THREE.Shape[] = [];
  const shapeByLoop = new Map<number, THREE.Shape>();
  for (let i = 0; i < loops.length; i += 1) {
    if (nesting[i].depth % 2 !== 0) continue;
    const pts = loops[i].pts.map(([x, y]) => new THREE.Vector2(x, y));
    if (pts.length < 3) continue;
    const shape = new THREE.Shape(pts);
    shapeByLoop.set(i, shape);
    shapes.push(shape);
  }
  for (let i = 0; i < loops.length; i += 1) {
    if (nesting[i].depth % 2 !== 1) continue;
    const owner = shapeByLoop.get(nesting[i].parent);
    if (!owner) continue;
    const pts = loops[i].pts.map(([x, y]) => new THREE.Vector2(x, y));
    if (pts.length < 3) continue;
    owner.holes.push(new THREE.Path(pts));
  }
  return shapes;
}

// ── Rendu SVG → masque alpha → formes ───────────────────────────────────

interface RasterPrepared {
  svg: string;
  width: number;
  height: number;
}

const RASTER_MAX_DIM = 900;

function parseSvgSize(svgText: string): { w: number; h: number } {
  const vb = svgText.match(/\bviewBox\s*=\s*["']\s*([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([-\d.eE]+)[\s,]+([-\d.eE]+)/i);
  if (vb) {
    const w = parseFloat(vb[3]);
    const h = parseFloat(vb[4]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return { w, h };
  }
  const root = svgText.match(/<svg\b[^>]*>/i)?.[0] ?? '';
  const wm = root.match(/\bwidth\s*=\s*["']\s*([\d.]+)/i);
  const hm = root.match(/\bheight\s*=\s*["']\s*([\d.]+)/i);
  const w = wm ? parseFloat(wm[1]) : 300;
  const h = hm ? parseFloat(hm[1]) : 150;
  if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) return { w, h };
  return { w: 512, h: 512 };
}

function prepareRasterSvg(svgText: string): RasterPrepared {
  const { w, h } = parseSvgSize(svgText);
  const scale = Math.min(1, RASTER_MAX_DIM / Math.max(w, h));
  const width = Math.max(64, Math.round(w * scale));
  const height = Math.max(64, Math.round(h * scale));
  let root = svgText.match(/<svg\b[^>]*>/i)?.[0];
  if (!root) {
    return { svg: svgText, width, height };
  }
  let newRoot = root;
  if (!/\bxmlns\s*=/.test(newRoot)) {
    newRoot = newRoot.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/\bviewBox\s*=/i.test(newRoot)) {
    newRoot = newRoot.replace(/<svg\b/i, `<svg viewBox="0 0 ${w} ${h}"`);
  }
  newRoot = newRoot.replace(/\bwidth\s*=\s*["'][^"']*["']/i, `width="${width}"`);
  if (!/\bwidth\s*=/.test(newRoot)) {
    newRoot = newRoot.replace(/<svg\b/i, `<svg width="${width}"`);
  }
  newRoot = newRoot.replace(/\bheight\s*=\s*["'][^"']*["']/i, `height="${height}"`);
  if (!/\bheight\s*=/.test(newRoot)) {
    newRoot = newRoot.replace(/<svg\b/i, `<svg height="${height}"`);
  }
  return { svg: svgText.replace(root, newRoot), width, height };
}

function loadSvgImage(svgText: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('Délai de rendu SVG dépassé'));
    }, 8000);
    img.onload = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error('SVG illisible'));
    };
    img.src = url;
  });
}

function toHex(r: number, g: number, b: number): string {
  const c = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function colorDistanceSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

async function rasterizeSvg(svgText: string): Promise<SvgExtrusionResult | null> {
  if (typeof document === 'undefined') return null;
  const prepared = prepareRasterSvg(svgText);
  const { width, height } = prepared;
  let img: HTMLImageElement;
  try {
    img = await loadSvgImage(prepared.svg);
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);
  try {
    ctx.drawImage(img, 0, 0, width, height);
  } catch {
    return null;
  }
  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, width, height).data;
  } catch {
    return null;
  }

  // Fond opaque uniforme sombre (export Illustrator avec fond) : le retirer.
  let bgColor: [number, number, number] | null = null;
  let opaqueCount = 0;
  const total = width * height;
  for (let i = 0; i < total; i += 1) {
    if (data[i * 4 + 3] >= 128) opaqueCount += 1;
  }
  if (opaqueCount / total > 0.985) {
    const bins = new Map<number, { count: number; r: number; g: number; b: number }>();
    const addPixel = (x: number, y: number): void => {
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) return;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const e = bins.get(key);
      if (e) {
        e.count += 1;
        e.r += r;
        e.g += g;
        e.b += b;
      } else {
        bins.set(key, { count: 1, r, g, b });
      }
    };
    for (let x = 0; x < width; x += 1) {
      addPixel(x, 0);
      addPixel(x, height - 1);
    }
    for (let y = 1; y < height - 1; y += 1) {
      addPixel(0, y);
      addPixel(width - 1, y);
    }
    let best: { count: number; r: number; g: number; b: number } | null = null;
    bins.forEach((v) => {
      if (!best || v.count > best.count) best = v;
    });
    const edgeCount = 2 * width + 2 * (height - 2);
    if (best) {
      const top = best as { count: number; r: number; g: number; b: number };
      const cr = top.r / top.count;
      const cg = top.g / top.count;
      const cb = top.b / top.count;
      const lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
      if (top.count / edgeCount >= 0.55 && lum < 80) bgColor = [cr, cg, cb];
    }
  }

  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < total; i += 1) {
    const a = data[i * 4 + 3];
    if (a < 128) continue;
    if (bgColor) {
      const d = colorDistanceSq(data[i * 4], data[i * 4 + 1], data[i * 4 + 2], bgColor[0], bgColor[1], bgColor[2]);
      if (d < 34 * 34) continue;
    }
    alpha[i] = 255;
  }

  // Couleur dominante des zones opaques (les motifs monochromes blancs restent blancs).
  const colorBins = new Map<number, { count: number; r: number; g: number; b: number }>();
  for (let i = 0; i < total; i += 1) {
    if (!alpha[i]) continue;
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = colorBins.get(key);
    if (e) {
      e.count += 1;
      e.r += r;
      e.g += g;
      e.b += b;
    } else {
      colorBins.set(key, { count: 1, r, g, b });
    }
  }
  let bestColor: { count: number; r: number; g: number; b: number } | null = null;
  colorBins.forEach((v) => {
    if (!bestColor || v.count > bestColor.count) bestColor = v;
  });
  let color = '#ffffff';
  if (bestColor) {
    const top = bestColor as { count: number; r: number; g: number; b: number };
    color = toHex(top.r / top.count, top.g / top.count, top.b / top.count);
  }

  const simplify = Math.max(0.35, Math.max(width, height) / 1600);
  const shapes = contoursToShapes(alpha, width, height, simplify);
  if (!shapes.length) return null;
  return { layers: [{ color, shapes }], raster: true };
}

function enqueueRaster(svgText: string, key: string): void {
  if (pending.has(key)) return;
  pending.add(key);
  rasterizeSvg(svgText)
    .then((result) => {
      cache.set(key, result);
    })
    .catch(() => {
      cache.set(key, null);
    })
    .finally(() => {
      pending.delete(key);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(SVG_EXTRUSION_READY_EVENT));
      }
    });
}

/**
 * Extrusion prête pour un SVG. Retourne null tant que le rendu raster complexe
 * n'est pas terminé (l'événement `mockz:svg-extrusion-ready` déclenche ensuite un
 * nouveau passage où le résultat est en cache).
 */
export function getSvgExtrusion(svgText: string): SvgExtrusionResult | null {
  const key = hashText(svgText);
  if (cache.has(key)) return cache.get(key) ?? null;
  if (svgNeedsRaster(svgText)) {
    enqueueRaster(svgText, key);
    return null;
  }
  const layers = extractVectorLayers(svgText);
  if (layers && layers.length) {
    const result: SvgExtrusionResult = { layers, raster: false };
    cache.set(key, result);
    return result;
  }
  enqueueRaster(svgText, key);
  return null;
}
