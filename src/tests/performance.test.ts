import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildLiteFigure,
  FIGURE_LOD_HIDDEN_DISTANCE,
  FIGURE_LOD_LITE_DISTANCE,
  figureLodLevelFor,
  makeFigureLod
} from '../space/scene/lod';
import {
  normalizeQuality,
  qualitySettings,
  readQuality,
  saveQuality
} from '../space/performance';
import {
  applyTheme,
  normalizeTheme,
  readTheme,
  saveTheme,
  themeLabel
} from '../utils/theme';

describe('LOD des figurants (7.1b)', () => {
  it('choisit complet, allégé ou masqué selon la distance', () => {
    expect(figureLodLevelFor(0)).toBe('full');
    expect(figureLodLevelFor(FIGURE_LOD_LITE_DISTANCE - 0.1)).toBe('full');
    expect(figureLodLevelFor(FIGURE_LOD_LITE_DISTANCE)).toBe('lite');
    expect(figureLodLevelFor(FIGURE_LOD_HIDDEN_DISTANCE - 0.1)).toBe('lite');
    expect(figureLodLevelFor(FIGURE_LOD_HIDDEN_DISTANCE)).toBe('hidden');
  });

  it('construit un THREE.LOD à trois niveaux', () => {
    const full = new THREE.Group();
    full.userData.entity = { type: 'furniture', id: 'f1' };
    const lite = new THREE.Group();
    const lod = makeFigureLod(full, lite);
    expect(lod.levels).toHaveLength(3);
    expect(lod.levels.map((l) => l.distance)).toEqual([
      0,
      FIGURE_LOD_LITE_DISTANCE,
      FIGURE_LOD_HIDDEN_DISTANCE
    ]);
    expect(lod.userData.entity).toEqual({ type: 'furniture', id: 'f1' });
  });

  it('dessine une silhouette allégée de quatre maillages', () => {
    const mats = new Map<string, THREE.Material>();
    const lite = buildLiteFigure({
      mat: (color, rough = 0.8) => {
        const key = `${color}:${rough}`;
        const hit = mats.get(key);
        if (hit) return hit;
        const m = new THREE.MeshStandardMaterial({ color });
        mats.set(key, m);
        return m;
      },
      width: 0.55,
      height: 1.72,
      color: '#b9895a',
      accent: '#2b241d'
    });
    let meshes = 0;
    lite.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) meshes += 1;
    });
    expect(meshes).toBe(4);
    expect(mats.size).toBeLessThanOrEqual(3);
    // La silhouette doit rester à l'échelle humaine (hauteur ≈ 1,72 m, pas 40 ×).
    lite.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(lite);
    const height = box.max.y - box.min.y;
    expect(height).toBeGreaterThan(1.55);
    expect(height).toBeLessThan(1.95);
  });
});

describe('mode économie (7.4)', () => {
  it('réduit la résolution et simplifie les ombres', () => {
    const std = qualitySettings('standard');
    expect(std).toMatchObject({ pixelRatioCap: 2, shadowType: 'soft' });
    const eco = qualitySettings('eco');
    expect(eco).toMatchObject({ pixelRatioCap: 1, shadowType: 'basic', label: 'Éco' });
    expect(normalizeQuality('autre')).toBe('standard');
    expect(normalizeQuality('eco')).toBe('eco');
  });

  it('mémorise le mode choisi', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v);
      }
    };
    expect(readQuality(storage)).toBe('standard');
    saveQuality('eco', storage);
    expect(readQuality(storage)).toBe('eco');
  });
});

describe('thème clair / sombre (7.5)', () => {
  it('normalise, mémorise et applique le thème', () => {
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('nuit')).toBe('dark');
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v);
      }
    };
    expect(readTheme(storage)).toBe('dark');
    saveTheme('light', storage);
    expect(readTheme(storage)).toBe('light');
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyTheme('light', root);
    expect(root.dataset.theme).toBe('light');
    expect(themeLabel('dark')).toContain('thème clair');
    expect(themeLabel('light')).toContain('thème sombre');
  });
});
