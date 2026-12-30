// Filigrane discret apposé sur les exports d'image de l'offre gratuite.
function loadLogo(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    } catch {
      resolve(null);
    }
  });
}

export type WatermarkRole = 'guest' | 'reader' | 'editor';

/** Texte de filigrane recommandé selon le rôle du lien. */
export function watermarkTextForRole(role: WatermarkRole | undefined, base: string): string {
  const name = (base || 'Mockz').trim();
  if (role === 'reader') return `${name} · Lecture seule`;
  if (role === 'editor') return `${name} · Copie éditable`;
  return name;
}

export async function addDiscreetWatermark(
  dataUrl: string,
  text: string,
  opts: { logoDataUrl?: string | null } = {}
): Promise<string> {
  const logo = opts.logoDataUrl ? await loadLogo(opts.logoDataUrl) : null;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.width;
          canvas.height = img.height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0);
          if (logo) {
            const logoSz = Math.max(42, Math.round(Math.min(img.width, img.height) * 0.08));
            ctx.save();
            ctx.globalAlpha = 0.08;
            for (let y = -logoSz; y < img.height + logoSz; y += logoSz * 2.4) {
              for (let x = -logoSz; x < img.width + logoSz; x += logoSz * 2.4) {
                ctx.drawImage(logo, x + ((y / logoSz) % 2 ? logoSz : 0), y, logoSz, logoSz);
              }
            }
            ctx.restore();
          }
          const pad = Math.max(14, Math.round(img.width * 0.018));
          const size = Math.max(14, Math.round(Math.min(img.width, img.height) * 0.024));
          ctx.font = `600 ${size}px -apple-system, "Segoe UI", Helvetica, sans-serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          ctx.fillStyle = 'rgba(10, 8, 4, 0.35)';
          ctx.fillText(text, img.width - pad + 1, img.height - pad + 1);
          ctx.fillStyle = 'rgba(255, 253, 247, 0.78)';
          ctx.fillText(text, img.width - pad, img.height - pad);
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    } catch {
      resolve(dataUrl);
    }
  });
}
