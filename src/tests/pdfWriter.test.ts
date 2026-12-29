import { describe, expect, it } from 'vitest';
import { buildImagePdf } from '../space/pdfWriter';

const latin1 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return s;
};

describe('écriture PDF (image JPEG pleine page)', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const pdf = buildImagePdf({
    jpeg,
    imgWidth: 3508,
    imgHeight: 2480,
    title: 'Plan é 1',
    author: 'Client Test'
  });
  const raw = latin1(pdf);

  it('écrit un en-tête, une image DCT et une table xref valide', () => {
    expect(raw.startsWith('%PDF-1.4')).toBe(true);
    expect(raw).toContain('/Subtype /Image');
    expect(raw).toContain('/Filter /DCTDecode');
    expect(raw).toContain('/Width 3508');
    expect(raw).toContain('/Height 2480');
    expect(raw).toContain(`/Length ${jpeg.length}`);
    expect(raw).toContain('/MediaBox [0 0 841.89 595.28]');
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('pointe chaque entrée de la table xref sur son objet', () => {
    const sx = Number(raw.match(/startxref\n(\d+)/)?.[1]);
    expect(raw.slice(sx, sx + 4)).toBe('xref');
    const lines = raw.slice(sx).split('\n');
    expect(lines[0]).toBe('xref');
    expect(lines[1]).toBe('0 7');
    for (let i = 1; i <= 6; i += 1) {
      const entry = lines[1 + i + 1];
      expect(entry).toHaveLength(19);
      expect(entry.endsWith(' n ')).toBe(true);
      const offset = Number(entry.slice(0, 10));
      expect(raw.slice(offset, offset + 7)).toBe(`${i} 0 obj`);
    }
  });

  it('encode les métadonnées en latin1 échappé', () => {
    const idx = raw.indexOf('/Title (');
    expect(idx).toBeGreaterThan(0);
    const bytes = Array.from(raw.slice(idx + 8, idx + 16)).map((c) => c.charCodeAt(0));
    // P l a n   é(0xE9)   ' ' 1  )
    expect(bytes).toEqual([0x50, 0x6c, 0x61, 0x6e, 0x20, 0xe9, 0x20, 0x31]);
    expect(raw).toContain('/Author (Client Test)');
    expect(raw).toMatch(/\/CreationDate \(D:\d{14}Z\)/);
  });

  it('respecte une taille de page et une marge personnalisées', () => {
    const p = latin1(buildImagePdf({ jpeg, imgWidth: 10, imgHeight: 10, pageWidthPt: 500, pageHeightPt: 400, marginPt: 20 }));
    expect(p).toContain('/MediaBox [0 0 500.00 400.00]');
    expect(p).toContain('q 460.00 0 0 360.00 20.00 20.00 cm /Im0 Do Q');
  });
});
