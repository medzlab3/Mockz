import { describe, expect, it } from 'vitest';
import { DEFAULT_DOOR, DEFAULT_VENUE, PanelRun, VenueSpec } from '../space/types';
import { getFreeSpans, resolveVenue } from '../space/geometry/room';
import {
  assignAssetsFromPanel,
  autoFillRun,
  createPanel,
  fitRunsToVenue,
  getPillarPlacements,
  getRunStep,
  layoutRun,
  normalizeRunsForVenue,
  redistributeRun,
  rescaleRunForSpans,
  resizePanelWidthWithPush,
  setAllPanelsHeight,
  setAllPanelsWidth,
  setRunPanelCount,
  tileRunByWidth
} from '../space/geometry/panels';

function venue(patch: Partial<VenueSpec> = {}, doorPatch: Partial<VenueSpec['doors'][number]> = {}): VenueSpec {
  return {
    ...DEFAULT_VENUE,
    ...patch,
    doors: [{ ...DEFAULT_DOOR, ...doorPatch }]
  };
}

// Carré 4×4 m, porte sur le mur fond (n) → mur façade (s) libre sur 3,8 m
const rvFreeS = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 'n', offset: 0.5 }));

describe('autoFillRun', () => {
  it('par largeur cible 1 m : 3 panneaux de 1,26 m sur 3,8 m utiles', () => {
    const run = autoFillRun(rvFreeS, 's', { targetWidth: 1, gap: 0.01, height: 1, margin: 0.1 });
    expect(run.panels).toHaveLength(3);
    expect(run.panels[0].width).toBeCloseTo(1.26, 2);
    expect(run.panels[0].height).toBe(1);
  });

  it('par nombre imposé : 4 panneaux de 0,95 m jointifs tiennent sans débordement', () => {
    const run = autoFillRun(rvFreeS, 's', { count: 4, gap: 0.01, margin: 0.1 });
    expect(run.panels).toHaveLength(4);
    expect(run.panels[0].width).toBeCloseTo(0.95, 2);
    const layout = layoutRun(rvFreeS, run);
    expect(layout.overflow).toBeCloseTo(0, 6);
    expect(layout.used).toBeLessThanOrEqual(layout.usable + 1e-6);
  });

  it('avec piliers : le pas devient la largeur du pilier', () => {
    const run = autoFillRun(rvFreeS, 's', {
      targetWidth: 1,
      pillar: true,
      pillarWidth: 0.08,
      margin: 0.1
    });
    expect(run.panels).toHaveLength(3);
    const layout = layoutRun(rvFreeS, run);
    expect(layout.gapStep).toBe(0.08);
    expect(layout.overflow).toBeCloseTo(0, 6);
  });

  it('répartit de part et d’autre de la porte', () => {
    const rvDoorS = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 's', offset: 0.5, width: 0.9 }));
    const run = autoFillRun(rvDoorS, 's', { targetWidth: 1, gap: 0.01, margin: 0.1 });
    // 2,7 m utiles (deux segments de 1,35 m) → 2 panneaux de 1,345 m
    expect(run.panels).toHaveLength(2);
    const layout = layoutRun(rvDoorS, run);
    expect(layout.spans).toHaveLength(2);
    expect(layout.placed[0].spanIndex).toBe(0);
    expect(layout.placed[1].spanIndex).toBe(1);
    expect(layout.overflow).toBeCloseTo(0, 6);
    expect(layout.placed[0].sEnd).toBeLessThanOrEqual(1.45 + 1e-6);
    expect(layout.placed[1].sStart).toBeGreaterThanOrEqual(2.55 - 1e-6);
  });

  it('sur le cercle : panneaux répartis le long de l’arc, aucun débordement', () => {
    const rvC = resolveVenue(venue({ shape: 'circle', area: Math.PI * 9 }, { offset: 0.25, width: 0.9 }));
    const run = autoFillRun(rvC, 'circle', { targetWidth: 1, gap: 0.01, margin: 0.1 });
    expect(run.panels.length).toBeGreaterThan(10);
    const layout = layoutRun(rvC, run);
    expect(layout.overflow).toBeCloseTo(0, 6);
    for (const p of layout.placed) {
      expect(Number.isFinite(p.x)).toBe(true);
      expect(Number.isFinite(p.z)).toBe(true);
      expect(Number.isFinite(p.rotationY)).toBe(true);
    }
    // Panneaux strictement jointifs (aucun espace vide sans pilier)
    const gap = layout.placed[1].sStart - layout.placed[0].sEnd;
    expect(gap).toBeCloseTo(0, 6);
  });
});

