import { describe, expect, it } from 'vitest';
import {
  MAX_PAGE_IMAGES,
  addPageImage,
  computeImageDraw,
  defaultPageImage,
  focusFromLuminance,
  focusOffsets,
  imageFilterCss,
  imageSlots,
  movePageImage,
  normalizePageImages,
  pageHasCompose,
  pageImageHasEdits,
  removePageImage,
  sanitizePageImage,
  updatePageImage,
  withPageImages
} from '../print/pageImages';
import { PageSlot } from '../types';

function page(extra: Partial<PageSlot> = {}): PageSlot {
  return {
    index: 1,
    label: '1ère de Couverture',
    sublabel: 'Feuille 1 • Recto',
    imageUrl: null,
    side: 'cover-front',
    ...extra
  };
}

describe('visuels multiples par page et réglages', () => {
  it('assainit un visuel et borne tous les réglages', () => {
    const im = sanitizePageImage(
      {
        id: 'a',
        url: 'data:image/png;base64,xx',
        fit: 'contain',
        zoom: 9,
        offsetX: -3,
        offsetY: 2,
        rotation: 400,
        brightness: 0.1,
        contrast: 3,
        saturation: -1
      },
      ''
    );
    expect(im.fit).toBe('contain');
    expect(im.zoom).toBe(3);
    expect(im.offsetX).toBe(-0.5);
    expect(im.offsetY).toBe(0.5);
    expect(im.rotation).toBe(180);
    expect(im.brightness).toBe(0.5);
    expect(im.contrast).toBe(1.5);
    expect(im.saturation).toBe(0);
    const def = sanitizePageImage(null, 'data:x');
    expect(def.url).toBe('data:x');
    expect(def.fit).toBe('cover');
    expect(def.zoom).toBe(1);
  });

  it('relit le visuel simple comme une liste d’une image', () => {
    const p = page({ imageUrl: 'data:image/png;base64,AA' });
    const list = normalizePageImages(p);
    expect(list).toHaveLength(1);
    expect(list[0].url).toBe('data:image/png;base64,AA');
    expect(pageHasCompose(p)).toBe(false);
    expect(pageHasCompose(page())).toBe(false);
  });

  it('ajoute, modifie, déplace et retire des visuels (max 4)', () => {
    let p = page({ imageUrl: 'data:a' });
    p = addPageImage(p, 'data:b');
    expect(p.images).toHaveLength(2);
    expect(p.imageUrl).toBe('data:a');
    expect(pageHasCompose(p)).toBe(true);

    const secondId = p.images![1].id;
    p = updatePageImage(p, secondId, { zoom: 1.6, fit: 'contain', saturation: 1.4 });
    expect(p.images![1].zoom).toBe(1.6);
    expect(p.images![1].fit).toBe('contain');
    expect(p.images![1].saturation).toBe(1.4);

    p = movePageImage(p, secondId, -1);
    expect(p.images![0].id).toBe(secondId);
    expect(p.imageUrl).toBe('data:b');
    expect(movePageImage(p, secondId, -1)).toBe(p);

    p = addPageImage(p, 'data:c');
    p = addPageImage(p, 'data:d');
    p = addPageImage(p, 'data:e');
    expect(p.images).toHaveLength(MAX_PAGE_IMAGES);

    p = removePageImage(p, secondId);
    expect(p.images).toHaveLength(3);
    while (p.images && p.images.length > 0) {
      p = removePageImage(p, p.images[0].id);
    }
    expect(p.images).toBeUndefined();
    expect(p.imageUrl).toBeNull();
  });

  it('garde le visuel du modèle comme référence quand la page a un modèle', () => {
    const base = page({
      imageUrl: 'data:image/svg+xml,template',
      template: {
        layoutId: 'cover',
        values: {
          title: 'Titre',
          subtitle: '',
          body: '',
          footer: '',
          accent: '#ffc300',
          tone: 'dark'
        }
      }
    });
    let p = addPageImage(base, 'data:photo1');
    expect(p.imageUrl).toBe('data:image/svg+xml,template');
    expect(p.images).toHaveLength(1);
    p = removePageImage(p, p.images![0].id);
    expect(p.images).toBeUndefined();
    expect(p.imageUrl).toBe('data:image/svg+xml,template');
  });

  it('découpe la page en cadres selon le nombre d’images', () => {
    expect(imageSlots(1)).toEqual([{ x: 0, y: 0, w: 1, h: 1 }]);
    const two = imageSlots(2);
    expect(two).toHaveLength(2);
    expect(two[0].w).toBeCloseTo(0.49, 5);
    expect(two[1].x).toBeCloseTo(0.51, 5);
    const three = imageSlots(3);
    expect(three).toHaveLength(3);
    expect(three[0].h).toBe(1);
    expect(three[2].y).toBeCloseTo(0.51, 5);
    const four = imageSlots(4);
    expect(four).toHaveLength(4);
    expect(four[3].x).toBeCloseTo(0.51, 5);
    expect(four[3].y).toBeCloseTo(0.51, 5);
    expect(imageSlots(9)).toHaveLength(4);
  });

  it('calcule le rectangle de dessin : remplir, ajuster, zoom, décalage', () => {
    const cover = computeImageDraw(100, 100, 200, 100, {
      fit: 'cover',
      zoom: 1,
      offsetX: 0,
      offsetY: 0
    });
    expect(cover).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    const contain = computeImageDraw(100, 100, 200, 100, {
      fit: 'contain',
      zoom: 1,
      offsetX: 0,
      offsetY: 0
    });
    expect(contain).toEqual({ x: 0, y: 25, w: 100, h: 50 });
    const zoomed = computeImageDraw(100, 100, 200, 100, {
      fit: 'cover',
      zoom: 2,
      offsetX: 0.25,
      offsetY: -0.5
    });
    expect(zoomed.w).toBe(400);
    expect(zoomed.x).toBeCloseTo(-125, 5);
    expect(zoomed.y).toBeCloseTo(-100, 5);
  });

  it('estime un point focal et recentre l’image dessus', () => {
    // Grille 3 × 3 uniforme : le biais central choisit le centre.
    expect(focusFromLuminance(Array(9).fill(0.5), 3, 3)).toEqual({ x: 0.5, y: 0.5 });
    // Contraste fort en bas à droite.
    const grid = Array(9).fill(0);
    grid[8] = 1;
    grid[4] = 0.1;
    const focus = focusFromLuminance(grid, 3, 3);
    expect(focus.x).toBeGreaterThan(0.6);
    expect(focus.y).toBeGreaterThan(0.6);
    // Image 2:1 dans un cadre carré : le point focal à gauche se recentre.
    const off = focusOffsets({ zoom: 1 }, 100, 100, 200, 100, { x: 0, y: 0.5 });
    expect(off.offsetX).toBe(0.5);
    expect(off.offsetY).toBe(0);
    expect(focusOffsets({ zoom: 1 }, 100, 100, 200, 100, { x: 0.5, y: 0.5 }).offsetX).toBe(0);
  });

  it('signale les retouches et produit le filtre colorimétrique', () => {
    const base = defaultPageImage('data:x');
    expect(pageImageHasEdits(base)).toBe(false);
    expect(pageImageHasEdits({ ...base, zoom: 1.2 })).toBe(true);
    expect(pageImageHasEdits({ ...base, saturation: 0.5 })).toBe(true);
    expect(imageFilterCss(base)).toBe('none');
    expect(
      imageFilterCss({ brightness: 1.1, contrast: 0.9, saturation: 1.5 })
    ).toBe('brightness(1.1) contrast(0.9) saturate(1.5)');
    const custom = withPageImages(page(), [base]);
    expect(custom.imageUrl).toBe('data:x');
  });
});
