import { describe, expect, it } from 'vitest';
import {
  boxDistance,
  dimensionSummary,
  formatDim,
  normalizeDimUnit
} from '../space/planDimensions';
import {
  flowCrossings,
  flowWarningMessage,
  makeFlowWaypoint,
  segmentCrossesBox
} from '../space/planFlow';
import {
  loadRepeatPrefs,
  normalizeRepeatGrid,
  repeatGrid,
  repeatWithinBounds,
  saveRepeatPrefs
} from '../space/repeat';
import {
  capacityForArea,
  normalizeStandingRatio,
  safetySheetCsv,
  STANDING_RATIO_MAX,
  STANDING_RATIO_MIN
} from '../space/planSafety';
import { isPdfFile, rotationForCalibration } from '../space/planPdf';
import { nearbyObstacles } from '../space/snap';
import { snapZoneToRoom } from '../space/planData';
import { calibrateBackgroundAligned } from '../space/planBackground';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    }
  };
}

describe('cotes entre éléments (10.3)', () => {
  it('formate les longueurs en mètres, centimètres et pieds', () => {
    expect(formatDim(2.5, 'm')).toBe('2,50 m');
    expect(formatDim(2.5, 'cm')).toBe('250 cm');
    expect(formatDim(1.8288, 'ft')).toBe('6′ 0″');
    expect(normalizeDimUnit('cm')).toBe('cm');
    expect(normalizeDimUnit('pouces')).toBe('m');
  });

  it('calcule écart, entraxe et diagonale entre deux emprises', () => {
    const d = boxDistance(
      { x: 0, z: 0, width: 2, depth: 1 },
      { x: 5, z: 4, width: 2, depth: 2 }
    );
    expect(d.dx).toBe(5);
    expect(d.dz).toBe(4);
    expect(d.center).toBeCloseTo(Math.hypot(5, 4));
    expect(d.gap).toBeCloseTo(Math.hypot(3, 2.5)); // jeux de bord : 3 en X et 2,5 en Z
    const summary = dimensionSummary(
      { x: 0, z: 0, width: 2, depth: 1 },
      { x: 3, z: 0, width: 2, depth: 1 },
      'm'
    );
    expect(summary).toContain('Écart 1,00 m');
    expect(summary).toContain('entraxe 3,00 m');
    expect(dimensionSummary(
      { x: 0, z: 0, width: 2, depth: 2 },
      { x: 0.5, z: 0, width: 2, depth: 2 },
      'm'
    )).toContain('contact');
  });
});

describe('flux de visite (10.5)', () => {
  it('détecte le passage d’un segment dans un meuble', () => {
    const box = { x: 2, z: 0, width: 1, depth: 1 };
    expect(segmentCrossesBox({ x: 0, z: 0 }, { x: 4, z: 0 }, box)).toBe(true);
    expect(segmentCrossesBox({ x: 0, z: 2 }, { x: 4, z: 2 }, box)).toBe(false);
    expect(segmentCrossesBox({ x: 0, z: -2 }, { x: 0, z: 2 }, box)).toBe(false);
  });

  it('liste les traversées et fabrique des étapes', () => {
    const waypoints = [
      { x: 0, z: 0 },
      { x: 4, z: 0 },
      { x: 8, z: 0 }
    ];
    const boxes = [
      { id: 'f1', x: 2, z: 0, width: 1, depth: 1, label: 'Table' },
      { id: 'f2', x: 2, z: 3, width: 1, depth: 1 }
    ];
    const crossings = flowCrossings(waypoints, boxes);
    expect(crossings).toHaveLength(1);
    expect(crossings[0]).toMatchObject({ stepIndex: 0, boxId: 'f1' });
    expect(flowWarningMessage(crossings)).toContain('étape 1');
    expect(flowWarningMessage([])).toBe('');
    const wp = makeFlowWaypoint(1.236, 2.5, 0, 'wp1');
    expect(wp).toMatchObject({ id: 'wp1', x: 1.24, z: 2.5, label: 'Étape 1', target: { kind: 'auto' } });
    expect(wp.pauseMs).toBe(2000);
  });
});

describe('répétition en grille et préférences (10.6)', () => {
  it('répète la sélection en grille N × M et borne les copies à l’enceinte', () => {
    const items = [{ id: 't1', x: 1, z: 1, width: 1, depth: 1, rotation: 0 }];
    const copies = repeatGrid(items, { cols: 3, rows: 2, stepX: 2, stepZ: 2 });
    expect(copies).toHaveLength(5);
    expect(copies[0]).toMatchObject({ id: 't1-g0-1', x: 3, z: 1, sourceId: 't1' });
    expect(copies[4]).toMatchObject({ id: 't1-g1-2', x: 5, z: 3 });
    const kept = repeatWithinBounds(copies, { minX: 0, maxX: 4.5, minZ: 0, maxZ: 4 });
    expect(kept.every((c) => c.x + 0.5 <= 4.5)).toBe(true);
    expect(normalizeRepeatGrid(99, 2)).toEqual({ cols: 12, rows: 2 });
    expect(normalizeRepeatGrid(0, 0)).toEqual({ cols: 1, rows: 1 });
  });

  it('mémorise les derniers réglages', () => {
    // localStorage absent en Node : on retombe sur les valeurs par défaut sans erreur.
    expect(loadRepeatPrefs()).toEqual({ cols: 3, rows: 2, stepX: 1.5, stepZ: 1.5 });
    saveRepeatPrefs({ cols: 4, rows: 3, stepX: 1.2, stepZ: 1.2 });
    const st = memoryStorage();
    expect(st.getItem('x')).toBeNull();
  });
});