describe('layoutRun', () => {
  it('dispose les panneaux jointifs, sans espace vide', () => {
    const run = autoFillRun(rvFreeS, 's', { targetWidth: 1, gap: 0.01, margin: 0.1 });
    const layout = layoutRun(rvFreeS, run);
    expect(layout.gapStep).toBe(0);
    expect(layout.placed).toHaveLength(3);
    expect(layout.placed[0].sStart).toBeCloseTo(0.1, 6);
    expect(layout.placed[0].sEnd).toBeCloseTo(1.36, 6);
    expect(layout.placed[1].sStart).toBeCloseTo(1.36, 6);
    expect(layout.placed[2].sEnd).toBeCloseTo(3.88, 6);
    expect(layout.placed[0].y).toBeCloseTo(0.5, 6);
    expect(Math.cos(layout.placed[0].rotationY)).toBeCloseTo(-1, 4);
    expect(Math.sin(layout.placed[0].rotationY)).toBeCloseTo(0, 4);
  });

  it('signale le débordement sans empiler silencieusement', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const run: PanelRun = {
      ...base,
      panels: [...base.panels, createPanel({ width: 1, height: 1 })]
    };
    const layout = layoutRun(rvFreeS, run);
    expect(layout.placed).toHaveLength(4);
    expect(layout.placed[3].overflow).toBe(true);
    expect(layout.placed[0].overflow).toBe(false);
    expect(layout.overflow).toBeGreaterThan(0.9);
  });

  it('respecte le débord du portail Tours (clearance 0,58 m)', () => {
    const rvTower = resolveVenue(
      venue(
        { shape: 'square', area: 16 },
        { wall: 's', offset: 0.5, width: 0.9, design: 'tower' }
      )
    );
    const spans = getFreeSpans(rvTower, 's', 0.1);
    expect(spans).toHaveLength(2);
    expect(spans[0].end).toBeCloseTo(0.87, 6);
    expect(spans[1].start).toBeCloseTo(3.13, 6);
  });

  it('aucun panneau ne chevauche l’ouverture de la porte', () => {
    const rvDoorS = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 's', offset: 0.5, width: 0.9 }));
    const run = autoFillRun(rvDoorS, 's', { count: 4, gap: 0.01, margin: 0.1 });
    const layout = layoutRun(rvDoorS, run);
    for (const p of layout.placed) {
      const overlapsDoor = p.sStart < 2.45 && p.sEnd > 1.55;
      expect(overlapsDoor).toBe(false);
    }
  });
});

describe('redistributeRun', () => {
  it('égalise les largeurs pour tenir sur le mur', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const uneven: PanelRun = {
      ...base,
      panels: base.panels.map((p, i) => ({ ...p, width: [0.5, 1.5, 0.7][i] }))
    };
    const fixed = redistributeRun(rvFreeS, uneven);
    for (const p of fixed.panels) expect(p.width).toBeCloseTo(1.266, 2);
    expect(layoutRun(rvFreeS, fixed).overflow).toBeCloseTo(0, 6);
  });
});

