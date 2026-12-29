import * as THREE from 'three';
import { computeVisualDraw, visualFrameKey } from '../visualTransform';

// ─────────────────────────────────────────────────────────────
//  Textures des panneaux & enseignes — cache partagé, alpha préservé
// ─────────────────────────────────────────────────────────────

const imageCache = new Map<string, HTMLImageElement>();
const loadingPromises = new Map<string, Promise<HTMLImageElement | null>>();
const panelTexCache = new Map<string, THREE.CanvasTexture>();
const signTexCache = new Map<string, THREE.CanvasTexture>();

export function getCachedImage(assetId: string): HTMLImageElement | undefined {
  return imageCache.get(assetId);
}

/** Précharge les images des assets (dataURL) et résout quand tout est prêt. */
export function ensureImagesLoaded(assets: Record<string, string>): Promise<void> {
  const tasks: Array<Promise<unknown>> = [];
  for (const [id, url] of Object.entries(assets)) {
    if (imageCache.has(id)) continue;
    let p = loadingPromises.get(id);
    if (!p) {
      p = new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.onload = () => {
          imageCache.set(id, img);
          loadingPromises.delete(id);
          resolve(img);
        };
        img.onerror = () => {
          loadingPromises.delete(id);
          resolve(null);
        };
        img.src = url;
      });
      loadingPromises.set(id, p);
    }
    tasks.push(p);
  }
  return Promise.all(tasks).then(() => undefined);
}

export interface PanelTextureRequest {
  assetId: string;
  panelWidth: number;
  panelHeight: number;
  fit: 'contain' | 'cover' | 'fill';
  /** substrate = impression sur support opaque ; cutout = découpe alpha */
  alphaMode: 'substrate' | 'cutout';
  baseColor: string;
  /** Cadrage : zoom, décalages (fraction de la face) et rotation (radians). */
  scale?: number;
  offsetX?: number;
  offsetY?: number;
  rotation?: number;
}

/**
 * Bake le visuel d'un panneau au format exact du panneau.
 * - substrate : fond opaque couleur support, l'alpha du visuel laisse voir le support.
 * - cutout : fond transparent, l'alpha réel est conservé (on voit le mur à travers).
 * Retourne null tant que l'image n'est pas chargée.
 */
