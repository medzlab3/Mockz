import { Panel, PanelRun, PanelVisual, VenueSpec, WallId } from '../types';
import {
  getCirclePoint,
  getFreeSpans,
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
  return run.pillar ? run.pillarWidth : run.gap;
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
  const step = pillar ? pillarWidth : gap;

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

/** Répartit des largeurs égales sur toute la longueur utile. */
export function redistributeRun(rv: ResolvedVenue, run: PanelRun): PanelRun {
  const n = run.panels.length;
  if (n === 0) return run;
  const usable = getRunUsable(rv, run);
  const step = getRunStep(run);
  const width = Math.max(0.05, floor2((usable - (n - 1) * step) / n));
  return {
    ...run,
    panels: run.panels.map((p) => ({ ...p, width }))
  };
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
  const usable = getRunUsable(rv, run);
  const step = getRunStep(run);
  const minW = LIMITS.panelSizeMin;
  const maxCount = Math.max(1, Math.floor((usable + step) / (minW + step)));
  const count = Math.max(1, Math.min(maxCount, Math.round(requestedCount)));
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
  const width = Math.max(minW, floor2((usable - (count - 1) * step) / count));
  const even: PanelRun = { ...run, panels: panels.map((p) => ({ ...p, width })) };
  if (layoutRun(rv, even).overflow > 0.001) return fitRunsToVenue([even], rv)[0];
  return even;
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
  const n = run.panels.length;
  const idx = run.panels.findIndex((p) => p.id === panelId);
  if (idx === -1 || n === 0) return run;

  const usable = getRunUsable(rv, run);
  const step = getRunStep(run);
  const gapsTotal = step * Math.max(0, n - 1);
  const minW = 0.05;

  const beforeSum = run.panels.slice(0, idx).reduce((acc, p) => acc + p.width, 0);
  const after = run.panels.slice(idx + 1);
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
    if (i === idx) return { ...p, width: floor2(width) };
    if (i > idx) return { ...p, width: round2(afterWidths[i - idx - 1]) };
    return p;
  });

  return { ...run, panels };
}

/** Garantit qu'aucun mur de panneaux ne déborde (réajuste après changement de pièce). */
export function fitRunsToVenue(runs: PanelRun[], rv: ResolvedVenue): PanelRun[] {
  return runs.map((run) => {
    if (run.panels.length === 0) return run;
    if (layoutRun(rv, run).overflow <= 0.001) return run;
    const redistributed = redistributeRun(rv, run);
    if (layoutRun(rv, redistributed).overflow <= 0.001) return redistributed;

    const step = getRunStep(run);
    const usable = getRunUsable(rv, run);
    const minW = 0.05;
    const maxCount = Math.max(1, Math.floor((usable + step) / (minW + step)));
    const trimmed: PanelRun = { ...run, panels: redistributed.panels.slice(0, maxCount) };
    if (layoutRun(rv, trimmed).overflow <= 0.001) return trimmed;

    // Dernier recours (plusieurs portes sur un même mur) : comprime chaque panneau
    // à la place réellement disponible dans le segment où il tombe.
    const spans = getFreeSpans(rv, run.wall, run.margin);
    if (spans.length === 0) return { ...trimmed, panels: [] };
    let spanIdx = 0;
    let cursor = spans[0].start;
    let hasPanel = false;
    const panels = trimmed.panels.map((p) => {
      for (let attempt = 0; attempt <= spans.length; attempt++) {
        const span = spans[spanIdx];
        const start = cursor + (hasPanel ? step : 0);
        const avail = span.end - start;
        if (p.width <= avail + 1e-6) {
          cursor = start + p.width;
          hasPanel = true;
          return p;
        }
        if (spanIdx + 1 < spans.length) {
          spanIdx += 1;
          cursor = spans[spanIdx].start;
          hasPanel = false;
          continue;
        }
        const width = Math.max(0.02, floor2(Math.max(0, avail)));
        cursor = start + width;
        hasPanel = true;
        return { ...p, width };
      }
      return p;
    });
    return { ...trimmed, panels };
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

  const allowed: WallId[] = ['n', 'e', 's', 'w'];
  const circleRun = runs.find((r) => r.wall === 'circle');
  let next = runs.filter((r) => r.wall !== 'circle');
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
