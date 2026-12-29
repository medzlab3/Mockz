import { describe, expect, it } from 'vitest';
import { CATALOG_LIMITS, CATALOG_ORDER, CATALOG_SPECS } from '../space/catalogSpecs';
import {
  createFurnitureItem,
  FIGURE_VARIANTS,
  figureHeadcount,
  figureVariantPreset,
  FURNITURE_ORDER,
  FURNITURE_SPECS,
  furnitureLimits,
  isRoleFigureVariant,
  ROLE_FIGURE_VARIANTS
} from '../space/furniture';
import { FURNITURE_SHORT_LABELS, furnitureShortLabel } from '../space/furnitureLabels';
import { KIND_SEARCH_KEYWORDS, searchFurnitureKinds } from '../space/furnitureSearch';

describe('catalogue étendu (phase 5)', () => {
  it('couvre les 74 nouveaux éléments dans l’ordre, les specs, les mots-clés et les libellés', () => {
    expect(CATALOG_ORDER).toHaveLength(74);
    expect(FURNITURE_ORDER).toHaveLength(109);
    const seen = new Set<string>();
    for (const kind of CATALOG_ORDER) {
      expect(seen.has(kind)).toBe(false);
      seen.add(kind);
      expect(CATALOG_SPECS[kind].kind).toBe(kind);
      expect(CATALOG_SPECS[kind].label.length).toBeGreaterThan(2);
      expect(CATALOG_SPECS[kind].hint.length).toBeGreaterThan(10);
      expect(KIND_SEARCH_KEYWORDS[kind].length).toBeGreaterThan(3);
      expect(FURNITURE_SHORT_LABELS[kind]).toBeTruthy();
      expect(FURNITURE_ORDER).toContain(kind);
      expect(FURNITURE_SPECS[kind].label).toBe(CATALOG_SPECS[kind].label);
      expect(furnitureShortLabel({ kind })).toBe(FURNITURE_SHORT_LABELS[kind]);
    }
  });

  it('répartit les nouveautés par famille', () => {
    const groups = new Set(CATALOG_ORDER.map((k) => CATALOG_SPECS[k].group));
    expect([...groups].sort()).toEqual(['circulation', 'decor', 'mobilier', 'scene']);
    expect(CATALOG_SPECS.sofa.group).toBe('mobilier');
    expect(CATALOG_SPECS.barCounter.group).toBe('mobilier');
    expect(CATALOG_SPECS.truss.group).toBe('scene');
    expect(CATALOG_SPECS.photobooth.group).toBe('scene');
    expect(CATALOG_SPECS.decking.group).toBe('circulation');
    expect(CATALOG_SPECS.roadSign.group).toBe('circulation');
    expect(CATALOG_SPECS.bananaTree.group).toBe('decor');
    expect(CATALOG_SPECS.neon.group).toBe('decor');
  });

  it('crée chaque élément avec des dimensions valides et des couleurs hexadécimales', () => {
    for (const kind of CATALOG_ORDER) {
      const item = createFurnitureItem(kind, `id-${kind}`);
      expect(item.kind).toBe(kind);
      expect(item.width).toBeGreaterThan(0);
      expect(item.depth).toBeGreaterThan(0);
      expect(item.height).toBeGreaterThan(0);
      expect(item.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(item.x).toBe(0);
      expect(item.z).toBe(0);
      expect(item.rotation).toBe(0);
    }
  });

  it('encadre les tailles de chaque nouveauté et garde les valeurs par défaut dans les bornes', () => {
    for (const kind of CATALOG_ORDER) {
      const lim = furnitureLimits(kind);
      const spec = CATALOG_LIMITS[kind];
      expect(lim).toEqual(spec);
      expect(lim.minW).toBeLessThanOrEqual(lim.maxW);
      expect(lim.minD).toBeLessThanOrEqual(lim.maxD);
      expect(lim.minH).toBeLessThanOrEqual(lim.maxH);
      const { width, depth, height } = CATALOG_SPECS[kind].defaults;
      expect(width).toBeGreaterThanOrEqual(lim.minW);
      expect(width).toBeLessThanOrEqual(lim.maxW);
      expect(depth).toBeGreaterThanOrEqual(lim.minD);
      expect(depth).toBeLessThanOrEqual(lim.maxD);
      expect(height).toBeGreaterThanOrEqual(lim.minH);
      expect(height).toBeLessThanOrEqual(lim.maxH);
    }
  });

  it('initialise les options des variantes (estrade ronde, comptoir courbe, gazon, kakémono, néon)', () => {
    expect(createFurnitureItem('stage', 's').stageShape).toBe('rect');
    expect(createFurnitureItem('counter', 'c').counterShape).toBe('rect');
    expect(createFurnitureItem('grass', 'g').grassBorder).toBe(false);
    const k = createFurnitureItem('kakemono', 'k');
    expect(k.kakemonoDouble).toBe(false);
    expect(k.decorAssetId).toBeNull();
    expect(createFurnitureItem('neon', 'n').brandText).toBe('OUVERT');
    expect(createFurnitureItem('carpet', 't').decorAssetId).toBeNull();
  });

  it('propose douze rôles de figurants en plus des quatre silhouettes de base', () => {
    expect(ROLE_FIGURE_VARIANTS).toHaveLength(12);
    for (const role of ROLE_FIGURE_VARIANTS) {
      expect(isRoleFigureVariant(role)).toBe(true);
      expect(FIGURE_VARIANTS[role].label.length).toBeGreaterThan(2);
      const preset = figureVariantPreset(role);
      expect(preset.height).toBeGreaterThan(0.8);
      expect(preset.width).toBeGreaterThan(0.3);
    }
    expect(isRoleFigureVariant('woman')).toBe(false);
    expect(FIGURE_VARIANTS.girl.height).toBeLessThan(FIGURE_VARIANTS.woman.height);
    expect(FIGURE_VARIANTS.stroller.height).toBeLessThan(1.2);
    expect(FIGURE_VARIANTS.couple.width).toBeGreaterThan(FIGURE_VARIANTS.woman.width);
    expect(FIGURE_VARIANTS.group.width).toBeGreaterThan(FIGURE_VARIANTS.couple.width);
  });

  it('compte les personnes selon la silhouette (couple 2, groupe 3, poussette 0)', () => {
    expect(figureHeadcount('woman')).toBe(1);
    expect(figureHeadcount('bartender')).toBe(1);
    expect(figureHeadcount('couple')).toBe(2);
    expect(figureHeadcount('group')).toBe(3);
    expect(figureHeadcount('stroller')).toBe(0);
    expect(figureHeadcount(undefined)).toBe(1);
  });

  it('retrouve les nouveautés par synonymes dans la recherche', () => {
    expect(searchFurnitureKinds('barbe a papa')).toContain('candyFloss');
    expect(searchFurnitureKinds('jenga')).toContain('jenga');
    expect(searchFurnitureKinds('gravier')).toContain('gravel');
    expect(searchFurnitureKinds('tireuse')).toContain('beerTower');
    expect(searchFurnitureKinds('mur vegetal')).toContain('greenWall');
    expect(searchFurnitureKinds('chapiteau')).toContain('marquee');
    expect(searchFurnitureKinds('roue de la chance')).toContain('prizeWheel');
    expect(searchFurnitureKinds('tapis imprimable')).toContain('carpet');
    expect(searchFurnitureKinds('serveur')).toContain('figure');
    expect(searchFurnitureKinds('poussette')).toContain('figure');
    expect(searchFurnitureKinds('arche ronde')).toContain('arche');
    expect(searchFurnitureKinds('cloture')).not.toContain('head' as never);
  });
});