export function getPanelFrontTexture(req: PanelTextureRequest): THREE.CanvasTexture | null {
  const img = imageCache.get(req.assetId);
  if (!img) return null;

  const key = `${req.assetId}|${req.panelWidth.toFixed(2)}|${req.panelHeight.toFixed(2)}|${req.alphaMode}|${req.baseColor}|${visualFrameKey(req)}`;
  const cached = panelTexCache.get(key);
  if (cached) return cached;

  const maxSide = 1024;
  const ar = req.panelWidth / Math.max(0.01, req.panelHeight);
  let cw: number;
  let ch: number;
  if (ar >= 1) {
    cw = maxSide;
    ch = Math.max(64, Math.round(maxSide / ar));
  } else {
    ch = maxSide;
    cw = Math.max(64, Math.round(maxSide * ar));
  }

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (req.alphaMode === 'substrate') {
    ctx.fillStyle = req.baseColor;
    ctx.fillRect(0, 0, cw, ch);
  }

  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const box = computeVisualDraw(cw, ch, iw, ih, req);
  const rotation = req.rotation ?? 0;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (rotation) {
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(rotation);
    ctx.drawImage(img, box.x - cw / 2, box.y - ch / 2, box.w, box.h);
    ctx.restore();
  } else {
    ctx.drawImage(img, box.x, box.y, box.w, box.h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  if (panelTexCache.size > 90) {
    const firstKey = panelTexCache.keys().next().value;
    if (firstKey) {
      panelTexCache.get(firstKey)?.dispose();
      panelTexCache.delete(firstKey);
    }
  }
  panelTexCache.set(key, tex);
  return tex;
}

function hexLuminance(hex: string): number {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Bandeau d'enseigne : texte centré, couleur de texte choisie (ou contraste auto). */
export function getSignTexture(
  text: string,
  bgColor: string,
  textColor?: string
): THREE.CanvasTexture {
  const clean = text.trim().toUpperCase().slice(0, 42);
  const explicit = textColor && HEX_RE.test(textColor) ? textColor : '';
  const key = `${clean}|${bgColor}|${explicit}`;
  const cached = signTexCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  const textColorFinal = explicit
    ? explicit
    : hexLuminance(bgColor) > 0.6
      ? '#17130c'
      : '#fffdf6';

  if (clean) {
    let fontSize = 150;
    const family = '"Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (let i = 0; i < 12; i++) {
      ctx.font = `900 ${fontSize}px ${family}`;
      const w = ctx.measureText(clean).width;
      if (w <= W * 0.88) break;
      fontSize = Math.floor(fontSize * Math.min(0.94, (W * 0.86) / w));
    }
    ctx.font = `900 ${fontSize}px ${family}`;

    const light = hexLuminance(bgColor) > 0.6;
    ctx.fillStyle = light ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
    ctx.fillText(clean, W / 2 + 2, H / 2 + 4);
    ctx.fillStyle = textColorFinal;
    ctx.fillText(clean, W / 2, H / 2 + 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  if (signTexCache.size > 40) {
    const firstKey = signTexCache.keys().next().value;
    if (firstKey) {
      signTexCache.get(firstKey)?.dispose();
      signTexCache.delete(firstKey);
    }
  }
  signTexCache.set(key, tex);
  return tex;
}

// ── Lettrage lumineux (texte sur fond transparent) ───────────

const luminousTexCache = new Map<string, THREE.CanvasTexture>();

/** Texte lumineux sur fond transparent, pour enseignes et lettrages 3D. */
export function getLuminousTextTexture(text: string, color = '#ffc300'): THREE.CanvasTexture {
  const clean = (text.trim() || 'MARQUE').toUpperCase().slice(0, 32);
  const key = `${clean}|${color}`;
  const cached = luminousTexCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  const family = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  let fontSize = 172;
  for (let i = 0; i < 12; i++) {
    ctx.font = `900 ${fontSize}px ${family}`;
    const w = ctx.measureText(clean).width;
    if (w <= W * 0.9) break;
    fontSize = Math.floor(fontSize * Math.min(0.94, (W * 0.88) / w));
  }
  ctx.font = `900 ${fontSize}px ${family}`;

  // Halo lumineux
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 38;
  ctx.fillStyle = color;
  ctx.fillText(clean, W / 2, H / 2);
  ctx.shadowBlur = 18;
  ctx.fillText(clean, W / 2, H / 2);
  ctx.restore();

  // Cœur clair du lettrage
  ctx.save();
  ctx.fillStyle = '#fff7dd';
  ctx.globalAlpha = 0.72;
  ctx.fillText(clean, W / 2, H / 2);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  if (luminousTexCache.size > 30) {
    const firstKey = luminousTexCache.keys().next().value;
    if (firstKey) {
      luminousTexCache.get(firstKey)?.dispose();
      luminousTexCache.delete(firstKey);
    }
  }
  luminousTexCache.set(key, tex);
  return tex;
}

// ── Enseigne logo (image/SVG) sur bandeau coloré ────────────

const logoTexCache = new Map<string, THREE.CanvasTexture>();

/** Bandeau avec un logo/image contenu sur la couleur de marque (alpha préservé). */
export function getLogoSignTexture(assetId: string, bgColor: string): THREE.CanvasTexture | null {
  const img = imageCache.get(assetId);
  if (!img) return null;
  const key = `logo|${assetId}|${bgColor}`;
  const cached = logoTexCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const iar = iw / ih;
  const maxW = W * 0.78;
  const maxH = H * 0.76;
  let dw = maxW;
  let dh = dw / iar;
  if (dh > maxH) {
    dh = maxH;
    dw = dh * iar;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  if (logoTexCache.size > 40) {
    const firstKey = logoTexCache.keys().next().value;
    if (firstKey) {
      logoTexCache.get(firstKey)?.dispose();
      logoTexCache.delete(firstKey);
    }
  }
  logoTexCache.set(key, tex);
  return tex;
}

// ── Numéros des panneaux (badge or sur fond sombre) ─────────

const numberTexCache = new Map<number, THREE.CanvasTexture>();

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const cubeBrandCache = new Map<string, THREE.CanvasTexture>();

export interface CubeBrandRequest {
  mode: 'letter' | 'logo';
  text?: string;
  assetId?: string | null;
  /** Couleur de fond du cube */
  baseColor: string;
  /** Couleur de la lettre */
  color: string;
  /** Rapport largeur/hauteur de la face (défaut 1) pour ne pas déformer la marque. */
  aspect?: number;
}

/**
 * Marquage d'un cube / pilier appliqué sur toutes ses faces :
 * - letter : lettre(s) centrée(s) sur fond couleur du cube ;
 * - logo : image de la bibliothèque centrée (contain) sur fond couleur du cube.
 * Retourne null tant que l'image du logo n'est pas chargée.
 */
export function getCubeBrandTexture(req: CubeBrandRequest): THREE.CanvasTexture | null {
  const letter = (req.text ?? '').trim().toUpperCase().slice(0, 6) || 'M';
  const assetId = req.mode === 'logo' ? req.assetId ?? '' : '';
  const img = req.mode === 'logo' ? (assetId ? imageCache.get(assetId) : undefined) : undefined;
  if (req.mode === 'logo' && !img) return null;

  const aspect = Math.max(0.2, Math.min(6, req.aspect ?? 1));
  const key = `${req.mode}|${letter}|${assetId}|${req.baseColor}|${req.color}|${aspect.toFixed(2)}`;
  const cached = cubeBrandCache.get(key);
  if (cached) return cached;

  const maxSide = 512;
  const W = aspect >= 1 ? maxSide : Math.max(64, Math.round(maxSide * aspect));
  const H = aspect >= 1 ? Math.max(64, Math.round(maxSide / aspect)) : maxSide;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(req.baseColor) ? req.baseColor : '#ffc300';
  ctx.fillRect(0, 0, W, H);

  // Fin liseré couleur accent pour asseoir la marque sur chaque face
  ctx.strokeStyle = /^#[0-9a-fA-F]{6}$/.test(req.color) ? req.color : '#17130c';
  ctx.lineWidth = Math.max(4, Math.min(W, H) * 0.025);
  ctx.globalAlpha = 0.35;
  const inset = Math.max(6, Math.min(W, H) * 0.035);
  ctx.strokeRect(inset, inset, W - inset * 2, H - inset * 2);
  ctx.globalAlpha = 1;

  if (req.mode === 'letter') {
    const family = '"Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillStyle = /^#[0-9a-fA-F]{6}$/.test(req.color) ? req.color : '#17130c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let fontSize = Math.round(Math.min(W, H) * 0.72);
    const maxW = W * 0.78;
    const maxH = H * 0.72;
    for (let i = 0; i < 14; i++) {
      ctx.font = `900 ${fontSize}px ${family}`;
      const w = ctx.measureText(letter).width;
      const scale = Math.min(1, maxW / Math.max(1, w), maxH / Math.max(1, fontSize));
      if (scale >= 0.999) break;
      fontSize = Math.max(12, Math.floor(fontSize * Math.min(0.96, scale)));
    }
    ctx.font = `900 ${fontSize}px ${family}`;
    ctx.fillText(letter, W / 2, H / 2 + Math.min(W, H) * 0.03);
  } else if (img) {
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const box = Math.min(W, H) * 0.72;
    const scale = Math.min(box / Math.max(1, iw), box / Math.max(1, ih));
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  if (cubeBrandCache.size > 60) {
    const firstKey = cubeBrandCache.keys().next().value;
    if (firstKey) {
      cubeBrandCache.get(firstKey)?.dispose();
      cubeBrandCache.delete(firstKey);
    }
  }
  cubeBrandCache.set(key, tex);
  return tex;
}

/** Badge numéroté (1, 2, 3…) affiché sur les faces des panneaux dans l'éditeur. */
export function getPanelNumberTexture(n: number): THREE.CanvasTexture {
  const cached = numberTexCache.get(n);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const pad = 8;
    roundRectPath(ctx, pad, pad, size - pad * 2, size - pad * 2, 58);
    ctx.fillStyle = 'rgba(18, 14, 8, 0.88)';
    ctx.fill();
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#ffc300';
    ctx.stroke();
    const label = String(n);
    ctx.fillStyle = '#ffc300';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const fontPx = label.length >= 3 ? 88 : label.length === 2 ? 112 : 140;
    ctx.font = `800 ${fontPx}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(label, size / 2, size / 2 + 6);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  if (numberTexCache.size > 160) {
    const firstKey = numberTexCache.keys().next().value;
    if (firstKey !== undefined) {
      numberTexCache.get(firstKey)?.dispose();
      numberTexCache.delete(firstKey);
    }
  }
  numberTexCache.set(n, tex);
  return tex;
}

// ── Épingles de commentaires (numérotées) ──────────────────

const pinTexCache = new Map<string, THREE.CanvasTexture>();

export function getCommentPinTexture(
  number: number,
  resolved: boolean,
  active: boolean
): THREE.CanvasTexture {
  const key = `${number}|${resolved ? 1 : 0}|${active ? 1 : 0}`;
  const cached = pinTexCache.get(key);
  if (cached) return cached;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2;
    const cy = size / 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fillStyle = resolved ? '#4b4437' : active ? '#fff3c9' : '#ffc300';
    ctx.fill();
    ctx.lineWidth = active ? 12 : 8;
    ctx.strokeStyle = active ? '#ffc300' : '#17130c';
    ctx.stroke();
    const label = String(number);
    ctx.fillStyle = resolved ? '#cfc6b4' : '#17130c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 ${label.length >= 3 ? 42 : label.length === 2 ? 56 : 68}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.fillText(label, cx, cy + 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  pinTexCache.set(key, tex);
  return tex;
}

export function clearPanelTextureCache(): void {
  panelTexCache.forEach((t) => t.dispose());
  panelTexCache.clear();
}
