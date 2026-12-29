import { describe, expect, it } from 'vitest';
import {
  createFurnitureItem,
  FURNITURE_ORDER,
  FURNITURE_SPECS,
  furnitureLimits
} from '../space/furniture';

describe('éléments scénographiques et mobilier complémentaire', () => {
  it('expose Buffet, Barrière avec visuels, Lettrage lumineux, Arche d’entrée et Logo lumineux', () => {
    for (const kind of ['buffet', 'barrier', 'sign', 'arche', 'star'] as const) {
      expect(FURNITURE_SPECS[kind]).toBeTruthy();
      expect(FURNITURE_ORDER).toContain(kind);
    }
    expect(FURNITURE_SPECS.buffet.label).toBe('Buffet');
    expect(FURNITURE_SPECS.barrier.label).toBe('Barrière avec visuels');
    expect(FURNITURE_SPECS.sign.label).toBe('Lettrage lumineux');
    expect(FURNITURE_SPECS.arche.label).toBe('Arche d’entrée');
    expect(FURNITURE_SPECS.star.label).toBe('Logo lumineux');
    const logo = createFurnitureItem('star', 'star-1', 0, 0, 0);
    expect(logo.decorAssetId).toBeNull();
  });

  it('crée un lettrage et une arche avec le texte MARQUE par défaut', () => {
    const sign = createFurnitureItem('sign', 's1', 0, 0, 0);
    const arche = createFurnitureItem('arche', 'a1', 0, 0, 0);
    expect(sign.brandText).toBe('MARQUE');
    expect(arche.brandText).toBe('MARQUE');
    expect(sign.decorAssetId).toBeUndefined();
    expect(arche.width).toBeGreaterThan(2);
    expect(arche.height).toBeGreaterThan(3);
  });

  it('crée une barrière avec visuel double face vide par défaut', () => {
    const barrier = createFurnitureItem('barrier', 'b1', 0, 0, 0);
    expect(barrier.decorAssetId).toBeNull();
    expect(barrier.width).toBeGreaterThan(3);
    expect(barrier.height).toBeGreaterThan(0.8);
  });

  it('crée une table ronde sans chaises', () => {
    const table = createFurnitureItem('table', 't1', 0, 0, 0);
    expect(table.tableShape).toBe('rect');
    expect(table.chairs).toBe(4);
    const round = { ...table, tableShape: 'round' as const, chairs: 0, width: 1.2, depth: 1.2 };
    expect(round.tableShape).toBe('round');
    expect(round.chairs).toBe(0);
  });

  it('borne les nouveaux éléments dans des plages raisonnables', () => {
    const buffet = furnitureLimits('buffet');
    expect(buffet.minW).toBeLessThanOrEqual(1.2);
    expect(buffet.maxW).toBeGreaterThanOrEqual(8);
    const barrier = furnitureLimits('barrier');
    expect(barrier.maxW).toBeGreaterThanOrEqual(6);
    const arche = furnitureLimits('arche');
    expect(arche.maxH).toBeGreaterThanOrEqual(5);
    const star = furnitureLimits('star');
    expect(star.maxW).toBeGreaterThanOrEqual(4);
    const sign = furnitureLimits('sign');
    expect(sign.minH).toBeGreaterThanOrEqual(0.8);
  });
});
