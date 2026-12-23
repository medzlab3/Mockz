import { Panel, PanelRun, PanelVisual, VenueSpec, WallId } from '../types';
import {
  getCirclePoint,
  getFreeSpans,
  getVenueWallIds,
  getWallFrame,
  LIMITS,
  ResolvedVenue
} from './room';

// ─────────────────────────────────────────────────────────────
//  Panneaux — disposition pure le long des murs (rect ou cercle)
// ─────────────────────────────────────────────────────────────

export interface PlacedPanel {
  panel: Panel;
  wall: WallId;
  index: number;
  spanIndex: number;
  /** Centre le long du mur / de l'arc (m) */
  s: number;
  sStart: number;
  sEnd: number;
  width: number;
  height: number;
  /** Position monde du centre du panneau */
  x: number;
  y: number;
  z: number;
  rotationY: number;
  overflow: boolean;
}

export interface RunLayout {
  placed: PlacedPanel[];
  usable: number;
  used: number;
  overflow: number;
  spans: Array<{ start: number; end: number }>;
  gapStep: number;
}

const round2 = (v: number) => Math.round(v * 100) / 100;
const floor2 = (v: number) => Math.floor(v * 100) / 100;
const floor3 = (v: number) => Math.floor((v + 1e-9) * 1000) / 1000;

export type PanelFace = 'inner' | 'outer';

