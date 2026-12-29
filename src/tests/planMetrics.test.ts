import { describe, expect, it } from 'vitest';
import { resolveVenue } from '../space/geometry/room';
import { DEFAULT_VENUE, type FurnitureItem } from '../space/types';
import { createFurnitureItem } from '../space/furniture';
import {
  computePlanMetrics,
  furnitureFootprint,
  polygonDistance,
  rectCorners,
  wallDisplayName
} from '../space/geometry/planMetrics';

const venue = () =>
  resolveVenue({ ...DEFAULT_VENUE, shape: 'rect', area: 24, aspect: 1.5, doors: [] });

const bench = (id: string, x: number, z = 0): FurnitureItem =>
  createFurnitureItem('bench', id, x, z, 0);

describe('mesures du plan 2D', () => {
  it('mesure les murs, la surface et la capacité d’une pièce vide', () => {
    const m = computePlanMetrics({ rv: venue() });
    expect(m.area).toBeCloseTo(24, 3);
    expect(m.perimeter).toBeCloseTo(20, 3);
    expect(m.wallLengths.map((w) => [w.label, Math.round(w.length * 100) / 100])).toEqual([
      ['Mur nord', 6],
      ['Mur est', 4],
      ['Mur sud', 6],
      ['Mur ouest', 4]
    ]);
    expect(m.occupied).toBe(0);
    expect(m.free).toBeCloseTo(24, 3);
    expect(m.capacity).toBe(16);
    expect(m.people).toBe(0);
    expect(m.density).toBeNull();
    expect(m.narrowestGap).toBeNull();
    expect(m.wallClearance).toBeNull();
  });

  it('nomme tous les types de murs', () => {
    expect(wallDisplayName('circle')).toBe('Périmètre');
    expect(wallDisplayName('edge-2')).toBe('Côté 3');
  });

  it('compte l’emprise des meubles et calcule la surface libre', () => {
    const table = createFurnitureItem('table', 't1', 0, 0, 0);
    table.tableShape = 'round';
    table.width = 1.2;
    table.depth = 1.2;
    const m = computePlanMetrics({ rv: venue(), furniture: [table, bench('b1', -1.5)] });
    const roundArea = Math.PI * 0.6 * 0.6;
    expect(furnitureFootprint(table)).toBeCloseTo(roundArea, 4);
    expect(m.occupied).toBeCloseTo(roundArea + 1.6 * 0.6, 4);
    expect(m.free).toBeCloseTo(24 - (roundArea + 0.96), 4);
    expect(m.occupancy).toBeCloseTo((roundArea + 0.96) / 24, 4);
  });

  it('ignore les revêtements de sol et les éléments masqués', () => {
    const carpet = createFurnitureItem('carpet', 'c1', 0, 0, 0);
    const hiddenBench = bench('b2', 0, 1);
    hiddenBench.hidden = true;
    const m = computePlanMetrics({ rv: venue(), furniture: [carpet, hiddenBench] });
    expect(m.occupied).toBe(0);
    expect(m.obstaclesCount).toBe(0);
  });

  it('trouve le passage le plus étroit entre deux éléments', () => {
    const m = computePlanMetrics({
      rv: venue(),
      furniture: [bench('b1', -1.5), bench('b2', 1)]
    });
    // Bancs : x de −2,3 à −0,7 et de 0,2 à 1,8 → passage de 0,9 m.
    expect(m.narrowestGap?.meters).toBeCloseTo(0.9, 3);
    expect(m.narrowestGap?.a).toBe('Banc');
    expect(m.narrowestGap?.b).toBe('Banc');
    expect(m.wallClearance?.meters).toBeCloseTo(0.7, 3);
  });

  it('ignore les contacts trop proches pour être un passage', () => {
    const m = computePlanMetrics({
      rv: venue(),
      furniture: [bench('b1', -1), bench('b2', 1)]
    });
    expect(m.narrowestGap).toBeNull();
  });

  it('compte les personnes : figurants, chaises et places assises', () => {
    const f1 = createFurnitureItem('figure', 'f1', -2, -1, 0);
    const f2 = createFurnitureItem('figure', 'f2', -2, 0, 0);
    const table = createFurnitureItem('table', 't1', 1, 0, 0);
    table.chairs = 4;
    const m = computePlanMetrics({
      rv: venue(),
      furniture: [f1, f2, table, bench('b1', 0, 1.5)]
    });
    expect(m.people).toBe(2 + 4 + 3);
    expect(m.density).toBeCloseTo(24 / 9, 4);
  });

  it('mesure les zones et donne la distance aux entrées', () => {
    const rv = resolveVenue({ ...DEFAULT_VENUE, shape: 'rect', area: 24, aspect: 1.5 });
    const m = computePlanMetrics({
      rv,
      furniture: [bench('b1', 0, 0)],
      zones: [
        { id: 'z1', name: 'Accueil', color: '#ffc300', x: 0, z: -1, width: 3, depth: 1.5 },
        { id: 'z2', name: 'Bar', color: '#e0664a', x: 1, z: 1, width: 2, depth: 2 }
      ]
    });
    expect(m.zoneMeasures.map((z) => [z.name, z.area])).toEqual([
      ['Accueil', 4.5],
      ['Bar', 4]
    ]);
    expect(m.zonesArea).toBeCloseTo(8.5, 4);
    expect(m.doorClearances).toHaveLength(1);
    expect(m.doorClearances[0].label).toBe('Entrée');
    expect(m.doorClearances[0].nearest).toBe('Banc');
    expect(m.doorClearances[0].meters).toBeGreaterThan(0);
  });

  it('calcule la distance entre polygones (séparation, contact, chevauchement)', () => {
    const a = rectCorners(0, 0, 1, 1, 0);
    const b = rectCorners(2, 0, 1, 1, 0);
    const c = rectCorners(0.5, 0, 1, 1, 0);
    expect(polygonDistance(a, b)).toBeCloseTo(1, 5);
    expect(polygonDistance(a, c)).toBe(0);
  });
});