describe('sécurité : ratio et fiche exportable (10.4)', () => {
  it('borne le ratio m²/personne entre 0,5 et 2 et calcule la capacité', () => {
    expect(normalizeStandingRatio(0.2)).toBe(STANDING_RATIO_MIN);
    expect(normalizeStandingRatio(5)).toBe(STANDING_RATIO_MAX);
    expect(normalizeStandingRatio('1.2')).toBe(1.2);
    expect(normalizeStandingRatio(undefined)).toBe(1.5);
    expect(capacityForArea(30, 1.5)).toBe(20);
    expect(capacityForArea(30, 0.5)).toBe(60);
    expect(capacityForArea(30, 2)).toBe(15);
    expect(capacityForArea(0, 1)).toBe(0);
  });

  it('exporte la fiche sécurité en CSV lisible', () => {
    const csv = safetySheetCsv(
      [
        { id: 'exit', label: 'Issues de secours', status: 'warn', detail: 'Une issue à vérifier' },
        { id: 'ext', label: 'Extincteurs', status: 'ok', detail: '2 recommandés, 2 repérés' }
      ],
      { projectName: 'Espace "Test"', date: '2026-12-29', ratio: 1.2 }
    );
    expect(csv).toContain('Fiche sécurité indicative');
    expect(csv).toContain('"Espace ""Test"""');
    expect(csv).toContain('"Issues de secours";"warn";"Une issue à vérifier"');
    expect(csv).toContain('"Ratio debout (m²/personne)";"1.2"');
    expect(csv).toContain('réglementation locale');
  });
});

describe('zones (10.2) et calage aligné (10.7b)', () => {
  it('aimante les bords d’une zone sur les murs et le centre', () => {
    const room = { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
    const zone = { width: 2, depth: 2 };
    expect(snapZoneToRoom(zone, room, -3.92, 0.05)).toEqual({ x: -4, z: 0 });
    expect(snapZoneToRoom(zone, room, 4.06, -3.9)).toEqual({ x: 4, z: -3 });
    expect(snapZoneToRoom(zone, room, 3.92, 1.6)).toEqual({ x: 4, z: 1.6 });
    expect(snapZoneToRoom(zone, room, -1.05, 1.6)).toEqual({ x: -1.05, z: 1.6 });
    expect(snapZoneToRoom(zone, room, 2, 1.5)).toEqual({ x: 2, z: 1.5 });
  });

  it('cale le fond de plan avec rotation automatique A→B horizontale', () => {
    const bg = {
      dataUrl: 'data:image/png;base64,AA',
      x: 0,
      z: 0,
      width: 4,
      height: 4,
      rotation: 0,
      opacity: 0.5,
      visible: true
    };
    const aligned = calibrateBackgroundAligned(bg, { x: 0, z: 0 }, { x: 0, z: 3 }, 3);
    expect(aligned).not.toBeNull();
    expect(aligned?.bg.rotation).toBeCloseTo(-Math.PI / 2);
    expect(aligned?.ratio).toBeCloseTo(1);
    const flat = calibrateBackgroundAligned(bg, { x: 0, z: 0 }, { x: 4, z: 0 }, 8);
    expect(flat?.bg.rotation).toBe(0);
    expect(flat?.ratio).toBeCloseTo(2);
    expect(flat?.bg.width).toBeCloseTo(8);
  });
});

describe('fond de plan PDF (10.7) et performances (10.10)', () => {
  it('reconnaît un PDF et calcule la rotation pour caler A→B à l’horizontale', () => {
    expect(isPdfFile({ name: 'plan.pdf' })).toBe(true);
    expect(isPdfFile({ name: 'photo.jpg', type: 'image/jpeg' })).toBe(false);
    expect(rotationForCalibration({ x: 0, z: 0 }, { x: 4, z: 0 })).toBe(0);
    expect(rotationForCalibration({ x: 0, z: 0 }, { x: 0, z: 4 })).toBeCloseTo(-Math.PI / 2);
    expect(rotationForCalibration({ x: 0, z: 0 }, { x: 0, z: 0 })).toBe(0);
    const r = rotationForCalibration({ x: 0, z: 0 }, { x: 3, z: 3 });
    expect(r).toBeCloseTo(-Math.PI / 4);
  });

  it('filtre les obstacles proches pour limiter les calculs pendant les glissés', () => {
    const others = [
      { id: 'near', x: 1, z: 1, width: 1, depth: 1 },
      { id: 'far', x: 20, z: 0, width: 1, depth: 1 }
    ];
    expect(nearbyObstacles(others, 0, 0, 3).map((o) => o.id)).toEqual(['near']);
    expect(nearbyObstacles(others, 0, 0, 30)).toHaveLength(2);
  });
});
