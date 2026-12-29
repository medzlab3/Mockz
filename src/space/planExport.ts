import type {
  FurnitureItem, SpaceProject } from './types';
import {
  getDoorPlacement,
  getDoorWorld,
  getVenueWallIds,
  getWallFrame,
  getWallLength,
  resolveVenue
} from './geometry/room';
import { getAnnexBounds, getSceneBounds, resolveAnnex } from './geometry/annexes';
import {
  computePlanMetrics,
  rectCorners,
  venuePolygon,
  type Pt
} from './geometry/planMetrics';
import type { ResolvedVenue } from './geometry/room';
import { runSafetyChecks, safetySummary } from './planSafety';
import { safetyKindMeta } from './planData';
import { furnitureShortLabel } from './furnitureLabels';
import { layoutRun } from './geometry/panels';

/** Format A3 paysage : 1 unité du planche = 1 mm sur le papier. */
export const SHEET_W = 420;
export const SHEET_H = 297;
/** Zone de dessin du plan sur la planche (mm) : le reste est réservé à la colonne de droite. */
export const PLAN_BOX = { x: 12, y: 14, w: 288, h: 272 };

export interface SheetPoint {
  x: number;
  y: number;
}

export type SheetPrim =
  | {
      kind: 'line';
      a: SheetPoint;
      b: SheetPoint;
      stroke?: string;
      width?: number;
      dash?: string;
      layer: string;
    }
  | {
      kind: 'poly';
      pts: SheetPoint[];
      closed?: boolean;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      width?: number;
      dash?: string;
      layer: string;
    }
  | {
      kind: 'circle';
      c: SheetPoint;
      r: number;
      fill?: string;
      fillOpacity?: number;
      stroke?: string;
      width?: number;
      layer: string;
    }
  | {
      kind: 'text';
      at: SheetPoint;
      text: string;
      size: number;
      weight?: 'normal' | 'bold';
      anchor?: 'start' | 'middle' | 'end';
      fill?: string;
      rotate?: number;
      layer: string;
    };

export interface PlanSheet {
  width: number;
  height: number;
  scaleDenom: number;
  mmPerM: number;
  prims: SheetPrim[];
  title: string;
  scaleLabel: string;
  legend: Array<{ label: string; count: number }>;
  zoneLegend: Array<{ name: string; area: number; color: string }>;
  /** Fond de plan inclus dans l'export (coordonnées papier en mm). */
  background?: {
    dataUrl: string;
    cx: number;
    cy: number;
    w: number;
    h: number;
    rotDeg: number;
    opacity: number;
  } | null;
  /** Logo client (data URL) pour le cartouche. */
  logoDataUrl?: string | null;
}

const PAPER = '#ffffff';
const INK = '#1c1914';
const MUTED = '#6b6253';
const GOLD = '#b8860b';
const FLOOR = '#f6f1e6';
const FURN_FILL = '#e7dfcd';
const FURN_STROKE = '#2a251d';

const r2 = (v: number) => Math.round(v * 100) / 100;
const fmt = (v: number, digits = 2) => v.toFixed(digits).replace('.', ',');
const fmtM = (v: number) => `${fmt(v)} m`;

/** Échelles normalisées proposées (1:N). */
const SCALE_DENOMS = [2, 5, 10, 20, 25, 40, 50, 75, 100, 150, 200, 250, 500];

export function formatDateFr(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

function wrapText(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length <= maxChars || !cur) {
      cur = next;
    } else {
      lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur) lines.push(cur);
  const consumed = lines.join(' ').length;
  if (consumed < text.trim().length && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : last;
  }
  return lines.slice(0, maxLines);
}

/** Taille du texte sur papier (mm) et largeur estimée (mm) pour juger si un libellé tient. */
function textWidthMm(text: string, size: number): number {
  return text.length * size * 0.55;
}

function chooseScale(spanX: number, spanZ: number, boxW: number, boxH: number): number {
  for (const denom of SCALE_DENOMS) {
    const mmPerM = 1000 / denom;
    if (spanX * mmPerM <= boxW && spanZ * mmPerM <= boxH) return denom;
  }
  return SCALE_DENOMS[SCALE_DENOMS.length - 1];
}

interface Ctx {
  rv: ResolvedVenue;
  map: (x: number, z: number) => SheetPoint;
  mmPerM: number;
  prims: SheetPrim[];
  push: (p: SheetPrim) => void;
}

function polyPrim(ctx: Ctx, pts: Pt[], opts: Omit<Extract<SheetPrim, { kind: 'poly' }>, 'kind' | 'pts'>) {
  ctx.push({
    kind: 'poly',
    pts: pts.map((p) => ctx.map(p.x, p.z)),
    ...opts
  });
}

function textPrim(
  ctx: Ctx,
  at: SheetPoint,
  text: string,
  size: number,
  opts: Partial<Omit<Extract<SheetPrim, { kind: 'text' }>, 'kind' | 'at' | 'text' | 'size'>> = {}
) {
  ctx.push({ kind: 'text', at: { x: r2(at.x), y: r2(at.y) }, text, size, layer: 'TEXT', ...opts });
}

function linePrim(
  ctx: Ctx,
  a: SheetPoint,
  b: SheetPoint,
  opts: Partial<Omit<Extract<SheetPrim, { kind: 'line' }>, 'kind' | 'a' | 'b'>> = {}
) {
  ctx.push({
    kind: 'line',
    a: { x: r2(a.x), y: r2(a.y) },
    b: { x: r2(b.x), y: r2(b.y) },
    layer: 'DRAW',
    ...opts
  });
}

