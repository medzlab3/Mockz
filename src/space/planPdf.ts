// ─────────────────────────────────────────────────────────────
//  Fond de plan : import d'un PDF (première page rendue en image)
//  et rotation automatique pour caler A→B à l'horizontale.
// ─────────────────────────────────────────────────────────────

export interface LoadedPlanImage {
  dataUrl: string;
  width: number;
  height: number;
}

/** Angle (radians) à appliquer pour rendre le segment A→B horizontal (vers la droite). */
export function rotationForCalibration(
  a: { x: number; z: number },
  b: { x: number; z: number }
): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  // En plan : x vers la droite, z vers le bas. On ramène l'angle dans ]-π/2, π/2].
  let angle = Math.atan2(dz, dx);
  if (angle > Math.PI / 2) angle -= Math.PI;
  if (angle <= -Math.PI / 2) angle += Math.PI;
  const out = Math.round(-angle * 10000) / 10000;
  return out === 0 ? 0 : out;
}

export function isPdfFile(file: { name?: string; type?: string }): boolean {
  const name = (file.name ?? '').toLowerCase();
  return file.type === 'application/pdf' || name.endsWith('.pdf');
}

/**
 * Rend la première page d'un PDF en image PNG (dataURL) redimensionnée
 * pour rester légère dans le brouillon.
 */
export async function loadPlanPdfFile(file: File, maxSize = 1600): Promise<LoadedPlanImage> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default as string;
  if (pdfjs.GlobalWorkerOptions && !pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  }
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjs.getDocument({ data }).promise;
  const page = await pdf.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(3, maxSize / Math.max(base.width, base.height));
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte canvas indisponible');
  await page.render({ canvasContext: ctx, viewport } as never).promise;
  return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height };
}