describe('redimensionnement avec poussée', () => {
  it('élargir un panneau pousse et comprime les suivants sans débordement', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const next = resizePanelWidthWithPush(rvFreeS, base, base.panels[0].id, 2);
    expect(next.panels[0].width).toBeCloseTo(2, 2);
    expect(next.panels[1].width).toBeLessThan(1.26);
    expect(Math.abs(next.panels[1].width - next.panels[2].width)).toBeLessThan(0.02);
    expect(layoutRun(rvFreeS, next).overflow).toBeCloseTo(0, 6);
  });

  it('borne la largeur demandée pour laisser la place minimale aux autres', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const next = resizePanelWidthWithPush(rvFreeS, base, base.panels[0].id, 10);
    expect(next.panels[0].width).toBeLessThanOrEqual(3.7);
    expect(next.panels[1].width).toBeGreaterThanOrEqual(0.05);
    expect(next.panels[2].width).toBeGreaterThanOrEqual(0.05);
    expect(layoutRun(rvFreeS, next).overflow).toBeCloseTo(0, 6);
  });

  it('fitRunsToVenue supprime le débordement après réduction de la pièce', () => {
    const rvBig = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 'n' }));
    const rvSmall = resolveVenue(venue({ shape: 'square', area: 9 }, { wall: 'n' }));
    const run = autoFillRun(rvBig, 's', { count: 4, gap: 0.01, margin: 0.1 });
    expect(layoutRun(rvSmall, run).overflow).toBeGreaterThan(0);
    const fitted = fitRunsToVenue([run], rvSmall);
    expect(layoutRun(rvSmall, fitted[0]).overflow).toBeCloseTo(0, 6);
    expect(fitted[0].panels.length).toBeGreaterThan(0);
  });

  it('assigne un visuel sur la face extérieure indépendamment de l’intérieure', () => {
    const run = autoFillRun(rvFreeS, 's', { count: 2, gap: 0.01, margin: 0.1 });
    const next = assignAssetsFromPanel([run], run.panels[0].id, ['asset-x'], 'outer');
    expect(next[0].panels[0].visual).toBeNull();
    expect(next[0].panels[0].outerVisual?.assetId).toBe('asset-x');
  });
});

describe('taille générale & multi-portes', () => {
  it('applique une largeur et une hauteur identiques à tous les panneaux', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const w = setAllPanelsWidth(rvFreeS, base, 1.0);
    expect(w.panels.every((p) => Math.abs(p.width - 1) < 0.011)).toBe(true);
    expect(layoutRun(rvFreeS, w).overflow).toBeCloseTo(0, 6);

    const h = setAllPanelsHeight(w, 0.35);
    expect(h.panels.every((p) => p.height === 0.35)).toBe(true);
    expect(setAllPanelsHeight(w, 0.005).panels[0].height).toBeCloseTo(0.05, 4);

    const wide = setAllPanelsWidth(rvFreeS, base, 10);
    expect(layoutRun(rvFreeS, wide).overflow).toBeCloseTo(0, 6);
    expect(wide.panels[0].width).toBeCloseTo(1.26, 2);
  });

  it('ajouter une porte ou ajuster le nombre ne fait jamais disparaître de panneau', () => {
    const v1: VenueSpec = {
      ...DEFAULT_VENUE,
      shape: 'square',
      area: 16,
      aspect: 1,
      doors: [{ ...DEFAULT_DOOR, wall: 's', offset: 0.3, width: 0.9 }]
    };
    const rv1 = resolveVenue(v1);
    const run1 = setRunPanelCount(rv1, autoFillRun(rv1, 's', { count: 5 }), 5);
    expect(run1.panels).toHaveLength(5);

    // Ajout d'une deuxième porte sur le même mur
    const v2: VenueSpec = {
      ...v1,
      doors: [
        { ...DEFAULT_DOOR, wall: 's', offset: 0.3, width: 0.9 },
        { ...DEFAULT_DOOR, wall: 's', offset: 0.7, width: 0.9 }
      ]
    };
    const rv2 = resolveVenue(v2);
    const fitted = fitRunsToVenue([run1], rv2)[0];
    expect(fitted.panels).toHaveLength(5);
    expect(fitted.panels.every((p) => p.width >= 0.05)).toBe(true);
    expect(layoutRun(rv2, fitted).overflow).toBeCloseTo(0, 6);

    // Ajustements de nombre : +1 puis +1 puis -1, tous les panneaux restent propres
    const plus = setRunPanelCount(rv2, fitted, fitted.panels.length + 1);
    expect(plus.panels).toHaveLength(6);
    expect(plus.panels.every((p) => p.width >= 0.05)).toBe(true);
    expect(layoutRun(rv2, plus).overflow).toBeCloseTo(0, 6);

    const minus = setRunPanelCount(rv2, plus, plus.panels.length - 1);
    expect(minus.panels).toHaveLength(5);
    expect(layoutRun(rv2, minus).overflow).toBeCloseTo(0, 6);

    // Cercle : 17 panneaux, ajout d'une 2e entrée → toujours 17 panneaux
    const circle: VenueSpec = {
      ...DEFAULT_VENUE,
      shape: 'circle',
      area: 100,
      aspect: 1,
      doors: [
        { ...DEFAULT_DOOR, wall: 'circle', offset: 0.12, width: 1, height: 1, design: 'tower' }
      ]
    };
    const rvc1 = resolveVenue(circle);
    const c17 = setRunPanelCount(rvc1, autoFillRun(rvc1, 'circle', { targetWidth: 1.8 }), 17);
    const circle2: VenueSpec = {
      ...circle,
      doors: [
        ...circle.doors,
        { ...DEFAULT_DOOR, wall: 'circle', offset: 0.55, width: 1, height: 1, design: 'tower' }
      ]
    };
    const rvc2 = resolveVenue(circle2);
    const cFitted = fitRunsToVenue([c17], rvc2)[0];
    expect(cFitted.panels).toHaveLength(17);
    expect(cFitted.panels.every((p) => p.width >= 0.05)).toBe(true);
    expect(layoutRun(rvc2, cFitted).overflow).toBeCloseTo(0, 6);
  });

  it('gère plusieurs portes sur le même mur (segments libres)', () => {
    const v: VenueSpec = {
      ...DEFAULT_VENUE,
      shape: 'square',
      area: 16,
      aspect: 1,
      doors: [
        { ...DEFAULT_DOOR, wall: 's', offset: 0.3, width: 0.9 },
        { ...DEFAULT_DOOR, wall: 's', offset: 0.7, width: 0.9 }
      ]
    };
    const rv = resolveVenue(v);
    const spans = getFreeSpans(rv, 's', 0.1);
    expect(spans).toHaveLength(3);
    const total = spans.reduce((a, s) => a + (s.end - s.start), 0);
    expect(total).toBeCloseTo(1.6, 2);

    const run = autoFillRun(rv, 's', { targetWidth: 0.5, gap: 0.01, margin: 0.1 });
    const fitted = fitRunsToVenue([run], rv);
    expect(fitted[0].panels.length).toBeGreaterThanOrEqual(1);
    expect(layoutRun(rv, fitted[0]).overflow).toBeCloseTo(0, 6);
  });
});