/** Écrit le plan complet sur une planche A3 paysage (coordonnées en mm papier). */
export function buildPlanSheet(project: SpaceProject, opts?: { now?: Date }): PlanSheet {
  const rv = resolveVenue(project.venue);
  const annexes = project.annexes ?? [];
  const furniture = (project.furniture ?? []).filter((f) => !f.hidden);
  const freePanels = (project.freePanels ?? []).filter((f) => !f.hidden);
  const zones = project.zones ?? [];
  const safety = project.safety ?? [];
  const waypoints = project.tour?.waypoints ?? [];
  const now = opts?.now ?? new Date();

  const scene = getSceneBounds(project.venue, annexes);
  const planBox = PLAN_BOX;
  const innerW = planBox.w - 20;
  const innerH = planBox.h - 18;
  const scaleDenom = chooseScale(scene.maxX - scene.minX, scene.maxZ - scene.minZ, innerW, innerH);
  const mmPerM = 1000 / scaleDenom;
  const ccx = (scene.minX + scene.maxX) / 2;
  const ccz = (scene.minZ + scene.maxZ) / 2;
  const scx = planBox.x + planBox.w / 2;
  const scy = planBox.y + planBox.h / 2;
  const map = (x: number, z: number): SheetPoint => ({
    x: scx + (x - ccx) * mmPerM,
    y: scy + (z - ccz) * mmPerM
  });

  const planColor = (it: FurnitureItem, fallback: string) => {
    const c = (it as { color?: string }).color;
    return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c : fallback;
  };
  const prims: SheetPrim[] = [];
  const ctx: Ctx = { rv, map, mmPerM, prims, push: (p) => prims.push(p) };

  // ── Sols ─────────────────────────────────────────────
  const roomPts = venuePolygon(rv);
  polyPrim(ctx, roomPts, { closed: true, fill: FLOOR, stroke: 'none', layer: 'FLOOR' });

  for (const annex of annexes) {
    const arv = resolveAnnex(annex);
    const b = getAnnexBounds(annex);
    if (annex.shape === 'circle') {
      const pts: Pt[] = Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * Math.PI * 2;
        return { x: annex.x + Math.cos(a) * arv.radius, z: annex.z + Math.sin(a) * arv.radius };
      });
      polyPrim(ctx, pts, { closed: true, fill: '#faf7ef', stroke: MUTED, width: 0.45, dash: '2 1.2', layer: 'ANNEX' });
    } else if (annex.shape === 'polygon' && arv.polygonPoints) {
      polyPrim(
        ctx,
        arv.polygonPoints.map((p) => ({ x: p.x + annex.x, z: p.z + annex.z })),
        { closed: true, fill: '#faf7ef', stroke: MUTED, width: 0.45, dash: '2 1.2', layer: 'ANNEX' }
      );
    } else {
      polyPrim(ctx, rectCorners(annex.x, annex.z, b.maxX - b.minX, b.maxZ - b.minZ, 0), {
        closed: true,
        fill: '#faf7ef',
        stroke: MUTED,
        width: 0.45,
        dash: '2 1.2',
        layer: 'ANNEX'
      });
    }
    const label = annex.name || 'Espace secondaire';
    textPrim(ctx, map(annex.x, annex.z), `${label} · ${fmt(annex.area, 0)} m²`, 2.1, {
      anchor: 'middle',
      fill: MUTED,
      layer: 'ANNEX'
    });
  }

  // Zones nommées, au-dessus du sol et sous le mobilier.
  for (const zone of zones) {
    polyPrim(ctx, rectCorners(zone.x, zone.z, zone.width, zone.depth, zone.rotation ?? 0), {
      closed: true,
      fill: zone.color,
      fillOpacity: 0.22,
      stroke: zone.color,
      width: 0.45,
      layer: 'ZONE'
    });
    const center = map(zone.x, zone.z);
    textPrim(ctx, { x: center.x, y: center.y - 1.2 }, zone.name, 2.6, {
      anchor: 'middle',
      weight: 'bold',
      fill: INK,
      layer: 'ZONE'
    });
    textPrim(ctx, { x: center.x, y: center.y + 1.8 }, `${fmt(zone.width * zone.depth, 1)} m²`, 2.1, {
      anchor: 'middle',
      fill: MUTED,
      layer: 'ZONE'
    });
  }

  // Contour des murs.
  polyPrim(ctx, roomPts, { closed: true, fill: 'none', stroke: INK, width: 0.8, layer: 'WALL' });

  // Panneaux muraux existants (murs).
  for (const run of project.runs ?? []) {
    try {
      const placed = layoutRun(rv, run).placed;
      for (const pl of placed) {
        const fr = getWallFrame(rv, pl.wall);
        const half = pl.width / 2;
        const a = map(pl.x - fr.tangent[0] * half, pl.z - fr.tangent[1] * half);
        const b = map(pl.x + fr.tangent[0] * half, pl.z + fr.tangent[1] * half);
        linePrim(ctx, a, b, { stroke: GOLD, width: 0.7, layer: 'WALLPANEL' });
      }
    } catch {
      /* tracé ignoré */
    }
  }

  // ── Entrées (battement + arc) ─────────────────────────
  const drawDoor = (door: SpaceProject['venue']['doors'][number], rvTarget: ResolvedVenue, label: string) => {
    const world = getDoorWorld(rvTarget, door);
    const dp = getDoorPlacement(rvTarget, door);
    const w = Math.max(0.4, dp.width);
    const tx = -world.outward[1];
    const tz = world.outward[0];
    const ox = world.outward[0];
    const oz = world.outward[1];
    const e1 = { x: world.x - tx * (w / 2), z: world.z - tz * (w / 2) };
    const e2 = { x: world.x + tx * (w / 2), z: world.z + tz * (w / 2) };
    const toS = (p: Pt) => map(p.x, p.z);
    // Ouverture : on efface le trait de mur entre les deux tableaux.
    linePrim(ctx, toS(e1), toS(e2), { stroke: FLOOR, width: 1.5, layer: 'DOOR' });
    const inwardX = -ox;
    const inwardZ = -oz;
    const hinge = e1;
    const leafEnd = { x: hinge.x + inwardX * w, z: hinge.z + inwardZ * w };
    linePrim(ctx, toS(hinge), toS(leafEnd), { stroke: INK, width: 0.4, layer: 'DOOR' });
    const ux = e2.x - hinge.x;
    const uz = e2.z - hinge.z;
    const vx = leafEnd.x - hinge.x;
    const vz = leafEnd.z - hinge.z;
    const a0 = Math.atan2(uz, ux);
    const a1 = Math.atan2(vz, vx);
    let delta = a1 - a0;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const steps = 10;
    for (let i = 0; i < steps; i += 1) {
      const t0 = a0 + (delta * i) / steps;
      const t1 = a0 + (delta * (i + 1)) / steps;
      linePrim(
        ctx,
        toS({ x: hinge.x + Math.cos(t0) * w, z: hinge.z + Math.sin(t0) * w }),
        toS({ x: hinge.x + Math.cos(t1) * w, z: hinge.z + Math.sin(t1) * w }),
        { stroke: MUTED, width: 0.3, layer: 'DOOR' }
      );
    }
    const doorCenter = map(world.x, world.z);
    const labelAt = { x: doorCenter.x + ox * 4.4, y: doorCenter.y + oz * 4.4 };
    textPrim(ctx, labelAt, label, 2.0, { anchor: 'middle', weight: 'bold', fill: '#8a6d1a', layer: 'DOOR' });
  };
  (rv.doors ?? []).forEach((door, i) => {
    const label = (rv.doors?.length ?? 0) > 1 ? `Entrée ${i + 1}` : 'Entrée';
    drawDoor(door, rv, label);
  });
  for (const annex of annexes) {
    if (!annex.doors || annex.doors.length === 0) continue;
    const arv = resolveAnnex(annex);
    annex.doors.forEach((door) => drawDoor(door, arv, 'Entrée'));
  }

  // ── Parcours de visite (étapes du parcours POV) ─────────
  if (waypoints.length > 0) {
    for (let i = 0; i < waypoints.length - 1; i += 1) {
      const a = map(waypoints[i].x, waypoints[i].z);
      const b = map(waypoints[i + 1].x, waypoints[i + 1].z);
      linePrim(ctx, a, b, { stroke: GOLD, width: 0.5, dash: '2 1.4', layer: 'FLOW' });
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const head = 1.7;
      for (const side of [0.5, -0.5]) {
        linePrim(
          ctx,
          { x: mx, y: my },
          { x: mx - Math.cos(ang + side) * head, y: my - Math.sin(ang + side) * head },
          { stroke: GOLD, width: 0.5, layer: 'FLOW' }
        );
      }
    }
    waypoints.forEach((wp, i) => {
      const p = map(wp.x, wp.z);
      ctx.push({ kind: 'circle', c: p, r: 2.3, fill: INK, stroke: PAPER, width: 0.35, layer: 'FLOW' });
      textPrim(ctx, { x: p.x, y: p.y + 0.05 }, String(i + 1), 2.2, {
        anchor: 'middle',
        weight: 'bold',
        fill: PAPER,
        layer: 'FLOW'
      });
    });
  }

  // ── Panneaux libres ─────────────────────────────────────
  for (const fp of freePanels) {
    const w = Math.max(0.05, fp.width);
    const d = Math.max(0.08, fp.depth);
    polyPrim(ctx, rectCorners(fp.x, fp.z, w, d, fp.rotation), {
      closed: true,
      fill: '#f0d887',
      stroke: '#7a5f10',
      width: 0.35,
      layer: 'PANEL'
    });
    const label = fp.label || 'Panneau';
    if (textWidthMm(label, 1.9) + 1 <= w * mmPerM) {
      const p = map(fp.x, fp.z);
      textPrim(ctx, p, label, 1.9, {
        anchor: 'middle',
        fill: '#5c4708',
        rotate: r2((-fp.rotation * 180) / Math.PI),
        layer: 'PANEL'
      });
    }
  }

  // ── Mobilier ───────────────────────────────────────────
  for (const item of furniture) {
    const isRound = item.kind === 'table' && (item.tableShape ?? 'rect') === 'round';
    const isOval = item.kind === 'table' && item.tableShape === 'oval';
    const isRoundCarpet = item.kind === 'carpet' && item.carpetShape === 'round';
    const isFigure = item.kind === 'figure';
    const w = Math.max(0.05, item.width);
    const d = Math.max(0.05, item.depth);
    if (isRound || isRoundCarpet) {
      const r = (isRoundCarpet ? Math.min(w, d) : w) / 2;
      ctx.push({
        kind: 'circle',
        c: map(item.x, item.z),
        r: r * mmPerM,
        fill: isRoundCarpet ? '#d9c9a8' : planColor(item, FURN_FILL),
        stroke: FURN_STROKE,
        width: 0.3,
        layer: 'FURNITURE'
      });
    } else if (isOval) {
      const pts: Pt[] = Array.from({ length: 20 }, (_, i) => {
        const a = (i / 20) * Math.PI * 2;
        return { x: item.x + Math.cos(a) * (w / 2), z: item.z + Math.sin(a) * (d / 2) };
      });
      polyPrim(ctx, pts, { closed: true, fill: planColor(item, FURN_FILL), stroke: FURN_STROKE, width: 0.3, layer: 'FURNITURE' });
    } else if (isFigure) {
      ctx.push({
        kind: 'circle',
        c: map(item.x, item.z),
        r: Math.max(0.22 * mmPerM, 1.2),
        fill: '#d9c9a8',
        stroke: FURN_STROKE,
        width: 0.3,
        layer: 'FIGURE'
      });
    } else {
      polyPrim(ctx, rectCorners(item.x, item.z, w, d, item.rotation), {
        closed: true,
        fill: planColor(item, FURN_FILL),
        stroke: FURN_STROKE,
        width: 0.3,
        layer: 'FURNITURE'
      });
    }
    if (item.kind === 'table' && (item.chairs ?? 0) > 0) {
      const n = Math.min(12, item.chairs ?? 0);
      for (let i = 0; i < n; i += 1) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.PI / 2;
        const c = {
          x: item.x + Math.cos(a) * (w / 2 + 0.28),
          z: item.z + Math.sin(a) * (d / 2 + 0.28)
        };
        ctx.push({
          kind: 'circle',
          c: map(c.x, c.z),
          r: Math.max(0.15 * mmPerM, 0.9),
          fill: '#ded5c2',
          stroke: MUTED,
          width: 0.22,
          layer: 'FURNITURE'
        });
      }
    }
    const label = furnitureShortLabel(item);
    const fits = textWidthMm(label, 1.9) + 1 <= w * mmPerM || (!isRound && item.rotation % (Math.PI / 2) === 0 && textWidthMm(label, 1.9) + 1 <= d * mmPerM);
    if (fits && !isFigure) {
      const p = map(item.x, item.z);
      const rotate = isRound || isOval || isRoundCarpet ? 0 : r2((-item.rotation * 180) / Math.PI);
      textPrim(ctx, p, label, 1.9, { anchor: 'middle', fill: FURN_STROKE, rotate, layer: 'FURNITURE' });
    }
  }

  // ── Équipements de sécurité ─────────────────────────────
  for (const m of safety) {
    const meta = safetyKindMeta(m.kind);
    const p = map(m.x, m.z);
    ctx.push({ kind: 'circle', c: p, r: 2.2, fill: meta.color, stroke: PAPER, width: 0.35, layer: 'SAFETY' });
    textPrim(ctx, { x: p.x, y: p.y + 0.05 }, meta.short, 1.8, {
      anchor: 'middle',
      weight: 'bold',
      fill: PAPER,
      layer: 'SAFETY'
    });
  }

  // ── Cotes des murs ──────────────────────────────────────
  for (const wall of getVenueWallIds(rv)) {
    if (rv.shape === 'circle') break;
    let frame;
    try {
      frame = getWallFrame(rv, wall);
    } catch {
      continue;
    }
    const len = getWallLength(rv, wall);
    const a = { x: frame.origin[0], z: frame.origin[1] };
    const b = { x: frame.origin[0] + frame.tangent[0] * len, z: frame.origin[1] + frame.tangent[1] * len };
    const outX = -frame.inward[0];
    const outZ = -frame.inward[1];
    const offMm = 5.5;
    const offM = offMm / mmPerM;
    const a2 = map(a.x + outX * offM, a.z + outZ * offM);
    const b2 = map(b.x + outX * offM, b.z + outZ * offM);
    linePrim(ctx, a2, b2, { stroke: MUTED, width: 0.3, layer: 'DIM' });
    const tick = 1.5;
    const nSheet = { x: outX, y: outZ };
    // Direction perpendiculaire à la cote (le long de la normale extérieure) pour les traits.
    for (const end of [a2, b2]) {
      linePrim(
        ctx,
        { x: end.x - nSheet.x * tick, y: end.y - nSheet.y * tick },
        { x: end.x + nSheet.x * tick, y: end.y + nSheet.y * tick },
        { stroke: MUTED, width: 0.3, layer: 'DIM' }
      );
    }
    const mid = map(
      (a.x + b.x) / 2 + outX * ((offMm + 2.8) / mmPerM),
      (a.z + b.z) / 2 + outZ * ((offMm + 2.8) / mmPerM)
    );
    let ang = (Math.atan2(b2.y - a2.y, b2.x - a2.x) * 180) / Math.PI;
    if (ang > 90) ang -= 180;
    if (ang < -90) ang += 180;
    textPrim(ctx, mid, fmtM(len), 2.2, {
      anchor: 'middle',
      fill: INK,
      rotate: r2(ang),
      layer: 'DIM'
    });
  }
  if (rv.shape === 'circle') {
    const p = map(0, -rv.radius);
    textPrim(ctx, { x: p.x, y: p.y - 4 }, `Périmètre ${fmtM(rv.perimeter)}`, 2.2, {
      anchor: 'middle',
      fill: INK,
      layer: 'DIM'
    });
  }

  // ── Colonne de droite : cartouche, zones, légende, échelle ──
  const colX = 306;
  const colW = 102;
  const metrics = computePlanMetrics({
    rv,
    annexes,
    furniture: project.furniture,
    freePanels: project.freePanels,
    zones
  });
  const checks = runSafetyChecks({ rv, safety, metrics });
  const sum = safetySummary(checks);

  // Cartouche.
  const cart = { x: colX, y: 14, w: colW, h: 72 };
  ctx.push({ kind: 'poly', pts: rectPts(cart), closed: true, fill: PAPER, stroke: INK, width: 0.55, layer: 'SHEET' });
  textPrim(ctx, { x: cart.x + 4, y: cart.y + 6.5 }, 'PLAN 2D', 2.3, { weight: 'bold', fill: MUTED, layer: 'SHEET' });
  const titleLines = wrapText(project.name || 'Projet', 34, 2);
  titleLines.forEach((line, i) => {
    textPrim(ctx, { x: cart.x + 4, y: cart.y + 14 + i * 5.6 }, line, 4.3, {
      weight: 'bold',
      fill: INK,
      layer: 'SHEET'
    });
  });
  const clientY = cart.y + 14 + titleLines.length * 5.6;
  textPrim(ctx, { x: cart.x + 4, y: clientY }, project.clientName || 'Sans client', 2.4, {
    fill: MUTED,
    layer: 'SHEET'
  });
  const sepY = clientY + 3.6;
  linePrim(ctx, { x: cart.x + 3, y: sepY }, { x: cart.x + cart.w - 3, y: sepY }, { stroke: MUTED, width: 0.3, layer: 'SHEET' });
  const rows: Array<[string, string]> = [
    ['Surface', `${fmt(metrics.area)} m²${metrics.annexArea > 0 ? ` + ${fmt(metrics.annexArea)} m²` : ''}`],
    ['Capacité debout', `${metrics.capacity} pers.`],
    ['Effectif', `${metrics.people} pers.`],
    ['Échelle', `1:${scaleDenom}`],
    ['Date', formatDateFr(now)]
  ];
  rows.forEach(([label, value], i) => {
    const y = sepY + 5.4 + i * 5;
    textPrim(ctx, { x: cart.x + 4, y }, label, 2.0, { fill: MUTED, layer: 'SHEET' });
    textPrim(ctx, { x: cart.x + cart.w - 4, y }, value, 2.4, { anchor: 'end', weight: 'bold', fill: INK, layer: 'SHEET' });
  });

  // Zones.
  let cursorY = cart.y + cart.h + 4;
  if (zones.length > 0) {
    const boxH = 9 + zones.length * 5.2;
    const box = { x: colX, y: cursorY, w: colW, h: boxH };
    ctx.push({ kind: 'poly', pts: rectPts(box), closed: true, fill: 'none', stroke: MUTED, width: 0.35, layer: 'SHEET' });
    textPrim(ctx, { x: box.x + 4, y: box.y + 5.4 }, 'ZONES', 2.2, { weight: 'bold', fill: MUTED, layer: 'SHEET' });
    zones.forEach((z, i) => {
      const y = box.y + 10.4 + i * 5.2;
      ctx.push({
        kind: 'poly',
        pts: rectPts({ x: box.x + 4, y: y - 2.8, w: 5, h: 3.2 }),
        closed: true,
        fill: z.color,
        fillOpacity: 0.5,
        stroke: z.color,
        width: 0.3,
        layer: 'SHEET'
      });
      textPrim(ctx, { x: box.x + 11.5, y }, z.name, 2.3, { fill: INK, layer: 'SHEET' });
      textPrim(ctx, { x: box.x + box.w - 4, y }, `${fmt(z.width * z.depth, 1)} m²`, 2.2, {
        anchor: 'end',
        fill: MUTED,
        layer: 'SHEET'
      });
    });
    cursorY += boxH + 4;
  }

  // Légende : mobilier présent + repères fixes.
  const counts = new Map<string, number>();
  for (const item of furniture) {
    const label = furnitureShortLabel(item);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const legendRows: Array<{ label: string; count?: number; fill: string; stroke: string; dash?: string; circle?: boolean }> = [];
  const sortedKinds = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
  for (const [label, count] of sortedKinds) {
    legendRows.push({ label, count, fill: FURN_FILL, stroke: FURN_STROKE });
  }
  if (freePanels.length > 0) {
    legendRows.push({ label: 'Panneau libre', count: freePanels.length, fill: '#f0d887', stroke: '#7a5f10' });
  }
  legendRows.push({ label: 'Entrée', fill: 'none', stroke: '#8a6d1a' });
  if (waypoints.length > 0) {
    legendRows.push({ label: 'Parcours de visite', count: waypoints.length, fill: 'none', stroke: GOLD, dash: '2 1.4' });
  }
  for (const meta of Array.from(new Set(safety.map((m) => m.kind))).map(safetyKindMeta)) {
    legendRows.push({ label: meta.label, fill: meta.color, stroke: meta.color, circle: true });
  }
  const safetyBottom = 286;
  const legendTop = cursorY;
  const twoCols = legendRows.length > 12;
  const rowsPerCol = twoCols ? Math.ceil(legendRows.length / 2) : legendRows.length;
  const legendH = Math.min(safetyBottom - legendTop - 12, 10 + rowsPerCol * 5);
  const legendBox = { x: colX, y: legendTop, w: colW, h: Math.max(18, legendH) };
  ctx.push({ kind: 'poly', pts: rectPts(legendBox), closed: true, fill: 'none', stroke: MUTED, width: 0.35, layer: 'SHEET' });
  textPrim(ctx, { x: legendBox.x + 4, y: legendBox.y + 5.4 }, 'LÉGENDE', 2.2, { weight: 'bold', fill: MUTED, layer: 'SHEET' });
  legendRows.forEach((row, i) => {
    const col = twoCols && i >= rowsPerCol ? 1 : 0;
    const rowIdx = twoCols && i >= rowsPerCol ? i - rowsPerCol : i;
    const x = legendBox.x + 4 + col * (colW / 2);
    const y = legendBox.y + 10.4 + rowIdx * (twoCols ? 4.4 : 5);
    if (row.circle) {
      ctx.push({ kind: 'circle', c: { x: x + 2.4, y: y - 0.8 }, r: 1.6, fill: row.fill, stroke: row.stroke, width: 0.3, layer: 'SHEET' });
    } else {
      ctx.push({
        kind: 'poly',
        pts: rectPts({ x, y: y - 2.4, w: 4.8, h: 3 },
        ),
        closed: true,
        fill: row.fill,
        stroke: row.stroke,
        width: 0.3,
        dash: row.dash,
        layer: 'SHEET'
      });
    }
    const text = row.count !== undefined ? `${row.label} ×${row.count}` : row.label;
    textPrim(ctx, { x: x + 7.2, y }, text, 2.1, { fill: INK, layer: 'SHEET' });
  });

  // Échelle graphique.
  const barY = 262;
  textPrim(ctx, { x: colX, y: barY - 3.4 }, `Échelle 1:${scaleDenom}`, 2.2, { weight: 'bold', fill: INK, layer: 'SHEET' });
  const barChoices = [1, 2, 5, 10, 20];
  let barMeters = barChoices[0];
  for (const m of barChoices) if (m * mmPerM <= 82) barMeters = m;
  const barW = barMeters * mmPerM;
  const segs = 4;
  for (let i = 0; i < segs; i += 1) {
    const x = colX + (barW * i) / segs;
    ctx.push({
      kind: 'poly',
      pts: rectPts({ x, y: barY, w: barW / segs, h: 2.2 }),
      closed: true,
      fill: i % 2 === 0 ? INK : PAPER,
      stroke: INK,
      width: 0.3,
      layer: 'SHEET'
    });
  }
  textPrim(ctx, { x: colX, y: barY + 6.2 }, '0', 1.9, { anchor: 'middle', fill: MUTED, layer: 'SHEET' });
  textPrim(ctx, { x: colX + barW / 2, y: barY + 6.2 }, `${barMeters / 2}`, 1.9, { anchor: 'middle', fill: MUTED, layer: 'SHEET' });
  textPrim(ctx, { x: colX + barW, y: barY + 6.2 }, `${barMeters} m`, 1.9, { anchor: 'middle', fill: MUTED, layer: 'SHEET' });

  // Synthèse sécurité + note de bas de page.
  const verdict =
    sum.bad > 0
      ? `${sum.bad} alerte${sum.bad > 1 ? 's' : ''}`
      : sum.warn > 0
        ? `${sum.warn} point${sum.warn > 1 ? 's' : ''} à vérifier`
        : 'contrôles au vert';
  textPrim(ctx, { x: colX, y: 280 }, `Sécurité (estimation) : ${verdict}.`, 2.0, { fill: MUTED, layer: 'SHEET' });
  textPrim(ctx, { x: 12, y: 291 }, 'Cotes en mètres · Plan indicatif à vérifier sur site · Capacité estimée à 1,5 m² par personne debout.', 1.9, {
    fill: MUTED,
    layer: 'SHEET'
  });
  textPrim(ctx, { x: 408, y: 291 }, `Mockz · ${formatDateFr(now)}`, 1.9, { anchor: 'end', fill: MUTED, layer: 'SHEET' });

  const bgIncluded =
    project.planBackground && project.planBackground.includeInExport && project.planBackground.dataUrl
      ? (() => {
          const bg = project.planBackground!;
          const c = map(bg.x, bg.z);
          return {
            dataUrl: bg.dataUrl,
            cx: c.x,
            cy: c.y,
            w: bg.width * mmPerM,
            h: bg.height * mmPerM,
            rotDeg: (bg.rotation * 180) / Math.PI,
            opacity: bg.opacity
          };
        })()
      : null;
  return {
    width: SHEET_W,
    height: SHEET_H,
    scaleDenom,
    mmPerM,
    prims,
    title: project.name || 'Projet',
    scaleLabel: `1:${scaleDenom}`,
    legend: sortedKinds.map(([label, count]) => ({ label, count })),
    zoneLegend: zones.map((z) => ({ name: z.name, area: z.width * z.depth, color: z.color })),
    background: bgIncluded,
    logoDataUrl: project.brand?.logoDataUrl ?? null
  };
}

