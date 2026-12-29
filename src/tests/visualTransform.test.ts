import { describe, expect, it } from 'vitest';
import {
  bleedFrame,
  computeVisualDraw,
  hasVisualEdits,
  sanitizeVisualFrame,
  visualFrameKey
} from '../space/visualTransform';

describe('cadrage des visuels (recadrage, zoom, rotation)', () => {
  it('ajuste l’image selon le mode : contenir, couvrir, remplir', () => {
    // Image 200 × 100 dans une face carrée 100 × 100.
    const contain = computeVisualDraw(100, 100, 200, 100, { fit: 'contain' });
    expect(contain).toEqual({ x: 0, y: 25, w: 100, h: 50 });
    const cover = computeVisualDraw(100, 100, 200, 100, { fit: 'cover' });
    expect(cover).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    const fill = computeVisualDraw(100, 100, 200, 100, { fit: 'fill' });
    expect(fill).toEqual({ x: 0, y: 0, w: 100, h: 100 });
    // Image verticale 100 × 200.
    expect(computeVisualDraw(100, 100, 100, 200, { fit: 'contain' })).toEqual({
      x: 25,
      y: 0,
      w: 50,
      h: 100
    });
    expect(computeVisualDraw(100, 100, 100, 200, { fit: 'cover' })).toEqual({
      x: 0,
      y: -50,
      w: 100,
      h: 200
    });
  });

  it('applique le zoom et les décalages de cadrage', () => {
    const zoomed = computeVisualDraw(100, 100, 200, 100, { fit: 'contain', scale: 2 });
    expect(zoomed).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    const shifted = computeVisualDraw(100, 100, 200, 100, {
      fit: 'contain',
      offsetX: 0.25,
      offsetY: -0.5
    });
    expect(shifted.x).toBeCloseTo(25, 5);
    expect(shifted.y).toBeCloseTo(-25, 5);
  });

  it('borne le zoom, les décalages et les modes invalides', () => {
    const f = sanitizeVisualFrame({
      fit: 'nawak' as never,
      scale: 10,
      offsetX: -4,
      offsetY: 3,
      rotation: 12
    });
    expect(f.fit).toBe('contain');
    expect(f.scale).toBe(3);
    expect(f.offsetX).toBe(-0.5);
    expect(f.offsetY).toBe(0.5);
    expect(f.rotation).toBeCloseTo(Math.PI, 6);
    expect(sanitizeVisualFrame({ rotation: Math.PI / 6 }).rotation).toBeCloseTo(Math.PI / 6, 6);
    expect(sanitizeVisualFrame({ scale: 0.01 }).scale).toBe(0.5);
  });

  it('signale les retouches et propose le fond perdu', () => {
    expect(hasVisualEdits({ fit: 'contain' })).toBe(false);
    expect(hasVisualEdits({ fit: 'cover' })).toBe(true);
    expect(hasVisualEdits({ fit: 'contain', scale: 1.2 })).toBe(true);
    expect(hasVisualEdits({ fit: 'contain', offsetX: 0.1 })).toBe(true);
    expect(hasVisualEdits({ fit: 'contain', rotation: 0.2 })).toBe(true);
    const bleed = bleedFrame({ fit: 'contain' });
    expect(bleed.fit).toBe('cover');
    expect(bleed.scale).toBe(1.12);
    expect(visualFrameKey({ fit: 'contain' })).not.toBe(visualFrameKey({ fit: 'contain', rotation: 1 }));
  });
});