describe('largeur imposée & nombre de panneaux', () => {
  it('largeur 2 m sur 3,8 m utiles : 2 m + dernier ajusté à 1,8 m', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 4, gap: 0.01, margin: 0.1 });
    const tiled = tileRunByWidth(rvFreeS, base, 2);
    expect(tiled.panels).toHaveLength(2);
    expect(tiled.panels[0].width).toBeCloseTo(2, 3);
    expect(tiled.panels[1].width).toBeCloseTo(1.8, 3);
    const layout = layoutRun(rvFreeS, tiled);
    expect(layout.overflow).toBeCloseTo(0, 6);
    expect(layout.used).toBeCloseTo(3.8, 1);
    // Les panneaux existants (et leurs visuels) sont réutilisés dans l'ordre, le surplus retiré
    expect(tiled.panels[0].id).toBe(base.panels[0].id);
    expect(tiled.panels[1].id).toBe(base.panels[1].id);
  });

  it('largeur 3 m : 3 m + complément de 0,8 m', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 2, gap: 0.01, margin: 0.1 });
    const tiled = tileRunByWidth(rvFreeS, base, 3);
    expect(tiled.panels).toHaveLength(2);
    expect(tiled.panels[0].width).toBeCloseTo(3, 3);
    expect(tiled.panels[1].width).toBeCloseTo(0.8, 3);
    expect(layoutRun(rvFreeS, tiled).overflow).toBeCloseTo(0, 6);
  });

  it('largeur 1 m : 3 panneaux de 1 m + dernier ajusté à 0,8 m', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 1, gap: 0.01, margin: 0.1 });
    const tiled = tileRunByWidth(rvFreeS, base, 1);
    expect(tiled.panels).toHaveLength(4);
    expect(tiled.panels.slice(0, 3).every((p) => Math.abs(p.width - 1) < 1e-3)).toBe(true);
    expect(tiled.panels[3].width).toBeCloseTo(0.8, 3);
    expect(layoutRun(rvFreeS, tiled).overflow).toBeCloseTo(0, 6);
  });

  it('impose un nombre de panneaux et répartit les largeurs', () => {
    const base = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });
    const five = setRunPanelCount(rvFreeS, base, 5);
    expect(five.panels).toHaveLength(5);
    expect(five.panels[0].id).toBe(base.panels[0].id);
    expect(five.panels.every((p) => Math.abs(p.width - 0.75) < 0.011)).toBe(true);
    expect(layoutRun(rvFreeS, five).overflow).toBeCloseTo(0, 6);

    const two = setRunPanelCount(rvFreeS, base, 2);
    expect(two.panels).toHaveLength(2);
    expect(two.panels[0].width).toBeCloseTo(1.9, 3);
    expect(layoutRun(rvFreeS, two).overflow).toBeCloseTo(0, 6);

    expect(setRunPanelCount(rvFreeS, base, 0).panels).toHaveLength(1);
    const maxed = setRunPanelCount(rvFreeS, base, 999);
    expect(maxed.panels.length).toBeLessThanOrEqual(76);
    expect(layoutRun(rvFreeS, maxed).overflow).toBeCloseTo(0, 6);
  });
});

