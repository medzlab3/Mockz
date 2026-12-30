// Détourage alpha automatique : trouve la boîte englobante des pixels opaques
// d'une image (RGBA) puis convertit le recadrage en réglage de visuel.
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export interface AlphaBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Boîte englobante des pixels dont l'alpha dépasse le seuil (null si tout est transparent). */
export function trimAlphaBounds(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  threshold = 8
): AlphaBounds | null {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return null;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const alpha = rgba[(y * width + x) * 4 + 3];
      if (alpha > threshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/**
 * Convertit la boîte utile en cadrage de visuel : zoom et décalage pour que
 * la zone détourée remplisse la face.
 */
export function boundsToVisualFrame(
  bounds: AlphaBounds,
  imageWidth: number,
  imageHeight: number
): { scale: number; offsetX: number; offsetY: number } {
  const iw = Math.max(1, imageWidth);
  const ih = Math.max(1, imageHeight);
  const wFrac = clamp(bounds.width / iw, 0.05, 1);
  const hFrac = clamp(bounds.height / ih, 0.05, 1);
  const scale = Math.round((1 / Math.min(wFrac, hFrac)) * 100) / 100;
  const cx = (bounds.x + bounds.width / 2) / iw - 0.5;
  const cy = (bounds.y + bounds.height / 2) / ih - 0.5;
  const ox = Math.round(clamp(-cx * scale, -0.5, 0.5) * 100) / 100;
  const oy = Math.round(clamp(-cy * scale, -0.5, 0.5) * 100) / 100;
  return {
    scale: clamp(scale, 1, 3),
    offsetX: ox === 0 ? 0 : ox,
    offsetY: oy === 0 ? 0 : oy
  };
}
