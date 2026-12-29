// Filigrane discret apposé sur les exports d'image de l'offre gratuite.
export async function addDiscreetWatermark(dataUrl: string, text: string): Promise<string> {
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
