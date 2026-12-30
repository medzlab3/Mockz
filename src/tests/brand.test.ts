import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BRAND,
  applyBrandToList,
  applyBrandToItem,
  brandNewFurniture,
  countBranded,
  sanitizeBrand
} from '../space/brand';
import { createFurnitureItem } from '../space/furniture';
import { createDefaultSpaceProject } from '../space/types';

describe('charte de marque', () => {
  it('nettoie une palette et complète les couleurs invalides', () => {
    expect(sanitizeBrand(null)).toEqual(DEFAULT_BRAND);
    const clean = sanitizeBrand({
      colors: ['#FFC300', 'pas une couleur', '#123456', '#abcdef'],
      applyToNew: true
    });
    expect(clean.colors).toEqual(['#ffc300', DEFAULT_BRAND.colors[1], '#123456', '#abcdef']);
    expect(clean.applyToNew).toBe(true);
    expect(sanitizeBrand({ colors: ['#000000'], applyToNew: 'oui' })).toEqual({
      colors: ['#000000', DEFAULT_BRAND.colors[1], DEFAULT_BRAND.colors[2], DEFAULT_BRAND.colors[3]],
      applyToNew: false,
      logoDataUrl: null,
      fonts: { heading: 'Inter, sans-serif', body: 'Inter, sans-serif' }
    });
  });

  it('applique la palette à un meuble ou à une liste', () => {
    const brand = sanitizeBrand({ colors: ['#123456', '#654321', '#ffffff', '#000000'], applyToNew: true });
    const table = createFurnitureItem('table', 't1', 0, 0, 0);
    const branded = applyBrandToItem(table, brand);
    expect(branded.color).toBe('#123456');
    expect(branded.accent).toBe('#654321');
    expect(branded.id).toBe('t1');
    expect(table.color).not.toBe('#123456');
    const list = applyBrandToList([createFurnitureItem('bench', 'b1', 0, 0, 0)], brand);
    expect(list[0].color).toBe('#123456');
    expect(countBranded([branded, list[0], table], brand)).toBe(2);
  });

  it('teinte les nouveaux éléments seulement si l’option est active', () => {
    const project = createDefaultSpaceProject('b1');
    const item = createFurnitureItem('stage', 's1', 0, 0, 0);
    expect(brandNewFurniture(project, item)).toBe(item);
    project.brand = {
      colors: ['#101010', '#202020', '#303030', '#404040'],
      applyToNew: true
    };
    const applied = brandNewFurniture(project, item);
    expect(applied.color).toBe('#101010');
    expect(applied.accent).toBe('#202020');
  });
});