describe('piliers & panneaux jointifs', () => {
  it('sans pilier : pas d’espace vide, le mur est entièrement couvert', () => {
    const run = autoFillRun(rvFreeS, 's', { count: 4, margin: 0.1, pillar: false });
    expect(getRunStep(run)).toBe(0);
    const layout = layoutRun(rvFreeS, run);
    for (let i = 1; i < layout.placed.length; i++) {
      expect(layout.placed[i].sStart - layout.placed[i - 1].sEnd).toBeCloseTo(0, 6);
    }
    expect(layout.placed[layout.placed.length - 1].sEnd).toBeCloseTo(3.9, 3);
    expect(layout.overflow).toBeCloseTo(0, 6);
  });

  it('avec piliers : écart = largeur du pilier, pilier centré sur la jointure', () => {
    const run = autoFillRun(rvFreeS, 's', {
      count: 4,
      margin: 0.1,
      pillar: true,
      pillarWidth: 0.08
    });
    const layout = layoutRun(rvFreeS, run);
    expect(layout.gapStep).toBe(0.08);
    for (let i = 1; i < layout.placed.length; i++) {
      const gap = layout.placed[i].sStart - layout.placed[i - 1].sEnd;
      expect(gap).toBeCloseTo(0.08, 6);
      const boundary = (layout.placed[i - 1].sEnd + layout.placed[i].sStart) / 2;
      expect(boundary - layout.placed[i - 1].sEnd).toBeCloseTo(0.04, 6);
    }
    expect(layout.overflow).toBeCloseTo(0, 6);
  });

  it('piliers centrés sur la jointure des faces, au milieu de l’épaisseur (rect et cercle)', () => {
    // Rect : même plan de profondeur que les panneaux, x au milieu de l'écart
    const runRect = autoFillRun(rvFreeS, 's', {
      count: 4,
      margin: 0.1,
      pillar: true,
      pillarWidth: 0.08
    });
    const rectLayout = layoutRun(rvFreeS, runRect);
    const rectPillars = getPillarPlacements(rvFreeS, runRect);
    expect(rectPillars).toHaveLength(3);
    rectPillars.forEach((p, i) => {
      const prev = rectLayout.placed[i];
      const cur = rectLayout.placed[i + 1];
      expect(p.x).toBeCloseTo((prev.x + prev.width / 2 + (cur.x - cur.width / 2)) / 2, 6);
      expect(p.z).toBeCloseTo(prev.z, 6);
      expect(p.z).toBeCloseTo(cur.z, 6);
      expect(p.depth).toBe(runRect.depth);
      expect(p.height).toBeCloseTo(Math.min(prev.height, cur.height), 6);
      expect(Math.cos(p.rotationY)).toBeCloseTo(Math.cos(prev.rotationY), 6);
    });

    // Cercle : le pilier est le milieu exact des extrémités des deux panneaux
    // (et non le point d'arc, qui est décalé vers l'intérieur à cause des cordes)
    const rvCircle = resolveVenue(venue({ shape: 'circle', area: Math.PI * 9 }, { offset: 0.25 }));
    const runCircle = autoFillRun(rvCircle, 'circle', {
      count: 8,
      margin: 0.1,
      pillar: true,
      pillarWidth: 0.08
    });
    const cLayout = layoutRun(rvCircle, runCircle);
    const cPillars = getPillarPlacements(rvCircle, runCircle);
    expect(cPillars.length).toBeGreaterThan(4);
    for (const p of cPillars) {
      const i = Math.round(
        cLayout.placed.findIndex(
          (pl, idx) =>
            idx < cLayout.placed.length - 1 &&
            Math.abs(((pl.sEnd + cLayout.placed[idx + 1].sStart) / 2) - p.boundaryS) < 1e-6
        )
      );
      const prev = cLayout.placed[i];
      const cur = cLayout.placed[i + 1];
      const pvx = prev.x + (Math.cos(prev.rotationY) * prev.width) / 2;
      const pvz = prev.z - (Math.sin(prev.rotationY) * prev.width) / 2;
      const cux = cur.x - (Math.cos(cur.rotationY) * cur.width) / 2;
      const cuz = cur.z + (Math.sin(cur.rotationY) * cur.width) / 2;
      expect(p.x).toBeCloseTo((pvx + cux) / 2, 6);
      expect(p.z).toBeCloseTo((pvz + cuz) / 2, 6);
      expect(Math.hypot(p.x - pvx, p.z - pvz)).toBeCloseTo(
        Math.hypot(p.x - cux, p.z - cuz),
        6
      );
    }
  });

  it('rescaleRunForSpans : activer/désactiver les piliers garde tous les panneaux et remplit le mur', () => {
    const off = autoFillRun(rvFreeS, 's', { count: 4, margin: 0.1, pillar: false });
    const custom: PanelRun = {
      ...off,
      panels: off.panels.map((p, i) => ({ ...p, width: [1.2, 0.9, 1.0, 0.7][i] }))
    };
    const on = rescaleRunForSpans(rvFreeS, { ...custom, pillar: true, pillarWidth: 0.08 });
    expect(on.panels).toHaveLength(4);
    expect(on.panels.every((p) => p.width >= 0.05)).toBe(true);
    expect(layoutRun(rvFreeS, on).overflow).toBeCloseTo(0, 6);
    const onSum = on.panels.reduce((a, p) => a + p.width, 0);
    expect(onSum).toBeCloseTo(3.8 - 3 * 0.08, 2);
    expect(on.panels[0].width).toBeGreaterThan(on.panels[2].width);
    expect(on.panels[2].width).toBeGreaterThan(on.panels[1].width);
    expect(on.panels[1].width).toBeGreaterThan(on.panels[3].width);

    const back = rescaleRunForSpans(rvFreeS, { ...on, pillar: false });
    expect(back.panels).toHaveLength(4);
    expect(layoutRun(rvFreeS, back).overflow).toBeCloseTo(0, 6);
    expect(layoutRun(rvFreeS, back).gapStep).toBe(0);
    expect(back.panels.reduce((a, p) => a + p.width, 0)).toBeCloseTo(3.8, 2);
    const layoutBack = layoutRun(rvFreeS, back);
    for (let i = 1; i < layoutBack.placed.length; i++) {
      expect(layoutBack.placed[i].sStart - layoutBack.placed[i - 1].sEnd).toBeCloseTo(0, 6);
    }
  });
});

