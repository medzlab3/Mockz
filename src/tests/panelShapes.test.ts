import { describe, expect, it } from 'vitest';
import {
  PANEL_SHAPE_LABELS,
  PANEL_SHAPE_ORDER,
  panelProfile,
  panelProfileExtent,
  panelSurfaceAt
} from '../space/geometry/panelShapes';
import { clampPlacement, entranceCarpetPlacement } from '../space/geometry/placement';
import { resolveVenue } from '../space/geometry/room';
import {
  createFurnitureItem,
  FURNITURE_SPECS,
  furnitureLimits,
  pillarFaceBrands
} from '../space/furniture';
import { VenueSpec } from '../space/types';

const rectVenue = (over: Partial<VenueSpec> = {}): VenueSpec => ({
  shape: 'rect',
  area: 24,
  aspect: 1.5,
  wallHeight: 2.6,
  doors: [
    {
      wall: 's',
      offset: 0.5,
      width: 1.2,
      height: 2.1,
      design: 'frame',
      color: '#ffc300',
      sign: '',
      textColor: '#17130c',
      signAssetId: null,
      svgAssetId: null,
      svgHeight: 2.6
    }
  ],
  floor: 'concrete',
  walls: 'white',
  hiddenWalls: [],
  ...over
});

describe('profils de panneaux (zigzag, courbe, vague, plié)', () => {
  it('propose 5 formes dont le droit', () => {
    expect(PANEL_SHAPE_ORDER).toEqual(['flat', 'zigzag', 'curve', 'wave', 'fold']);
    expect(PANEL_SHAPE_ORDER.every((s) => !!PANEL_SHAPE_LABELS[s])).toBe(true);
  });

  it('reste droit et jointif aux extrémités pour toutes les formes', () => {
    for (const shape of PANEL_SHAPE_ORDER) {
      const pts = panelProfile(shape, 1.4);
      expect(pts[0].x).toBeCloseTo(-0.7, 6);
      expect(pts[pts.length - 1].x).toBeCloseTo(0.7, 6);
      expect(pts[0].z).toBeCloseTo(0, 6);
      expect(pts[pts.length - 1].z).toBeCloseTo(0, 6);
    }
  });

  it('le profil droit est plat, les autres ont un relief', () => {
    expect(panelProfileExtent('flat', 1.4)).toEqual({ minZ: 0, maxZ: 0 });
    for (const shape of ['zigzag', 'curve', 'wave', 'fold'] as const) {
      const ext = panelProfileExtent(shape, 1.4);
      expect(Math.max(Math.abs(ext.minZ), Math.abs(ext.maxZ))).toBeGreaterThan(0.05);
    }
  });

  it('zigzag alterne les plis de part et d’autre du plan', () => {
    const pts = panelProfile('zigzag', 1.4);
    expect(pts.length).toBeGreaterThanOrEqual(5);
    const signs = new Set(
      pts.slice(1, -1).map((p) => (p.z > 0 ? 1 : p.z < 0 ? -1 : 0))
    );
    expect(signs.has(1)).toBe(true);
    expect(signs.has(-1)).toBe(true);
  });

  it('vague produit plusieurs oscillations', () => {
    const pts = panelProfile('wave', 1.4);
    const signs = pts
      .map((p) => (p.z > 1e-6 ? 1 : p.z < -1e-6 ? -1 : 0))
      .filter((s) => s !== 0);
    let changes = 0;
    for (let i = 1; i < signs.length; i += 1) {
      if (signs[i] !== signs[i - 1]) changes += 1;
    }
    expect(signs).toContain(1);
    expect(signs).toContain(-1);
    expect(changes).toBeGreaterThanOrEqual(1);
  });

  it('nombre de zigzags / courbes / vagues / plis et force paramétrables', () => {
    // Zigzag : 6 zigzags = 6 sommets intermédiaires alternés + 2 extrémités.
    const zig = panelProfile('zigzag', 2, 6, 1);
    expect(zig).toHaveLength(8);
    expect(zig[0].z).toBeCloseTo(0, 6);
    expect(zig[zig.length - 1].z).toBeCloseTo(0, 6);
    expect(zig.slice(1, -1).filter((p) => p.z > 0)).toHaveLength(3);
    expect(zig.slice(1, -1).filter((p) => p.z < 0)).toHaveLength(3);

    // Vagues : 3 vagues produisent plus d’oscillations qu’une seule.
    const oneWave = panelProfile('wave', 2, 1, 1);
    const threeWaves = panelProfile('wave', 2, 3, 1);
    const changes = (pts: Array<{ z: number }>) => {
      const signs = pts
        .map((p) => (p.z > 1e-6 ? 1 : p.z < -1e-6 ? -1 : 0))
        .filter((s) => s !== 0);
      let count = 0;
      for (let i = 1; i < signs.length; i += 1) if (signs[i] !== signs[i - 1]) count += 1;
      return count;
    };
    expect(changes(threeWaves)).toBeGreaterThan(changes(oneWave));
    expect(threeWaves[0].z).toBeCloseTo(0, 6);
    expect(threeWaves[threeWaves.length - 1].z).toBeCloseTo(0, 6);

    // Courbes : 3 courbes, extrémités au plan.
    const curves = panelProfile('curve', 2, 3, 1);
    expect(curves[0].z).toBeCloseTo(0, 6);
    expect(curves[curves.length - 1].z).toBeCloseTo(0, 6);
    expect(Math.max(...curves.map((p) => Math.abs(p.z)))).toBeGreaterThan(0.05);

    // Plis : 3 plis = 3 sommets.
    const folds = panelProfile('fold', 2, 3, 1);
    expect(folds.filter((p) => p.z > 0.01)).toHaveLength(3);

    // Force : doubler la force double le débord maximal.
    const normal = panelProfileExtent('wave', 2, 2, 1);
    const strong = panelProfileExtent('wave', 2, 2, 2);
    expect(strong.maxZ).toBeCloseTo(normal.maxZ * 2, 5);
    expect(panelProfileExtent('zigzag', 2, 4, 0).maxZ).toBe(0);
  });

  it('surfaceAt situe le centre d’un panneau droit et sa normale', () => {
    const s = panelSurfaceAt('flat', 1.2, 0.5);
    expect(s.x).toBeCloseTo(0, 6);
    expect(s.z).toBeCloseTo(0, 6);
    expect(s.angle).toBeCloseTo(0, 6);
    expect(s.nx).toBeCloseTo(0, 6);
    expect(s.nz).toBeCloseTo(1, 6);
    // Le sommet d'un pli est bien déporté hors du plan
    const fold = panelSurfaceAt('fold', 1.2, 0.5);
    expect(fold.z).toBeGreaterThan(0.05);
    // Les extrémités restent dans le plan
    expect(panelSurfaceAt('zigzag', 1.2, 0).z).toBeCloseTo(0, 6);
    expect(panelSurfaceAt('zigzag', 1.2, 1).z).toBeCloseTo(0, 6);
  });
});

