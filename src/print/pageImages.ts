import { PageImage, PageSlot } from '../types';

export const MAX_PAGE_IMAGES = 4;
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;
export const OFFSET_LIMIT = 0.5;
export const ROTATION_MIN = -180;
export const ROTATION_MAX = 180;
export const BRIGHTNESS_MIN = 0.5;
export const BRIGHTNESS_MAX = 1.5;
export const CONTRAST_MIN = 0.5;
export const CONTRAST_MAX = 1.5;
export const SATURATION_MIN = 0;
export const SATURATION_MAX = 2;
/** Espace entre deux cadres d'images, en fraction de la page. */
export const IMAGE_GUTTER = 0.02;

export interface ImageSlot {
  x: number;
  y: number;
  w: number;
  h: number;
}

let imageSeq = 0;
export function makePageImageId(): string {
  imageSeq += 1;
  return `img-${Date.now().toString(36)}-${imageSeq.toString(36)}`;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function defaultPageImage(url: string, id: string = makePageImageId()): PageImage {
  return {
    id,
    url,
    fit: 'cover',
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
    rotation: 0,
    brightness: 1,
    contrast: 1,
    saturation: 1
  };
}

export function sanitizePageImage(raw: unknown, fallbackUrl = ''): PageImage {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const url = typeof r.url === 'string' && r.url ? r.url : fallbackUrl;
  return {
    id: typeof r.id === 'string' && r.id ? r.id : makePageImageId(),
    url,
    fit: r.fit === 'contain' ? 'contain' : 'cover',
    zoom: round2(clamp(Number.isFinite(Number(r.zoom)) ? Number(r.zoom) : 1, ZOOM_MIN, ZOOM_MAX)),
    offsetX: round3(
      clamp(Number.isFinite(Number(r.offsetX)) ? Number(r.offsetX) : 0, -OFFSET_LIMIT, OFFSET_LIMIT)
    ),
    offsetY: round3(
      clamp(Number.isFinite(Number(r.offsetY)) ? Number(r.offsetY) : 0, -OFFSET_LIMIT, OFFSET_LIMIT)
    ),
    rotation: Math.round(
      clamp(
        Number.isFinite(Number(r.rotation)) ? Number(r.rotation) : 0,
        ROTATION_MIN,
        ROTATION_MAX
      )
    ),
    brightness: round2(
      clamp(
        Number.isFinite(Number(r.brightness)) ? Number(r.brightness) : 1,
        BRIGHTNESS_MIN,
        BRIGHTNESS_MAX
      )
    ),
    contrast: round2(
      clamp(Number.isFinite(Number(r.contrast)) ? Number(r.contrast) : 1, CONTRAST_MIN, CONTRAST_MAX)
    ),
    saturation: round2(
      clamp(
        Number.isFinite(Number(r.saturation)) ? Number(r.saturation) : 1,
        SATURATION_MIN,
        SATURATION_MAX
      )
    )
  };
}

/**
 * Visuels d'une page : liste `images` si présente, sinon le visuel simple
 * `imageUrl` (sauf page à modèle, dont `imageUrl` est le fond du modèle).
 */
export function normalizePageImages(
  page: Pick<PageSlot, 'images' | 'imageUrl' | 'template'>
): PageImage[] {
  if (Array.isArray(page.images) && page.images.length > 0) {
    return page.images
      .map((im) => sanitizePageImage(im))
      .filter((im) => im.url)
      .slice(0, MAX_PAGE_IMAGES);
  }
  if (page.template) return [];
  return page.imageUrl ? [defaultPageImage(page.imageUrl)] : [];
}

/**
 * Réécrit une page avec sa liste de visuels. `imageUrl` reste le visuel de
 * référence : le visuel du modèle de page s'il existe, sinon la première image.
 */
export function withPageImages(page: PageSlot, images: PageImage[]): PageSlot {
  const list = images
    .map((im) => sanitizePageImage(im))
    .filter((im) => im.url)
    .slice(0, MAX_PAGE_IMAGES);
  return {
    ...page,
    images: list.length > 0 ? list : undefined,
    imageUrl: page.template ? page.imageUrl : list[0]?.url ?? null
  };
}

/** Vrai si la page doit être composée (plusieurs visuels ou retouches). */
export function pageHasCompose(page: Pick<PageSlot, 'images'>): boolean {
  return Array.isArray(page.images) && page.images.length > 0;
}

export function pageImageHasEdits(img: PageImage): boolean {
  return (
    img.fit !== 'cover' ||
    img.zoom !== 1 ||
    img.offsetX !== 0 ||
    img.offsetY !== 0 ||
    img.rotation !== 0 ||
    img.brightness !== 1 ||
    img.contrast !== 1 ||
    img.saturation !== 1
  );
}

export function addPageImage(page: PageSlot, url: string): PageSlot {
  const list = normalizePageImages(page);
  if (!url || list.length >= MAX_PAGE_IMAGES) return page;
  return withPageImages(page, [...list, defaultPageImage(url)]);
}

export function removePageImage(page: PageSlot, id: string): PageSlot {
  const list = normalizePageImages(page).filter((im) => im.id !== id);
  return withPageImages(page, list);
}

export function updatePageImage(page: PageSlot, id: string, patch: Partial<PageImage>): PageSlot {
  const list = normalizePageImages(page).map((im) =>
    im.id === id ? sanitizePageImage({ ...im, ...patch, id: im.id }) : im
  );
  return withPageImages(page, list);
}

export function movePageImage(page: PageSlot, id: string, direction: -1 | 1): PageSlot {
  const list = normalizePageImages(page);
  const idx = list.findIndex((im) => im.id === id);
  const target = idx + direction;
  if (idx < 0 || target < 0 || target >= list.length) return page;
  const next = [...list];
  [next[idx], next[target]] = [next[target], next[idx]];
  return withPageImages(page, next);
}

/** Découpe de la page en cadres (coordonnées 0..1) selon le nombre d'images. */
export function imageSlots(count: number): ImageSlot[] {
  const n = Math.max(1, Math.min(MAX_PAGE_IMAGES, Math.round(count)));
  const g = IMAGE_GUTTER;
  if (n === 1) return [{ x: 0, y: 0, w: 1, h: 1 }];
  const halfW = (1 - g) / 2;
  const halfH = (1 - g) / 2;
  if (n === 2) {
    return [
      { x: 0, y: 0, w: halfW, h: 1 },
      { x: halfW + g, y: 0, w: halfW, h: 1 }
    ];
  }
  if (n === 3) {
    return [
      { x: 0, y: 0, w: halfW, h: 1 },
      { x: halfW + g, y: 0, w: halfW, h: halfH },
      { x: halfW + g, y: halfH + g, w: halfW, h: halfH }
    ];
  }
  return [
    { x: 0, y: 0, w: halfW, h: halfH },
    { x: halfW + g, y: 0, w: halfW, h: halfH },
    { x: 0, y: halfH + g, w: halfW, h: halfH },
    { x: halfW + g, y: halfH + g, w: halfW, h: halfH }
  ];
}

export interface DrawRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Rectangle dans lequel dessiner l'image dans son cadre : remplir (cover) ou
 * ajuster (contain), zoom, puis décalage de cadrage.
 */
export function computeImageDraw(
  slotW: number,
  slotH: number,
  imgW: number,
  imgH: number,
  img: Pick<PageImage, 'fit' | 'zoom' | 'offsetX' | 'offsetY'>
): DrawRect {
  const iw = Math.max(1, imgW);
  const ih = Math.max(1, imgH);
  const iar = iw / ih;
  const sar = slotW / Math.max(1, slotH);
  let dw: number;
  let dh: number;
  if (img.fit === 'contain') {
    if (iar > sar) {
      dw = slotW;
      dh = slotW / iar;
    } else {
      dh = slotH;
      dw = slotH * iar;
    }
  } else {
    if (iar > sar) {
      dh = slotH;
      dw = slotH * iar;
    } else {
      dw = slotW;
      dh = slotW / iar;
    }
  }
  const zoom = clamp(img.zoom, ZOOM_MIN, ZOOM_MAX);
  dw *= zoom;
  dh *= zoom;
  return {
    x: (slotW - dw) / 2 + img.offsetX * slotW,
    y: (slotH - dh) / 2 + img.offsetY * slotH,
    w: dw,
    h: dh
  };
}

/**
 * Point focal (0..1) estimé sur une grille de luminance : cellule la plus
 * contrastée par rapport à ses voisines, avec une légère préférence centrale.
 */
export function focusFromLuminance(
  luminance: number[],
  cols: number,
  rows: number
): { x: number; y: number } {
  if (cols < 1 || rows < 1 || luminance.length < cols * rows) return { x: 0.5, y: 0.5 };
  const at = (cx: number, cy: number) => {
    const x = Math.min(cols - 1, Math.max(0, cx));
    const y = Math.min(rows - 1, Math.max(0, cy));
    return luminance[y * cols + x] ?? 0;
  };
  let best = -1;
  let bx = (cols - 1) / 2;
  let by = (rows - 1) / 2;
  const cx0 = (cols - 1) / 2;
  const cy0 = (rows - 1) / 2;
  const maxDist = Math.max(1, Math.hypot(cx0, cy0));
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const v = at(x, y);
      const energy =
        Math.abs(v - at(x - 1, y)) +
        Math.abs(v - at(x + 1, y)) +
        Math.abs(v - at(x, y - 1)) +
        Math.abs(v - at(x, y + 1));
      const centerBias = 1 - 0.6 * (Math.hypot(x - cx0, y - cy0) / maxDist);
      // Le très léger bonus central départage les grilles uniformes.
      const score = energy * centerBias + centerBias * 1e-6;
      if (score > best) {
        best = score;
        bx = x;
        by = y;
      }
    }
  }
  return {
    x: round3((bx + 0.5) / cols),
    y: round3((by + 0.5) / rows)
  };
}

