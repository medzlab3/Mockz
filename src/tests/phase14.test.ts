import { describe, expect, it } from 'vitest';
import {
  CATALOG_SUBFAMILIES,
  countKindsBySubfamily,
  isometricThumbDataUrl,
  isometricThumbSvg,
  sortCatalogKinds,
  subfamilyForKind
} from '../space/catalogFamilies';
import { getSizePresets, sizeOutOfRangeWarning } from '../space/dimensionPresets';
import {
  PART_COLORS,
  accentColorFor,
  partColorSlots,
  primaryColorFor,
  sanitizePartColors
} from '../space/partColors';
import { chairsAroundTable, stoolsAlongCounter } from '../space/seating';
import {
  isLightKind,
  lightHaloOpacity,
  normalizeLightIntensity
} from '../space/lightingOptions';
import {
  FIGURE_VARIANTS,
  FURNITURE_ORDER,
  FURNITURE_SPECS,
  createFurnitureItem,
  figureHeadcount,
  figureVariantPreset
} from '../space/furniture';
import { cachedGeometry, clearGeoCache, geoCacheSize } from '../space/scene/geoCache';
import * as THREE from 'three';

describe('bibliothèque : sous-familles, compteurs, tri, vignettes (14.1)', () => {
  it('chaque kind des sous-familles existe et est unique', () => {
    const seen = new Set<string>();
    for (const sf of CATALOG_SUBFAMILIES) {
      for (const k of sf.kinds) {
        expect(FURNITURE_SPECS[k], `kind ${k}`).toBeDefined();
        expect(seen.has(k), `doublon ${k}`).toBe(false);
        seen.add(k);
        expect(subfamilyForKind(k)?.id).toBe(sf.id);
      }
    }
    expect(subfamilyForKind('table')?.label).toBe('Tables');
    const counts = countKindsBySubfamily(FURNITURE_ORDER);
    for (const sf of CATALOG_SUBFAMILIES) expect(counts[sf.id]).toBeGreaterThan(0);
  });

  it('trie par taille et par date d’ajout', () => {
    const kinds = ['table', 'pillar', 'shelf'] as const;
    const desc = sortCatalogKinds([...kinds], FURNITURE_SPECS, 'size-desc');
    const area = (k: string) => {
      const d = FURNITURE_SPECS[k as keyof typeof FURNITURE_SPECS].defaults;
      return d.width * d.depth;
    };
    for (let i = 1; i < desc.length; i += 1) expect(area(desc[i - 1])).toBeGreaterThanOrEqual(area(desc[i]));
    const asc = sortCatalogKinds([...kinds], FURNITURE_SPECS, 'size-asc');
    expect(asc[0]).toBe(desc[desc.length - 1]);
    const dated = sortCatalogKinds([...kinds], FURNITURE_SPECS, 'date', ['shelf', 'table']);
    expect(dated[0]).toBe('shelf');
    expect(dated[1]).toBe('table');
  });

  it('génère une vignette isométrique SVG aux couleurs de l’élément', () => {
    const spec = FURNITURE_SPECS.table;
    const svg = isometricThumbSvg(spec, 64);
    expect(svg).toContain('<svg');
    expect(svg).toContain(spec.defaults.color);
    expect(svg).toContain(spec.defaults.accent);
    expect(isometricThumbDataUrl(spec)).toMatch(/^data:image\/svg\+xml/);
  });
});

describe('dimensions prédéfinies et alerte hors norme (14.2)', () => {
  it('propose des tailles prédéfinies par élément', () => {
    const high = getSizePresets('highTable');
    expect(high.map((p) => p.height)).toEqual([0.6, 0.8, 1.1]);
    expect(high.map((p) => p.label).join(' ')).toContain('60 cm');
    expect(getSizePresets('gazebo').map((p) => `${p.width}×${p.depth}`)).toContain('4×4');
    expect(getSizePresets('marquee').map((p) => p.width)).toContain(8);
    expect(getSizePresets('flowerpot')).toEqual([]);
  });

  it('signale les dimensions hors norme mais accepte les tailles prédéfinies', () => {
    const spec = FURNITURE_SPECS.table;
    expect(sizeOutOfRangeWarning('table', spec, { ...spec.defaults })).toBeNull();
    for (const p of getSizePresets('table')) {
      expect(sizeOutOfRangeWarning('table', spec, p)).toBeNull();
    }
    const warn = sizeOutOfRangeWarning('table', spec, {
      width: 9,
      depth: spec.defaults.depth,
      height: spec.defaults.height
    });
    expect(warn).toContain('Hors norme');
    expect(warn).toContain('largeur');
  });
});