export function createPanel(overrides: Partial<Panel> = {}): Panel {
  return {
    id: `pnl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    width: 1,
    height: 1,
    material: 'pvc',
    trim: 'none',
    visual: null,
    outerVisual: null,
    ...overrides
  };
}

export function getPanelVisual(panel: Panel, face: PanelFace): PanelVisual | null {
  return face === 'inner' ? panel.visual : panel.outerVisual ?? null;
}

export function setPanelVisual(panel: Panel, face: PanelFace, visual: PanelVisual | null): Panel {
  return face === 'inner' ? { ...panel, visual } : { ...panel, outerVisual: visual };
}

export function getRunStep(run: PanelRun): number {
  // Sans pilier, les panneaux sont strictement jointifs (aucun espace vide).
  return run.pillar ? run.pillarWidth : 0;
}

export function getRunUsable(rv: ResolvedVenue, run: PanelRun): number {
  return getFreeSpans(rv, run.wall, run.margin).reduce(
    (acc, s) => acc + Math.max(0, s.end - s.start),
    0
  );
}

export interface AutoFillOptions {
  targetWidth?: number;
  count?: number;
  height?: number;
  margin?: number;
  pillar?: boolean;
  pillarWidth?: number;
  gap?: number;
}

/**
 * Crée un mur de panneaux : par largeur cible (défaut 1 m) ou par nombre imposé.
 * Les largeurs sont réparties pour occuper la longueur utile (hors porte).
 */
export function autoFillRun(
  rv: ResolvedVenue,
  wall: WallId,
  opts: AutoFillOptions = {}
): PanelRun {
  const margin = opts.margin ?? 0.1;
  const height = opts.height ?? 1;
  const pillar = opts.pillar ?? false;
  const pillarWidth = opts.pillarWidth ?? 0.08;
  const gap = opts.gap ?? 0.01;
  const targetWidth = opts.targetWidth ?? 1;

  const runBase: PanelRun = {
    wall,
    margin,
    height,
    depth: 0.05,
    pillar,
    pillarWidth,
    gap,
    panels: []
  };
  const spans = getFreeSpans(rv, wall, margin);
  const usable = spans.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);
  const step = pillar ? pillarWidth : 0;

  let count = opts.count;
  if (count === undefined) {
    count = Math.max(0, Math.floor((usable + step) / (targetWidth + step)));
    if (count < 1 && usable > 0.1) count = 1;
  }
  count = Math.max(0, Math.floor(count));

  let width = targetWidth;
  if (count > 0) {
    width = (usable - (count - 1) * step) / count;
    // Arrondi vers le bas : la somme des panneaux ne dépasse jamais la longueur utile
    width = Math.max(0.05, floor2(width));
  }

  const panels: Panel[] = [];
  for (let i = 0; i < count; i++) {
    panels.push(createPanel({ width: round2(width), height }));
  }

  return { ...runBase, panels };
}

function makePlaced(
  rv: ResolvedVenue,
  run: PanelRun,
  panel: Panel,
  index: number,
  spanIndex: number,
  sStart: number,
  sEnd: number,
  overflow: boolean
): PlacedPanel {
  const centerS = (sStart + sEnd) / 2;
  const inside = run.depth / 2 + 0.004;

  if (rv.shape === 'circle') {
    const perim = rv.perimeter;
    const sMod = ((centerS % perim) + perim) % perim;
    const cp = getCirclePoint(rv, sMod);
    return {
      panel,
      wall: run.wall,
      index,
      spanIndex,
      s: centerS,
      sStart,
      sEnd,
      width: panel.width,
      height: panel.height,
      x: cp.x + cp.inward[0] * inside,
      y: panel.height / 2,
      z: cp.z + cp.inward[1] * inside,
      rotationY: cp.rotationY,
      overflow
    };
  }

  const frame = getWallFrame(rv, run.wall);
  return {
    panel,
    wall: run.wall,
    index,
    spanIndex,
    s: centerS,
    sStart,
    sEnd,
    width: panel.width,
    height: panel.height,
    x: frame.origin[0] + frame.tangent[0] * centerS + frame.inward[0] * inside,
    y: panel.height / 2,
    z: frame.origin[1] + frame.tangent[1] * centerS + frame.inward[1] * inside,
    rotationY: frame.rotationY,
    overflow
  };
}

/** Dispose les panneaux le long du mur, en respectant porte, piliers et débordements. */
export function layoutRun(rv: ResolvedVenue, run: PanelRun): RunLayout {
  const spans = getFreeSpans(rv, run.wall, run.margin);
  const gapStep = getRunStep(run);
  const usable = spans.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);
  const placed: PlacedPanel[] = [];
  let overflow = 0;
  let used = 0;

  if (spans.length === 0) {
    let cursor = 0;
    run.panels.forEach((panel, index) => {
      const gap = index > 0 ? gapStep : 0;
      const start = cursor + gap;
      const end = start + panel.width;
      overflow += panel.width + gap;
      used += panel.width;
      placed.push(makePlaced(rv, run, panel, index, 0, start, end, true));
      cursor = end;
    });
    return { placed, usable, used, overflow, spans, gapStep };
  }

  let spanIndex = 0;
  let cursor = spans[0].start;
  let hasPanelInSpan = false;

  run.panels.forEach((panel, index) => {
    let gapBefore = hasPanelInSpan ? gapStep : 0;

    for (let attempt = 0; attempt <= spans.length; attempt++) {
      const span = spans[spanIndex];
      const start = cursor + gapBefore;
      const end = start + panel.width;

      if (end <= span.end + 1e-6) {
        placed.push(makePlaced(rv, run, panel, index, spanIndex, start, end, false));
        used += panel.width + gapBefore;
        cursor = end;
        hasPanelInSpan = true;
        break;
      }

      if (spanIndex + 1 < spans.length) {
        spanIndex += 1;
        cursor = spans[spanIndex].start;
        hasPanelInSpan = false;
        gapBefore = 0;
        continue;
      }

      // Dernier segment : débordement signalé, le panneau reste affiché
      const over = end - span.end;
      overflow += over;
      placed.push(makePlaced(rv, run, panel, index, spanIndex, start, end, true));
      used += panel.width + gapBefore;
      cursor = end;
      hasPanelInSpan = true;
      break;
    }
  });

  return { placed, usable, used, overflow, spans, gapStep };
}

// ── Répartition multi-segments (portes multiples) ──────────

function activeSpans(rv: ResolvedVenue, run: PanelRun): Array<{ start: number; end: number }> {
  return getFreeSpans(rv, run.wall, run.margin).filter((s) => s.end - s.start > 1e-6);
}

function capacityOfSpan(length: number, step: number, minW: number): number {
  return Math.max(0, Math.floor((length + step) / (minW + step)));
}

function runCapacity(rv: ResolvedVenue, run: PanelRun, step: number): number {
  return activeSpans(rv, run).reduce(
    (acc, s) => acc + capacityOfSpan(s.end - s.start, step, LIMITS.panelSizeMin),
    0
  );
}

/** Répartit `n` panneaux entre segments proportionnellement à leur longueur, sans dépasser leur capacité. */
function allocateCounts(lengths: number[], caps: number[], n: number): number[] {
  const counts = lengths.map(() => 0);
  if (n <= 0 || lengths.length === 0) return counts;
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  if (totalLen <= 0) return counts;
  const exact = lengths.map((L) => (n * L) / totalLen);
  for (let j = 0; j < lengths.length; j++) {
    counts[j] = Math.min(caps[j], Math.floor(exact[j]));
  }
  let assigned = counts.reduce((a, b) => a + b, 0);
  while (assigned < n) {
    let best = -1;
    let bestScore = -Infinity;
    for (let j = 0; j < lengths.length; j++) {
      if (counts[j] >= caps[j]) continue;
      // plus grand écart au quota, puis segment le plus long
      const score = (exact[j] - counts[j]) * 1000 + lengths[j];
      if (score > bestScore) {
        bestScore = score;
        best = j;
      }
    }
    if (best === -1) break;
    counts[best] += 1;
    assigned += 1;
  }
  return counts;
}

/**
 * Dispose les panneaux (dans l'ordre, visuels conservés) sur tous les segments
 * libres du mur : chaque segment reçoit une part proportionnelle de panneaux,
 * largeurs quasi égales et dernier panneau ajusté pour couvrir le segment.
 * Aucun panneau plus étroit que 5 cm, aucun débordement. Si le nombre dépasse
 * la capacité totale (cas extrême), seuls les panneaux en trop sont retirés.
 */
export function distributeRunAcrossSpans(
  rv: ResolvedVenue,
  run: PanelRun,
  sourcePanels: Panel[]
): PanelRun {
  const spans = activeSpans(rv, run);
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;
  if (spans.length === 0) return { ...run, panels: [] };

  const lengths = spans.map((s) => s.end - s.start);
  const caps = lengths.map((L) => capacityOfSpan(L, step, minW));
  const capacity = caps.reduce((a, b) => a + b, 0);
  const panels = sourcePanels.slice(0, capacity);
  const n = panels.length;
  if (n === 0) return { ...run, panels: [] };

  const counts = allocateCounts(lengths, caps, n);
  const out: Panel[] = [];
  let idx = 0;
  for (let j = 0; j < spans.length; j++) {
    const cnt = counts[j];
    if (cnt <= 0) continue;
    const L = lengths[j];
    const base = Math.max(minW, floor3((L - (cnt - 1) * step) / cnt));
    for (let k = 0; k < cnt && idx < n; k++) {
      const p = panels[idx++];
      let w = base;
      if (k === cnt - 1) {
        // Dernier panneau du segment : absorbe le reste pour couvrir exactement
        const used = (cnt - 1) * base + (cnt - 1) * step;
        w = Math.max(minW, floor3(L - used));
      }
      out.push({ ...p, width: w });
    }
  }
  return { ...run, panels: out };
}

/** Emplacement d'un pilier, centré sur la jointure réelle de deux panneaux (épaisseur comprise). */
export interface PillarPlacement {
  x: number;
  z: number;
  rotationY: number;
  height: number;
  width: number;
  depth: number;
  boundaryS: number;
}

/**
 * Calcule les piliers à partir des panneaux voisins : le pilier est placé au
 * milieu exact des deux faces en vis-à-vis (centre d'épaisseur des panneaux).
 * Sur un cercle, les panneaux sont des cordes tangentes : le point d'arc ne
 * coïncide pas avec la jointure des faces, d'où l'importance de ce calcul.
 */
export function getPillarPlacements(rv: ResolvedVenue, run: PanelRun): PillarPlacement[] {
  if (!run.pillar || run.panels.length < 2) return [];
  const layout = layoutRun(rv, run);
  const placed = layout.placed;
  const out: PillarPlacement[] = [];
  for (let i = 1; i < placed.length; i += 1) {
    const prev = placed[i - 1];
    const cur = placed[i];
    if (prev.spanIndex !== cur.spanIndex) continue;
    // Centres des faces d'about des deux panneaux (au milieu de leur épaisseur)
    const pvx = prev.x + (Math.cos(prev.rotationY) * prev.width) / 2;
    const pvz = prev.z - (Math.sin(prev.rotationY) * prev.width) / 2;
    const cux = cur.x - (Math.cos(cur.rotationY) * cur.width) / 2;
    const cuz = cur.z + (Math.sin(cur.rotationY) * cur.width) / 2;
    // Axe bissecteur des deux plans de panneaux
    const tx = Math.cos(prev.rotationY) + Math.cos(cur.rotationY);
    const tz = -Math.sin(prev.rotationY) - Math.sin(cur.rotationY);
    const rotationY =
      Math.hypot(tx, tz) < 1e-6 ? prev.rotationY : Math.atan2(-tz, tx);
    out.push({
      x: (pvx + cux) / 2,
      z: (pvz + cuz) / 2,
      rotationY,
      height: Math.min(prev.height, cur.height),
      width: run.pillarWidth,
      depth: run.depth,
      boundaryS: (prev.sEnd + cur.sStart) / 2
    });
  }
  return out;
}

/**
 * Recale les largeurs proportionnellement pour occuper exactement les segments
 * libres avec le nouvel espacement (activation/désactivation des piliers ou
 * changement de leur largeur). Aucun panneau < 5 cm, aucun débordement.
 */
export function rescaleRunForSpans(rv: ResolvedVenue, run: PanelRun): PanelRun {
  const spans = activeSpans(rv, run);
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;
  if (run.panels.length === 0) return run;
  if (spans.length === 0) return { ...run, panels: [] };

  const lengths = spans.map((s) => s.end - s.start);
  const caps = lengths.map((L) => capacityOfSpan(L, step, minW));
  const capacity = caps.reduce((a, b) => a + b, 0);
  const panels = run.panels.slice(0, capacity);
  const n = panels.length;
  if (n === 0) return { ...run, panels: [] };

  const counts = allocateCounts(lengths, caps, n);
  const out: Panel[] = [];
  let idx = 0;
  for (let j = 0; j < spans.length; j++) {
    const cnt = counts[j];
    if (cnt <= 0) continue;
    const L = lengths[j];
    const gaps = (cnt - 1) * step;
    const target = Math.max(cnt * minW, L - gaps);
    const block = panels.slice(idx, idx + cnt);
    idx += cnt;
    const weights = block.map((p) => Math.max(0, p.width - minW));
    const wSum = weights.reduce((a, b) => a + b, 0);
    let widths: number[];
    if (wSum > 1e-9) {
      const flex = Math.max(0, target - cnt * minW);
      widths = weights.map((w) => Math.max(minW, floor3(minW + (w / wSum) * flex)));
    } else {
      widths = block.map(() => Math.max(minW, floor3(target / cnt)));
    }
    // Le dernier panneau absorbe l'arrondi et couvre exactement le segment
    const prevSum = widths.slice(0, cnt - 1).reduce((a, b) => a + b, 0);
    widths[cnt - 1] = Math.max(minW, floor3(L - gaps - prevSum));
    block.forEach((p, k) => out.push({ ...p, width: widths[k] }));
  }
  return { ...run, panels: out };
}

/**
 * Tente de conserver les largeurs existantes : chaque panneau (sauf le dernier)
 * doit tenir tel quel dans un segment ; le dernier peut être légèrement réduit.
 * Renvoie null si ce n'est pas possible proprement (→ répartition par segment).
 */
function tryPreserveWidths(rv: ResolvedVenue, run: PanelRun): PanelRun | null {
  const spans = activeSpans(rv, run);
  if (spans.length === 0) return null;
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;
  const panels = run.panels;
  const out: Panel[] = [];
  let spanIdx = 0;
  let cursor = spans[0].start;
  let hasPanel = false;

  for (let i = 0; i < panels.length; i++) {
    const p = panels[i];
    const isLast = i === panels.length - 1;
    let placed = false;
    while (spanIdx < spans.length) {
      const span = spans[spanIdx];
      const start = hasPanel ? cursor + step : span.start;
      const avail = span.end - start;
      if (p.width <= avail + 1e-6) {
        out.push(p);
        cursor = start + p.width;
        hasPanel = true;
        placed = true;
        break;
      }
      if (!isLast) {
        if (spanIdx + 1 < spans.length) {
          spanIdx += 1;
          cursor = spans[spanIdx].start;
          hasPanel = false;
          continue;
        }
        return null;
      }
      // Dernier panneau : réduit pour tenir dans le segment courant, mais pas
      // au point de devenir un moignon (on préfère alors une répartition propre)
      if (avail >= Math.max(minW, p.width * 0.5) - 1e-6) {
        out.push({ ...p, width: Math.max(minW, floor2(avail)) });
        cursor = start + out[out.length - 1].width;
        hasPanel = true;
        placed = true;
        break;
      }
      return null;
    }
    if (!placed) return null;
  }
  const candidate = { ...run, panels: out };
  return layoutRun(rv, candidate).overflow <= 0.001 ? candidate : null;
}

/** Répartit les panneaux sur toute la longueur utile (par segment libre). */
export function redistributeRun(rv: ResolvedVenue, run: PanelRun): PanelRun {
  if (run.panels.length === 0) return run;
  return distributeRunAcrossSpans(rv, run, run.panels);
}

/** Applique une largeur identique à tous les panneaux d'un mur (bornée pour tenir). */
export function setAllPanelsWidth(
  rv: ResolvedVenue,
  run: PanelRun,
  requestedWidth: number
): PanelRun {
  const n = run.panels.length;
  if (n === 0) return run;
  const usable = getRunUsable(rv, run);
  const step = getRunStep(run);
  const maxEach = (usable - (n - 1) * step) / n;
  const width = Math.max(
    LIMITS.panelSizeMin,
    floor2(Math.min(Math.max(requestedWidth, LIMITS.panelSizeMin), Math.max(LIMITS.panelSizeMin, maxEach)))
  );
  return { ...run, panels: run.panels.map((p) => ({ ...p, width })) };
}

/**
 * Répartit les panneaux par largeur : chaque panneau vise `requestedWidth`, le
 * nombre s'adapte pour couvrir chaque segment libre et le dernier panneau du
 * segment est ajusté pour remplir exactement la place (aucun débordement).
 * Les panneaux existants sont réutilisés dans l'ordre (visuels conservés), le
 * surplus est retiré et les panneaux manquants sont créés.
 */
export function tileRunByWidth(
  rv: ResolvedVenue,
  run: PanelRun,
  requestedWidth: number
): PanelRun {
  const spans = getFreeSpans(rv, run.wall, run.margin);
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;
  const w = Math.min(LIMITS.panelWidthMax, Math.max(minW, floor3(requestedWidth)));
  const widths: number[] = [];

  for (const span of spans) {
    const avail = span.end - span.start;
    if (avail < minW) continue;
    const k = Math.floor((avail + step) / (w + step));
    if (k <= 0) {
      // Segment plus court que la largeur demandée : un seul panneau ajusté
      widths.push(Math.max(minW, floor3(avail)));
      continue;
    }
    const usedByFull = k * w + (k - 1) * step;
    const remainder = avail - usedByFull;
    if (remainder >= step + minW) {
      for (let i = 0; i < k; i++) widths.push(w);
      widths.push(Math.max(minW, floor3(remainder - step)));
    } else if (remainder > 1e-4) {
      // Le dernier panneau absorbe le reste pour couvrir exactement le segment
      for (let i = 0; i < k - 1; i++) widths.push(w);
      widths.push(Math.max(minW, floor3(w + remainder)));
    } else {
      for (let i = 0; i < k; i++) widths.push(w);
    }
  }

  const template = run.panels[run.panels.length - 1];
  const panels: Panel[] = widths.map((width, i) => {
    const existing = run.panels[i];
    if (existing) return { ...existing, width };
    return createPanel({
      width,
      height: template?.height ?? run.height,
      material: template?.material ?? 'pvc',
      trim: template?.trim ?? 'none'
    });
  });

  return { ...run, panels };
}

/**
 * Impose un nombre de panneaux : les largeurs sont réparties équitablement
 * sur la longueur utile. Les panneaux au-delà du nombre sont retirés, les
 * manquants sont créés (visuels des panneaux conservés dans l'ordre).
 */
export function setRunPanelCount(
  rv: ResolvedVenue,
  run: PanelRun,
  requestedCount: number
): PanelRun {
  const step = getRunStep(run);
  const capacity = runCapacity(rv, run, step);
  if (capacity <= 0) return { ...run, panels: [] };
  const count = Math.max(1, Math.min(capacity, Math.round(requestedCount)));
  const template = run.panels[run.panels.length - 1];
  const panels: Panel[] = [];
  for (let i = 0; i < count; i++) {
    const existing = run.panels[i];
    if (existing) {
      panels.push(existing);
    } else {
      panels.push(
        createPanel({
          width: 1,
          height: template?.height ?? run.height,
          material: template?.material ?? 'pvc',
          trim: template?.trim ?? 'none'
        })
      );
    }
  }
  return distributeRunAcrossSpans(rv, run, panels);
}

/** Applique une hauteur identique à tous les panneaux d'un mur. */
export function setAllPanelsHeight(run: PanelRun, requestedHeight: number): PanelRun {
  const height = clampHeight(requestedHeight);
  return {
    ...run,
    height,
    panels: run.panels.map((p) => ({ ...p, height }))
  };
}

const clampHeight = (v: number) =>
  Math.max(LIMITS.panelSizeMin, Math.min(LIMITS.panelHeightMax, Math.round(v * 100) / 100));

/**
 * Redimensionne un panneau en poussant les suivants : ils se décalent, et si la
 * place manque, ils se compriment proportionnellement (jamais de débordement).
 */
export function resizePanelWidthWithPush(
  rv: ResolvedVenue,
  run: PanelRun,
  panelId: string,
  requestedWidth: number
): PanelRun {
  const idx = run.panels.findIndex((p) => p.id === panelId);
  if (idx === -1 || run.panels.length === 0) return run;
  const spans = activeSpans(rv, run);
  if (spans.length === 0) return run;
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;

  // Bloc contigu de panneaux placés dans le même segment libre que le panneau ciblé
  const layout = layoutRun(rv, run);
  const spanIndex = Math.min(spans.length - 1, layout.placed[idx]?.spanIndex ?? 0);
  const span = spans[spanIndex];
  let blockStart = idx;
  while (blockStart > 0 && layout.placed[blockStart - 1]?.spanIndex === spanIndex) blockStart -= 1;
  let blockEnd = idx;
  while (
    blockEnd < run.panels.length - 1 &&
    layout.placed[blockEnd + 1]?.spanIndex === spanIndex
  ) {
    blockEnd += 1;
  }

  const usable = span.end - span.start;
  const blockLen = blockEnd - blockStart + 1;
  const gapsTotal = step * Math.max(0, blockLen - 1);
  const before = run.panels.slice(blockStart, idx);
  const after = run.panels.slice(idx + 1, blockEnd + 1);
  const beforeSum = before.reduce((acc, p) => acc + p.width, 0);
  const afterMin = after.length * minW;
  const maxW = Math.max(minW, usable - gapsTotal - beforeSum - afterMin);
  const width = Math.min(Math.max(requestedWidth, minW), maxW);

  const remainingAfter = Math.max(0, usable - gapsTotal - beforeSum - width);
  const afterSum = after.reduce((acc, p) => acc + p.width, 0);
  let afterWidths = after.map((p) => p.width);

  if (after.length > 0 && afterSum > remainingAfter + 1e-6) {
    const scale = remainingAfter / afterSum;
    afterWidths = after.map((p) => Math.max(minW, floor2(p.width * scale)));
    let excess = afterWidths.reduce((a, w) => a + w, 0) - remainingAfter;
    for (let i = afterWidths.length - 1; i >= 0 && excess > 1e-6; i--) {
      const reduce = Math.min(excess, afterWidths[i] - minW);
      afterWidths[i] = floor2(afterWidths[i] - reduce);
      excess = afterWidths.reduce((a, w) => a + w, 0) - remainingAfter;
    }
  }

  const panels = run.panels.map((p, i) => {
    if (i === idx) return { ...p, width: Math.max(minW, floor2(width)) };
    if (i > idx && i <= blockEnd) {
      return { ...p, width: round2(afterWidths[i - idx - 1]) };
    }
    return p;
  });

  return { ...run, panels };
}

/**
 * Garantit qu'aucun mur de panneaux ne déborde (après changement de pièce,
 * d'entrée ou de largeur). Conserve les largeurs existantes si possible
 * (seul le dernier panneau peut être réduit), sinon répartit les panneaux sur
 * les segments libres sans jamais créer de panneau < 5 cm ni en supprimer.
 */
export function fitRunsToVenue(runs: PanelRun[], rv: ResolvedVenue): PanelRun[] {
  return runs.map((run) => {
    if (run.panels.length === 0) return run;
    if (layoutRun(rv, run).overflow <= 0.001) return run;
    const preserved = tryPreserveWidths(rv, run);
    if (preserved) return preserved;
    return distributeRunAcrossSpans(rv, run, run.panels);
  });
}

// ── Manipulations immuables des runs / panneaux ────────────

export function mapPanelInRuns(
  runs: PanelRun[],
  panelId: string,
  updater: (panel: Panel) => Panel
): PanelRun[] {
  return runs.map((run) => {
    if (!run.panels.some((p) => p.id === panelId)) return run;
    return {
      ...run,
      panels: run.panels.map((p) => (p.id === panelId ? updater(p) : p))
    };
  });
}

export function updatePanelInRuns(
  runs: PanelRun[],
  panelId: string,
  patch: Partial<Panel>
): PanelRun[] {
  return mapPanelInRuns(runs, panelId, (p) => ({ ...p, ...patch }));
}

export function removePanelFromRuns(runs: PanelRun[], panelId: string): PanelRun[] {
  return runs.map((run) =>
    run.panels.some((p) => p.id === panelId)
      ? { ...run, panels: run.panels.filter((p) => p.id !== panelId) }
      : run
  );
}

export function movePanelInRuns(
  runs: PanelRun[],
  panelId: string,
  direction: -1 | 1
): PanelRun[] {
  return runs.map((run) => {
    const idx = run.panels.findIndex((p) => p.id === panelId);
    if (idx === -1) return run;
    const target = idx + direction;
    if (target < 0 || target >= run.panels.length) return run;
    const next = [...run.panels];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    return { ...run, panels: next };
  });
}

export function findPanelInRuns(
  runs: PanelRun[],
  panelId: string
): { run: PanelRun; panel: Panel; panelIndex: number } | null {
  for (const run of runs) {
    const panelIndex = run.panels.findIndex((p) => p.id === panelId);
    if (panelIndex !== -1) {
      return { run, panel: run.panels[panelIndex], panelIndex };
    }
  }
  return null;
}

export function totalPanelCount(runs: PanelRun[]): number {
  return runs.reduce((acc, r) => acc + r.panels.length, 0);
}

/** Garde les murs de panneaux cohérents quand la forme de la pièce change. */
export function normalizeRunsForVenue(runs: PanelRun[], venue: VenueSpec): PanelRun[] {
  if (venue.shape === 'circle') {
    const circleRun = runs.find((r) => r.wall === 'circle');
    if (circleRun) return [circleRun];
    if (runs.length === 0) return runs;
    const panels = runs.flatMap((r) => r.panels);
    return [{ ...runs[0], wall: 'circle', panels }];
  }

  if (venue.shape === 'polygon') {
    const allowed = getVenueWallIds(venue);
    const valid = runs.filter((r) => allowed.includes(r.wall));
    const loose = runs.filter((r) => !allowed.includes(r.wall));
    if (loose.length === 0) return valid;
    const used = new Set(valid.map((r) => r.wall));
    const free = allowed.filter((w) => !used.has(w));
    const mapped = [...valid];
    for (let i = 0; i < loose.length; i += 1) {
      const target = free.shift() ?? allowed[i % Math.max(1, allowed.length)];
      mapped.push({ ...loose[i], wall: target });
    }
    return mapped;
  }

  const allowed: WallId[] = ['n', 'e', 's', 'w'];
  const circleRun = runs.find((r) => r.wall === 'circle');
  let next = runs.filter((r) => allowed.includes(r.wall) || r.wall.startsWith('edge-'));
  // Retour d'un polygone vers un rectangle/carré : les murs en trop sont ignorés
  next = next.filter((r) => allowed.includes(r.wall));
  if (circleRun && !next.some((r) => r.wall === 's')) {
    next = [...next, { ...circleRun, wall: 's' }];
  }
  return next.filter((r) => allowed.includes(r.wall));
}

export function makePanelVisual(assetId: string): PanelVisual {
  return {
    assetId,
    fit: 'contain',
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    alphaMode: 'substrate'
  };
}

/**
 * Assigne une liste d'assets à partir d'un panneau donné, en suivant l'ordre
 * des panneaux (tous murs confondus). Utilisé par le dépôt de fichiers et le PDF.
 */
export function assignAssetsFromPanel(
  runs: PanelRun[],
  startPanelId: string,
  assetIds: string[],
  face: PanelFace = 'inner'
): PanelRun[] {
  if (assetIds.length === 0) return runs;
  const order: string[] = [];
  runs.forEach((run) => run.panels.forEach((p) => order.push(p.id)));
  const start = order.indexOf(startPanelId);
  if (start === -1) {
    // Pas de point d'ancrage : remplit les premiers panneaux vides dans l'ordre
    let k = 0;
    return runs.map((run) => ({
      ...run,
      panels: run.panels.map((p) => {
        if (getPanelVisual(p, face) || k >= assetIds.length) return p;
        const aid = assetIds[k++];
        return setPanelVisual(p, face, makePanelVisual(aid));
      })
    }));
  }

  const assignment = new Map<string, string>();
  assetIds.forEach((aid, offset) => {
    const target = order[start + offset];
    if (target) assignment.set(target, aid);
  });

  return runs.map((run) => ({
    ...run,
    panels: run.panels.map((p) => {
      const aid = assignment.get(p.id);
      return aid ? setPanelVisual(p, face, makePanelVisual(aid)) : p;
    })
  }));
}
