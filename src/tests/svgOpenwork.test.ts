import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { contoursToShapes, svgNeedsRaster } from '../space/scene/svgOpenwork';

function alphaGrid(w: number, h: number): Uint8Array {
  return new Uint8Array(w * h);
}

function fillRect(alpha: Uint8Array, w: number, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      alpha[y * w + x] = 255;
    }
  }
}

describe('extrusion SVG ajourée : vectorisation du canal alpha', () => {
  it('transforme un cadre (rect plein avec trou) en une forme avec un trou', () => {
    const w = 48;
    const h = 48;
    const alpha = alphaGrid(w, h);
    fillRect(alpha, w, 6, 6, 42, 42);
    // Trou central transparent
    fillRect(alpha, w, 16, 16, 32, 32);
    for (let y = 16; y < 32; y += 1) {
      for (let x = 16; x < 32; x += 1) {
        alpha[y * w + x] = 0;
      }
    }
    const shapes = contoursToShapes(alpha, w, h);
    expect(shapes).toHaveLength(1);
    expect(shapes[0].holes).toHaveLength(1);
    const hole = shapes[0].holes[0];
    const pts = hole.getPoints(1);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    expect(minX).toBeGreaterThan(14);
    expect(maxX).toBeLessThan(34);
    expect(minY).toBeGreaterThan(14);
    expect(maxY).toBeLessThan(34);
    // L'extrusion d'une forme ajourée crée bien une géométrie trouée.
    const geo = new THREE.ExtrudeGeometry(shapes, { depth: 0.2, bevelEnabled: false });
    const pos = geo.getAttribute('position');
    expect(pos.count).toBeGreaterThan(24);
  });

  it('sépare plusieurs îlots en plusieurs formes', () => {
    const w = 60;
    const h = 30;
    const alpha = alphaGrid(w, h);
    fillRect(alpha, w, 4, 4, 16, 26);
    fillRect(alpha, w, 40, 4, 56, 26);
    const shapes = contoursToShapes(alpha, w, h);
    expect(shapes).toHaveLength(2);
    expect(shapes.every((s) => s.holes.length === 0)).toBe(true);
  });

  it('gère un îlot dans un trou (motif ajouré à plusieurs niveaux)', () => {
    const w = 80;
    const h = 80;
    const alpha = alphaGrid(w, h);
    fillRect(alpha, w, 4, 4, 76, 76);
    for (let y = 14; y < 66; y += 1) {
      for (let x = 14; x < 66; x += 1) alpha[y * w + x] = 0;
    }
    fillRect(alpha, w, 32, 32, 48, 48);
    const shapes = contoursToShapes(alpha, w, h);
    expect(shapes).toHaveLength(2);
    const withHole = shapes.find((s) => s.holes.length === 1);
    const island = shapes.find((s) => s.holes.length === 0);
    expect(withHole).toBeTruthy();
    expect(island).toBeTruthy();
  });

  it('détecte les SVG qui ont besoin du rendu raster', () => {
    const simple = '<svg viewBox="0 0 10 10"><path d="M0 0h10v10H0z" fill="#fff"/></svg>';
    expect(svgNeedsRaster(simple)).toBe(false);
    expect(svgNeedsRaster('<svg><defs><pattern id="p"></pattern></defs><rect fill="url(#p)" width="10" height="10"/></svg>')).toBe(true);
    expect(svgNeedsRaster('<svg><defs><clipPath id="c"><rect width="5" height="5"/></clipPath></defs><g clip-path="url(#c)"><path d="M0 0h9v9H0z" fill="#fff"/></g></svg>')).toBe(true);
    expect(svgNeedsRaster('<svg><path d="M0 0h10v10" fill="none" stroke="#fff" stroke-width="1"/></svg>')).toBe(true);
    expect(svgNeedsRaster('<svg><image href="data:image/png;base64,AAAA" width="10" height="10"/></svg>')).toBe(true);
    expect(svgNeedsRaster('<svg><mask id="m"><rect width="5" height="5" fill="#fff"/></mask><rect width="10" height="10" fill="#fff" mask="url(#m)"/></svg>')).toBe(true);
    // Un tracé composé avec des dizaines de sous-chemins (motif expansé en un seul path).
    const compound = `<svg><path fill="#fff" fill-rule="evenodd" d="${Array.from({ length: 40 }, (_, i) => `M${i} 0h2v2h-2z`).join(' ')}"/></svg>`;
    expect(svgNeedsRaster(compound)).toBe(true);
  });
});
