// ─────────────────────────────────────────────────────────────
//  Export PNG du plan 2D : rastérisation de la planche SVG.
// ─────────────────────────────────────────────────────────────

/** Convertit une planche SVG en PNG (blob) via un canvas hors écran. */
export async function svgToPngBlob(svg: string, widthPx = 1754): Promise<Blob> {
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('SVG illisible'));
    img.src = url;
  });
  const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = Math.max(1, Math.round(widthPx * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte canvas indisponible');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG impossible'))), 'image/png');
  });
}
