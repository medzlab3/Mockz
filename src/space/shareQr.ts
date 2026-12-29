// QR code du lien client (généré localement, aucune requête réseau).
import * as QRCode from 'qrcode';

export async function shareQrDataUrl(url: string, size = 220): Promise<string> {
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: size,
    color: { dark: '#1b1814ff', light: '#ffffffff' }
  });
}

export function shareQrFilename(projectName: string): string {
  const slug = projectName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `qr-lien-${slug || 'espace'}.png`;
}