describe('placement libre et tapis d’entrée', () => {
  it('clampPlacement autorise l’extérieur de l’enceinte dans une couronne', () => {
    const rv = resolveVenue(rectVenue());
    const inside = clampPlacement(rv, 1, 1);
    expect(inside.x).toBe(1);
    // Juste dehors (2 m derrière le mur sud) : autorisé
    const outside = clampPlacement(rv, 0, rv.depth / 2 + 2);
    expect(outside.z).toBeCloseTo(rv.depth / 2 + 2, 3);
    // Très loin : borné à la couronne d'extension
    const far = clampPlacement(rv, 999, 999);
    expect(far.x).toBeCloseTo(rv.width / 2 + 12, 3);
    expect(far.z).toBeCloseTo(rv.depth / 2 + 12, 3);
  });

  it('le tapis démarre au seuil de la porte sud et pointe vers l’intérieur', () => {
    const venue = rectVenue();
    const rv = resolveVenue(venue);
    const spot = entranceCarpetPlacement(venue, 3, 1.6);
    // Porte sud : centre x = 0, mur à z = +depth/2 ; tapis vers -z
    expect(spot.x).toBeCloseTo(0, 2);
    expect(spot.z).toBeLessThan(rv.depth / 2);
    expect(spot.z).toBeCloseTo(rv.depth / 2 - 1.5 - 0.04, 2);
    expect(spot.rotation).toBeCloseTo(Math.PI, 4);
    // L'axe local +Z du tapis (sin r, cos r) pointe vers -Z (intérieur)
    expect(Math.sin(spot.rotation)).toBeCloseTo(0, 4);
    expect(Math.cos(spot.rotation)).toBeCloseTo(-1, 4);
  });

  it('place le tapis à l’entrée d’un cercle vers le centre', () => {
    const venue = rectVenue({ shape: 'circle', area: 80 });
    const rv = resolveVenue(venue);
    const spot = entranceCarpetPlacement(venue, 2.5, 1.4);
    const dist = Math.hypot(spot.x, spot.z);
    expect(dist).toBeLessThan(rv.radius);
    // Direction intérieure = -position normalisée ; l'axe local +Z doit la suivre
    const inwardX = -spot.x / Math.max(1e-6, dist);
    const inwardZ = -spot.z / Math.max(1e-6, dist);
    expect(Math.sin(spot.rotation) * inwardX + Math.cos(spot.rotation) * inwardZ).toBeGreaterThan(
      0.999
    );
  });
});