/** Décalages qui recentrent le point focal dans le cadre. */
export function focusOffsets(
  img: Pick<PageImage, 'zoom'>,
  slotW: number,
  slotH: number,
  imgW: number,
  imgH: number,
  focus: { x: number; y: number }
): { offsetX: number; offsetY: number } {
  const base = computeImageDraw(slotW, slotH, imgW, imgH, {
    fit: 'cover',
    zoom: img.zoom,
    offsetX: 0,
    offsetY: 0
  });
  return {
    offsetX: round3(
      clamp((0.5 - focus.x) * (base.w / Math.max(1, slotW)), -OFFSET_LIMIT, OFFSET_LIMIT)
    ),
    offsetY: round3(
      clamp((0.5 - focus.y) * (base.h / Math.max(1, slotH)), -OFFSET_LIMIT, OFFSET_LIMIT)
    )
  };
}

/** Filtre canvas/CSS correspondant aux réglages colorimétriques. */
export function imageFilterCss(img: Pick<PageImage, 'brightness' | 'contrast' | 'saturation'>): string {
  const parts: string[] = [];
  if (img.brightness !== 1) parts.push(`brightness(${img.brightness})`);
  if (img.contrast !== 1) parts.push(`contrast(${img.contrast})`);
  if (img.saturation !== 1) parts.push(`saturate(${img.saturation})`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}