function rectPts(box: { x: number; y: number; w: number; h: number }): SheetPoint[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.h },
    { x: box.x, y: box.y + box.h }
  ];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const num = (v: number) => String(Math.round(v * 100) / 100);

/** Sérialise la planche en SVG autonome (unités en millimètres, prêt à imprimer). */
export function sheetToSvg(sheet: PlanSheet): string {
  const parts: string[] = [];
  parts.push('<?xml version="1.0" encoding="UTF-8"?>');
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.width}mm" height="${sheet.height}mm" viewBox="0 0 ${sheet.width} ${sheet.height}">`
  );
  parts.push(`<title>${escapeXml(sheet.title)} — ${sheet.scaleLabel}</title>`);
  parts.push(
    `<defs><clipPath id="plan-clip"><rect x="${PLAN_BOX.x}" y="${PLAN_BOX.y}" width="${PLAN_BOX.w}" height="${PLAN_BOX.h}"/></clipPath></defs>`
  );
  parts.push(`<rect x="0" y="0" width="${sheet.width}" height="${sheet.height}" fill="${PAPER}"/>`);
  parts.push(
    `<g font-family="'Helvetica Neue', Helvetica, Arial, sans-serif" stroke-linejoin="round" stroke-linecap="round">`
  );
  const renderPrim = (p: SheetPrim) => {
    if (p.kind === 'line') {
      parts.push(
        `<line x1="${num(p.a.x)}" y1="${num(p.a.y)}" x2="${num(p.b.x)}" y2="${num(p.b.y)}" stroke="${p.stroke ?? INK}" stroke-width="${p.width ?? 0.3}"${
          p.dash ? ` stroke-dasharray="${p.dash}"` : ''
        }/>`
      );
    } else if (p.kind === 'poly') {
      const pts = p.pts.map((pt) => `${num(pt.x)},${num(pt.y)}`).join(' ');
      const tag = p.closed === false ? 'polyline' : 'polygon';
      parts.push(
        `<${tag} points="${pts}" fill="${p.fill ?? 'none'}"${
          p.fillOpacity !== undefined ? ` fill-opacity="${p.fillOpacity}"` : ''
        } stroke="${p.stroke ?? 'none'}" stroke-width="${p.width ?? 0.3}"${p.dash ? ` stroke-dasharray="${p.dash}"` : ''}/>`
      );
    } else if (p.kind === 'circle') {
      parts.push(
        `<circle cx="${num(p.c.x)}" cy="${num(p.c.y)}" r="${num(p.r)}" fill="${p.fill ?? 'none'}"${
          p.fillOpacity !== undefined ? ` fill-opacity="${p.fillOpacity}"` : ''
        } stroke="${p.stroke ?? 'none'}" stroke-width="${p.width ?? 0.3}"/>`
      );
    } else {
      const attrs: string[] = [
        `x="${num(p.at.x)}"`,
        `y="${num(p.at.y)}"`,
        'dominant-baseline="central"',
        `font-size="${p.size}"`,
        `font-weight="${p.weight === 'bold' ? 700 : 400}"`,
        `text-anchor="${p.anchor ?? 'start'}"`,
        `fill="${p.fill ?? INK}"`
      ];
      if (p.rotate) attrs.push(`transform="rotate(${num(p.rotate)} ${num(p.at.x)} ${num(p.at.y)})"`);
      parts.push(`<text ${attrs.join(' ')}>${escapeXml(p.text)}</text>`);
    }
  };
  const SHEET_LAYERS = new Set(['SHEET']);
  const planPrims = sheet.prims.filter((p) => !SHEET_LAYERS.has(p.layer));
  const sidePrims = sheet.prims.filter((p) => SHEET_LAYERS.has(p.layer));
  parts.push('<g clip-path="url(#plan-clip)">');
  if (sheet.background) {
    const b = sheet.background;
    parts.push(
      `<image href="${b.dataUrl}" x="${num(-b.w / 2)}" y="${num(-b.h / 2)}" width="${num(b.w)}" height="${num(b.h)}" opacity="${num(b.opacity)}" transform="translate(${num(b.cx)} ${num(b.cy)}) rotate(${num(b.rotDeg)})" preserveAspectRatio="none"/>`
    );
  }
  planPrims.forEach(renderPrim);
  parts.push('</g>');
  sidePrims.forEach(renderPrim);
  if (sheet.logoDataUrl) {
    parts.push(
      `<image href="${sheet.logoDataUrl}" x="376" y="4" width="32" height="12" preserveAspectRatio="xMidYMid meet"/>`
    );
  }
  parts.push('</g>');
  parts.push('</svg>');
  return parts.join('\n');
}