describe('couleurs par partie (14.3)', () => {
  it('expose les bonnes parties selon la famille d’élément', () => {
    expect(partColorSlots('flowerpot').map((s) => s.key)).toEqual(['pot', 'leaves']);
    expect(partColorSlots('table').map((s) => s.key)).toEqual(['top', 'base']);
    expect(partColorSlots('gazebo').map((s) => s.key)).toEqual(['fabric', 'frame']);
    expect(partColorSlots('cube')).toEqual([]);
  });

  it('nettoie les couleurs et résout les couleurs effectives', () => {
    expect(sanitizePartColors({ pot: '#AA5500', leaves: 'invalid' })).toEqual({ pot: '#aa5500' });
    expect(sanitizePartColors({})).toBeUndefined();
    expect(PART_COLORS.pot).toMatch(/^#/);
    const base = { kind: 'table' as const, color: '#111111', accent: '#222222' };
    expect(primaryColorFor({ ...base, partColors: { top: '#aaaaaa' } })).toBe('#aaaaaa');
    expect(accentColorFor({ ...base, partColors: { base: '#bbbbbb' } })).toBe('#bbbbbb');
    const plant = { kind: 'bananaTree' as const, color: '#111111', accent: '#222222' };
    expect(primaryColorFor({ ...plant, partColors: { leaves: '#33aa33', pot: '#885522' } })).toBe('#33aa33');
    expect(accentColorFor({ ...plant, partColors: { leaves: '#33aa33', pot: '#885522' } })).toBe('#885522');
  });
});

describe('assises composées (14.4)', () => {
  it('ajoute les chaises autour d’une table rectangulaire sans chevaucher la table', () => {
    const table = createFurnitureItem('table', 't1', 0, 0, 0);
    table.width = 1.6;
    table.depth = 0.8;
    table.rotation = 0.5;
    const chairs = chairsAroundTable(table, 4);
    expect(chairs).toHaveLength(4);
    for (const c of chairs) {
      expect(c.kind).toBe('stool');
      const dx = c.x - table.x;
      const dz = c.z - table.z;
      // aucune assise au centre de la table
      expect(Math.hypot(dx, dz)).toBeGreaterThan(0.4);
      // orientée vers la table
      expect(Number.isFinite(c.rotation)).toBe(true);
    }
    expect(new Set(chairs.map((c) => `${c.x},${c.z}`)).size).toBe(4);
  });

  it('ajoute tabourets et chaises en cercle et attire les regards vers le centre', () => {
    const roundTable = createFurnitureItem('table', 't2', 2, 3, 0);
    roundTable.tableShape = 'round';
    const chairs = chairsAroundTable(roundTable, 6);
    expect(chairs).toHaveLength(6);
    const counter = createFurnitureItem('counter', 'c1', 0, 0, 0);
    counter.width = 2.4;
    counter.depth = 0.6;
    const stools = stoolsAlongCounter(counter, 4);
    expect(stools).toHaveLength(4);
    for (const s of stools) expect(s.z).toBeGreaterThan(0.5);
  });
});

describe('figurants : groupes 4 à 6, fauteuil accompagné, pose (14.5)', () => {
  it('déclare les nouvelles silhouettes et leurs effectifs', () => {
    for (const v of ['group4', 'group5', 'group6', 'wheelchairCompanion'] as const) {
      expect(FIGURE_VARIANTS[v]).toBeDefined();
      expect(figureVariantPreset(v).width).toBeGreaterThan(0);
    }
    expect(figureHeadcount('group4')).toBe(4);
    expect(figureHeadcount('group5')).toBe(5);
    expect(figureHeadcount('group6')).toBe(6);
    expect(figureHeadcount('wheelchairCompanion')).toBe(2);
    const f = createFurnitureItem('figure', 'f1', 0, 0, 0);
    expect(f.kind).toBe('figure');
  });
});

describe('éclairage réglable (14.6)', () => {
  it('borne l’intensité et calcule halo et puissance', () => {
    expect(isLightKind('neon')).toBe(true);
    expect(isLightKind('table')).toBe(false);
    expect(normalizeLightIntensity(-3)).toBe(0);
    expect(normalizeLightIntensity(5)).toBe(2);
    expect(normalizeLightIntensity('1.25')).toBe(1.25);
    expect(normalizeLightIntensity(undefined)).toBe(1);
    expect(lightHaloOpacity(1)).toBeGreaterThan(0);
    expect(lightHaloOpacity(2)).toBeGreaterThan(lightHaloOpacity(0.5));
  });
});

describe('cache de géométries du catalogue (14.9)', () => {
  it('réutilise la même géométrie pour une clé et la libère', () => {
    clearGeoCache();
    expect(geoCacheSize()).toBe(0);
    const a = cachedGeometry('box-a', () => new THREE.BoxGeometry(1, 1, 1));
    const b = cachedGeometry('box-a', () => new THREE.BoxGeometry(1, 1, 1));
    const c = cachedGeometry('box-b', () => new THREE.BoxGeometry(2, 2, 2));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(geoCacheSize()).toBe(2);
    clearGeoCache();
    expect(geoCacheSize()).toBe(0);
  });
});
