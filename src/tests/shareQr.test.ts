import { describe, expect, it } from 'vitest';
import { shareQrDataUrl, shareQrFilename } from '../space/shareQr';

describe('QR code du lien client (phase 6)', () => {
  it('génère une image PNG locale pour une URL', async () => {
    const a = await shareQrDataUrl('https://mockz.test/?app=space&view=client&s=ABCDEFGHIJKLMNOP', 180);
    expect(a.startsWith('data:image/png;base64,')).toBe(true);
    expect(a.length).toBeGreaterThan(400);
    const b = await shareQrDataUrl('https://mockz.test/?app=space&view=client&s=ZZZZZZZZZZZZZZZZ', 180);
    expect(b).not.toBe(a);
  });

  it('nomme le fichier QR proprement', () => {
    expect(shareQrFilename('Stand Élégance · Salon 2027')).toBe('qr-lien-stand-elegance-salon-2027.png');
    expect(shareQrFilename('')).toBe('qr-lien-espace.png');
  });
});