/** Ré-exporte le plan en DXF R12 (unités : millimètres réels, calques par famille). */
export function buildPlanDxf(project: SpaceProject, opts?: { now?: Date }): string {
  const rv = resolveVenue(project.venue);
  const annexes = project.annexes ?? [];
  const furniture = (project.furniture ?? []).filter((f) => !f.hidden);
  const freePanels = (project.freePanels ?? []).filter((f) => !f.hidden);
  const zones = project.zones ?? [];
  const safety = project.safety ?? [];
  const waypoints = project.tour?.waypoints ?? [];
  const now = opts?.now ?? new Date();
  const out: string[] = [];
  const g = (code: number, value: string | number) => {
    out.push(String(code));
    out.push(typeof value === 'number' ? String(Math.round(value * 100) / 100) : value);
  };
  const layer = (name: string) => g(8, name);
  const line = (l: string, x1: number, z1: number, x2: number, z2: number) => {
    g(0, 'LINE');
    layer(l);
    g(10, x1 * 1000);
    g(20, -z1 * 1000);
    g(11, x2 * 1000);
    g(21, -z2 * 1000);
  };
  const poly = (l: string, pts: Pt[], close = true) => {
    const n = close ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      line(l, a.x, a.z, b.x, b.z);
    }
  };
  const circle = (l: string, x: number, z: number, r: number) => {
    g(0, 'CIRCLE');
    layer(l);
    g(10, x * 1000);
    g(20, -z * 1000);
    g(40, r * 1000);
  };
  const text = (l: string, x: number, z: number, hM: number, value: string, centered = true) => {
    g(0, 'TEXT');
    layer(l);
    g(10, x * 1000 - (centered ? value.length * hM * 280 : 0));
    g(20, -z * 1000);
    g(40, hM * 1000);
    g(1, value);
  };

  // En-tête et tables minimales (R12).
  out.push(
    '0', 'SECTION', '2', 'HEADER',
    '9', '$ACADVER', '1', 'AC1009',
    '9', '$DWGCODEPAGE', '3', 'ANSI_1252',
    '9', '$INSUNITS', '70', '4',
    '0', 'ENDSEC'
  );
  const layers: Array<[string, number]> = [
    ['WALLS', 7],
    ['DOORS', 2],
    ['ANNEXES', 8],
    ['ZONES', 4],
    ['WALLPANELS', 2],
    ['FURNITURE', 7],
    ['PANELS', 2],
    ['FIGURES', 3],
    ['SAFETY', 1],
    ['FLOW', 2],
    ['DIMENSIONS', 8],
    ['TEXTS', 7],
    ['TITLE', 7]
  ];
  out.push('0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', String(layers.length));
  for (const [name, color] of layers) {
    g(0, 'LAYER');
    g(2, name);
    g(70, 0);
    g(62, color);
    g(6, 'CONTINUOUS');
  }
  out.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');

  // Sol et murs.
  poly('WALLS', venuePolygon(rv));
  for (const annex of annexes) {
    const arv = resolveAnnex(annex);
    const b = getAnnexBounds(annex);
    if (annex.shape === 'circle') {
      circle('ANNEXES', annex.x, annex.z, arv.radius);
    } else if (annex.shape === 'polygon' && arv.polygonPoints) {
      poly(
        'ANNEXES',
        arv.polygonPoints.map((p) => ({ x: p.x + annex.x, z: p.z + annex.z }))
      );
    } else {
      poly('ANNEXES', rectCorners(annex.x, annex.z, b.maxX - b.minX, b.maxZ - b.minZ, 0));
    }
    text('TEXTS', annex.x, annex.z, 0.14, annex.name || 'Espace secondaire');
  }

  // Zones.
  for (const zone of zones) {
    poly('ZONES', rectCorners(zone.x, zone.z, zone.width, zone.depth, 0));
    text('TEXTS', zone.x, zone.z, 0.16, `${zone.name} (${fmt(zone.width * zone.depth, 1)} m2)`);
  }

  // Panneaux muraux.
  for (const run of project.runs ?? []) {
    try {
      const placed = layoutRun(rv, run).placed;
      for (const pl of placed) {
        const fr = getWallFrame(rv, pl.wall);
        const half = pl.width / 2;
        line(
          'WALLPANELS',
          pl.x - fr.tangent[0] * half,
          pl.z - fr.tangent[1] * half,
          pl.x + fr.tangent[0] * half,
          pl.z + fr.tangent[1] * half
        );
      }
    } catch {
      /* ignoré */
    }
  }

  // Portes : tableau, battement et arc simplifié.
  const dxfDoor = (door: SpaceProject['venue']['doors'][number], target: ResolvedVenue) => {
    const world = getDoorWorld(target, door);
    const dp = getDoorPlacement(target, door);
    const w = Math.max(0.4, dp.width);
    const tx = -world.outward[1];
    const tz = world.outward[0];
    const ox = world.outward[0];
    const oz = world.outward[1];
    const e1 = { x: world.x - tx * (w / 2), z: world.z - tz * (w / 2) };
    const e2 = { x: world.x + tx * (w / 2), z: world.z + tz * (w / 2) };
    line('DOORS', e1.x, e1.z, e2.x, e2.z);
    const leafEnd = { x: e1.x - ox * w, z: e1.z - oz * w };
    line('DOORS', e1.x, e1.z, leafEnd.x, leafEnd.z);
    const a0 = Math.atan2(e2.z - e1.z, e2.x - e1.x);
    const a1 = Math.atan2(leafEnd.z - e1.z, leafEnd.x - e1.x);
    let delta = a1 - a0;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    const steps = 6;
    let prev = e2;
    for (let i = 1; i <= steps; i += 1) {
      const t = a0 + (delta * i) / steps;
      const cur = { x: e1.x + Math.cos(t) * w, z: e1.z + Math.sin(t) * w };
      line('DOORS', prev.x, prev.z, cur.x, cur.z);
      prev = cur;
    }
  };
  for (const door of rv.doors ?? []) dxfDoor(door, rv);
  for (const annex of annexes) {
    if (!annex.doors || annex.doors.length === 0) continue;
    const arv = resolveAnnex(annex);
    for (const door of annex.doors) dxfDoor(door, arv);
  }

  // Flux de visite.
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    line('FLOW', waypoints[i].x, waypoints[i].z, waypoints[i + 1].x, waypoints[i + 1].z);
  }
  waypoints.forEach((wp, i) => {
    circle('FLOW', wp.x, wp.z, 0.22);
    text('FLOW', wp.x, wp.z, 0.16, String(i + 1));
  });

  // Panneaux libres.
  for (const fp of freePanels) {
    poly('PANELS', rectCorners(fp.x, fp.z, Math.max(0.05, fp.width), Math.max(0.08, fp.depth), fp.rotation));
    text('TEXTS', fp.x, fp.z, 0.1, fp.label || 'Panneau');
  }

  // Mobilier et figurants.
  for (const item of furniture) {
    const isRound = item.kind === 'table' && (item.tableShape ?? 'rect') === 'round';
    const isRoundCarpet = item.kind === 'carpet' && item.carpetShape === 'round';
    const w = Math.max(0.05, item.width);
    const d = Math.max(0.05, item.depth);
    if (item.kind === 'figure') {
      circle('FIGURES', item.x, item.z, Math.max(0.2, Math.min(w, d) / 2));
    } else if (isRound || isRoundCarpet) {
      circle('FURNITURE', item.x, item.z, (isRoundCarpet ? Math.min(w, d) : w) / 2);
    } else if (item.kind === 'table' && item.tableShape === 'oval') {
      const pts: Pt[] = Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        return { x: item.x + Math.cos(a) * (w / 2), z: item.z + Math.sin(a) * (d / 2) };
      });
      poly('FURNITURE', pts);
    } else {
      poly('FURNITURE', rectCorners(item.x, item.z, w, d, item.rotation));
    }
    if (item.kind === 'table' && (item.chairs ?? 0) > 0) {
      const n = Math.min(12, item.chairs ?? 0);
      for (let i = 0; i < n; i += 1) {
        const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.PI / 2;
        circle('FURNITURE', item.x + Math.cos(a) * (w / 2 + 0.28), item.z + Math.sin(a) * (d / 2 + 0.28), 0.15);
      }
    }
    if (item.kind !== 'figure') {
      text('TEXTS', item.x, item.z, 0.09, furnitureShortLabel(item));
    }
  }

  // Sécurité.
  for (const m of safety) {
    const meta = safetyKindMeta(m.kind);
    circle('SAFETY', m.x, m.z, 0.2);
    text('SAFETY', m.x, m.z, 0.14, meta.short);
  }

  // Cotes des murs.
  for (const wall of getVenueWallIds(rv)) {
    if (rv.shape === 'circle') break;
    let frame;
    try {
      frame = getWallFrame(rv, wall);
    } catch {
      continue;
    }
    const len = getWallLength(rv, wall);
    const outX = -frame.inward[0];
    const outZ = -frame.inward[1];
    const off = 0.3;
    const ax = frame.origin[0] + outX * off;
    const az = frame.origin[1] + outZ * off;
    const bx = ax + frame.tangent[0] * len;
    const bz = az + frame.tangent[1] * len;
    line('DIMENSIONS', ax, az, bx, bz);
    line('DIMENSIONS', ax - outX * 0.12, az - outZ * 0.12, ax + outX * 0.12, az + outZ * 0.12);
    line('DIMENSIONS', bx - outX * 0.12, bz - outZ * 0.12, bx + outX * 0.12, bz + outZ * 0.12);
    text('DIMENSIONS', (ax + bx) / 2 + outX * 0.12, (az + bz) / 2 + outZ * 0.12, 0.12, fmtM(len));
  }

  // Cartouche technique en bas à gauche.
  const scene = getSceneBounds(project.venue, annexes);
  const titleX = scene.minX;
  const titleZ = scene.maxZ + 0.9;
  const metrics = computePlanMetrics({
    rv,
    annexes,
    furniture: project.furniture,
    freePanels: project.freePanels,
    zones
  });
  const titleLines = [
    project.name || 'Projet',
    project.clientName ? `Client : ${project.clientName}` : '',
    `Surface : ${fmt(metrics.area)} m2 · Capacite debout : ${metrics.capacity} pers.`,
    `Echelle graphique sur le PDF · Unités : millimètres · ${formatDateFr(now)}`
  ].filter(Boolean);
  titleLines.forEach((lineText, i) => {
    g(0, 'TEXT');
    layer('TITLE');
    g(10, titleX * 1000);
    g(20, -(titleZ + i * 0.25) * 1000);
    g(40, (i === 0 ? 0.2 : 0.11) * 1000);
    g(1, lineText);
  });

  out.push('0', 'ENDSEC', '0', 'EOF');
  return out.join('\r\n');
}

/** Encode un DXF en latin1 (ANSI_1252) : AC1009 ne lit pas l'UTF-8. */
export function dxfToLatin1(dxf: string): Uint8Array {
  const out = new Uint8Array(dxf.length);
  for (let i = 0; i < dxf.length; i += 1) {
    const code = dxf.charCodeAt(i);
    out[i] = code <= 0xff ? code : 0x3f;
  }
  return out;
}
