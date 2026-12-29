import { describe, expect, it } from 'vitest';
import {
  createFurnitureItem,
  FIGURE_VARIANTS,
  figureVariantPreset,
  FURNITURE_ORDER,
  FURNITURE_SPECS,
  furnitureLimits
} from '../space/furniture';
import type { FurnitureKind } from '../space/types';

const NEW_KINDS: FurnitureKind[] = [
  'bench',
  'stage',
  'screen',
  'speaker',
  'plant',
  'bouquet',
  'tree',
  'palm',
  'parasol',
  'road',
  'pavement',
  'grass'
];

describe('catalogue étendu : mobilier, végétal, scène et sol', () => {
  it('déclare les nouveaux éléments avec un libellé neutre', () => {
    for (const kind of NEW_KINDS) {
      expect(FURNITURE_ORDER).toContain(kind);
      expect(FURNITURE_SPECS[kind].label.length).toBeGreaterThan(2);
      expect(FURNITURE_SPECS[kind].hint.toLowerCase()).not.toContain('maggi');
    }
    expect(FURNITURE_ORDER).toHaveLength(109);
  });

  it('répartit les nouveautés dans les bonnes familles', () => {
    expect(FURNITURE_SPECS.road.group).toBe('circulation');
    expect(FURNITURE_SPECS.pavement.group).toBe('circulation');
    expect(FURNITURE_SPECS.grass.group).toBe('circulation');
    expect(FURNITURE_SPECS.plant.group).toBe('decor');
    expect(FURNITURE_SPECS.bench.group).toBe('mobilier');
    expect(FURNITURE_SPECS.stage.group).toBe('scene');
  });

  it('crée chaque nouveauté avec des dimensions par défaut non nulles', () => {
    for (const kind of NEW_KINDS) {
      const item = createFurnitureItem(kind, `id-${kind}`);
      expect(item.width).toBeGreaterThan(0);
      expect(item.depth).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.accent).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it('encadre les tailles (route longue, pavés, gazon, arbre, estrade)', () => {
    expect(furnitureLimits('road').maxD).toBeGreaterThanOrEqual(20);
    expect(furnitureLimits('pavement').maxW).toBeGreaterThanOrEqual(10);
    expect(furnitureLimits('grass').maxH).toBeLessThanOrEqual(0.1);
    expect(furnitureLimits('tree').maxH).toBeGreaterThanOrEqual(8);
    expect(furnitureLimits('stage').maxW).toBeGreaterThanOrEqual(10);
  });

  it('propose quatre types de kakémono', () => {
    const kakemono = createFurnitureItem('kakemono', 'k1');
    expect(kakemono.decorStyle).toBe('round');
    expect(['round', 'rollup', 'xstand', 'wall']).toContain(kakemono.decorStyle);
  });

  it('donne à chaque silhouette de figurant ses propres proportions', () => {
    expect(FIGURE_VARIANTS.child.height).toBeLessThan(1.3);
    expect(FIGURE_VARIANTS.child.width).toBeLessThan(FIGURE_VARIANTS.woman.width);
    expect(FIGURE_VARIANTS.teen.height).toBeGreaterThan(FIGURE_VARIANTS.child.height);
    expect(FIGURE_VARIANTS.teen.height).toBeLessThan(FIGURE_VARIANTS.woman.height);
    expect(figureVariantPreset('child')).toEqual(FIGURE_VARIANTS.child);
    const figure = createFurnitureItem('figure', 'f1');
    expect(figure.variant).toBe('woman');
  });
});