describe('assignation et normalisation', () => {
  const run = autoFillRun(rvFreeS, 's', { count: 3, gap: 0.01, margin: 0.1 });

  it('assigne les assets à partir du panneau cible dans l’ordre', () => {
    const target = run.panels[1].id;
    const next = assignAssetsFromPanel([run], target, ['asset-a', 'asset-b']);
    const panels = next[0].panels;
    expect(panels[0].visual).toBeNull();
    expect(panels[1].visual?.assetId).toBe('asset-a');
    expect(panels[1].visual?.fit).toBe('contain');
    expect(panels[1].visual?.alphaMode).toBe('substrate');
    expect(panels[2].visual?.assetId).toBe('asset-b');
  });

  it('convertit les murs de panneaux quand on passe du rect au cercle et inversement', () => {
    const rvRect = resolveVenue(venue({ shape: 'square', area: 16 }, { wall: 'n' }));
    const runs: PanelRun[] = [
      autoFillRun(rvRect, 'n', { count: 2 }),
      autoFillRun(rvRect, 's', { count: 3 })
    ];
    const circleVenue = venue({ shape: 'circle', area: 16 });
    const circleRuns = normalizeRunsForVenue(runs, circleVenue);
    expect(circleRuns).toHaveLength(1);
    expect(circleRuns[0].wall).toBe('circle');
    expect(circleRuns[0].panels).toHaveLength(5);

    const backRuns = normalizeRunsForVenue(circleRuns, venue({ shape: 'square', area: 16 }));
    expect(backRuns).toHaveLength(1);
    expect(backRuns[0].wall).toBe('s');
    expect(backRuns[0].panels).toHaveLength(5);
  });
});