describe('nouveaux éléments : pilier cube, tapis, barrière cordes, balançoire', () => {
  it('déclare les nouveaux types avec leurs valeurs par défaut', () => {
    for (const k of ['pillar', 'carpet', 'stanchion', 'swing'] as const) {
      expect(FURNITURE_SPECS[k]).toBeTruthy();
    }
    const pillar = createFurnitureItem('pillar', 'p1');
    expect(pillar.height).toBeGreaterThan(1.5);
    expect(pillar.brandMode).toBe('none');
    expect(pillar.brandText).toMatch(/[A-Z]/);
    const cube = createFurnitureItem('cube', 'c1');
    expect(cube.brandMode).toBe('none');
    const stanchion = createFurnitureItem('stanchion', 's1');
    expect(stanchion.posts).toBe(4);
    expect(FURNITURE_SPECS.stanchion.defaults.accent.toLowerCase()).toBe('#c0392b');
    const carpet = createFurnitureItem('carpet', 't1');
    expect(carpet.depth).toBeGreaterThan(1);
    const paillote = createFurnitureItem('paillote', 'pa1');
    expect(paillote.pailloteShape).toBe('round');
    const kakemono = createFurnitureItem('kakemono', 'km1');
    expect(kakemono.decorAssetId).toBeNull();
    const banner = createFurnitureItem('banner', 'bn1');
    expect(banner.decorAssetId).toBeNull();
    const garland = createFurnitureItem('garland', 'gl1');
    expect(garland.decorStyle).toBe('lights');
    const swing = createFurnitureItem('swing', 'sw1');
    expect(swing.width).toBeGreaterThanOrEqual(2);
  });

  it('barrière : hauteur réglable dès 0,3 m', () => {
    expect(furnitureLimits('stanchion').minH).toBe(0.3);
  });

  it('pilier : 4 faces latérales normalisées et indépendantes', () => {
    const pillar = createFurnitureItem('pillar', 'p2');
    const faces = pillarFaceBrands(pillar);
    expect(faces).toHaveLength(4);
    expect(faces.every((f) => f.mode === 'none')).toBe(true);

    // Ancien pilier avec marquage global : converti sur les 4 faces latérales
    const legacy = { ...pillar, brandMode: 'letter' as const, brandText: 'z' };
    delete (legacy as { faceBrands?: unknown }).faceBrands;
    const legacyFaces = pillarFaceBrands(legacy);
    expect(legacyFaces.map((f) => `${f.mode}:${f.text}`)).toEqual([
      'letter:Z',
      'letter:Z',
      'letter:Z',
      'letter:Z'
    ]);

    // Faces indépendantes : chacune sa lettre, son logo ou aucun marquage
    const custom = {
      ...pillar,
      faceBrands: [
        { mode: 'letter' as const, text: 'M', assetId: null },
        { mode: 'logo' as const, text: 'A', assetId: 'asset-logo' },
        { mode: 'none' as const, text: 'X', assetId: null },
        { mode: 'letter' as const, text: 'Z', assetId: null }
      ]
    };
    const merged = pillarFaceBrands(custom);
    expect(merged.map((f) => f.mode)).toEqual(['letter', 'logo', 'none', 'letter']);
    expect(merged[1].assetId).toBe('asset-logo');
    expect(merged.map((f) => f.text)).toEqual(['M', 'A', 'X', 'Z']);
  });
});
