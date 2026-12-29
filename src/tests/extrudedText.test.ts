import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { getExtrudedTextAssets } from '../space/scene/extrudedText';

describe('texte 3D extrudé', () => {
  it('produit un volume fermé aux dimensions demandées', () => {
    const assets = getExtrudedTextAssets('MARQUE', {
      width: 2,
      height: 0.6,
      color: '#ffc300',
      luminous: true
    });
    expect(assets).not.toBeNull();
    if (!assets) return;
    expect(assets.depth).toBeGreaterThan(0.025);
    expect(assets.geometry.getAttribute('position').count).toBeGreaterThan(100);
    assets.geometry.computeBoundingBox();
    const bb = assets.geometry.boundingBox!;
    const w = bb.max.x - bb.min.x;
    const h = bb.max.y - bb.min.y;
    const d = bb.max.z - bb.min.z;
    expect(w).toBeLessThanOrEqual(2.001);
    expect(h).toBeLessThanOrEqual(0.601);
    expect(w).toBeGreaterThan(1.9);
    expect(h).toBeGreaterThan(0.35);
    // Épaisseur réelle : ce n'est pas un plan.
    expect(d).toBeGreaterThan(0.02);
    expect(d).toBeLessThan(0.2);

    const mat = assets.material as THREE.MeshStandardMaterial;
    expect(mat.emissiveIntensity).toBeGreaterThan(0);
    expect(mat.emissive.getHexString()).not.toBe('000000');
  });

  it('accepte les accents et les caractères absents de la police', () => {
    const assets = getExtrudedTextAssets('ÉVÉNEMENT ÊTRE', {
      width: 3,
      height: 0.4,
      color: '#f4f1ea'
    });
    expect(assets).not.toBeNull();
    if (!assets) return;
    const mat = assets.material as THREE.MeshStandardMaterial;
    expect(mat.emissive.getHex()).toBe(0);
    expect(mat.color.getHexString()).not.toBe('ffc300');
  });

  it('réutilise la même géométrie pour un texte et des dimensions identiques', () => {
    const a = getExtrudedTextAssets('BIENVENUE', {
      width: 2.4,
      height: 0.5,
      color: '#ffc300'
    });
    const b = getExtrudedTextAssets('BIENVENUE', {
      width: 2.4,
      height: 0.5,
      color: '#ffffff'
    });
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    if (a && b) {
      expect(a.geometry).toBe(b.geometry);
      // La couleur ne change pas la géométrie mais change le matériau.
      expect(a.material).not.toBe(b.material);
    }
  });
});
