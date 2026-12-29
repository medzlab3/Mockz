import { describe, expect, it } from 'vitest';
import { buildMultiPagePdf, PdfImagePage } from '../print/pdfPages';

function fakeJpeg(marker: number, size = 200): Uint8Array {
  const out = new Uint8Array(size);
  out[0] = 0xff;
  out[1] = 0xd8;
  out[size - 2] = 0xff;
  out[size - 1] = 0xd9;
  out[10] = marker & 0xff;
  return out;
}

function decodeLatin1(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]);
  return s;
}

const page = (i: number): PdfImagePage => ({
  jpeg: fakeJpeg(i, 120 + i),
  width: 800,
  height: 600,
  pageWidthPt: 420,
  pageHeightPt: 297
});

describe('écrivain PDF multi-pages (images JPEG)', () => {
  it('assemble un PDF 1.4 valide avec une page par image', () => {
    const pdf = buildMultiPagePdf([page(1), page(2), page(3)], { title: 'Livret test', author: 'Mockz' });
    const text = decodeLatin1(pdf);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Type /Pages /Kids [4 0 R 7 0 R 10 0 R] /Count 3');
    expect(text).toContain('/MediaBox [0 0 420.00 297.00]');
    expect(text).toContain('/Im0 6 0 R');
    expect(text).toContain('/Im0 9 0 R');
    expect(text).toContain('/Im0 12 0 R');
    expect(text).toContain('/Title (Livret test)');
    expect(text).toContain('/Author (Mockz)');
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
  });

  it('pointe chaque entrée de la table xref vers le bon objet', () => {
    const pdf = buildMultiPagePdf([page(1), page(2)]);
    const text = decodeLatin1(pdf);
    const xrefPos = text.lastIndexOf('\nxref\n') + 1;
    expect(xrefPos).toBeGreaterThan(0);
    const xref = text.slice(xrefPos);
    const count = text.match(/\/Size (\d+)/);
    expect(count?.[1]).toBe('10');
    const all = xref.split('\n');
    expect(all.filter((l) => /^0000000000 65535 f $/.test(l))).toHaveLength(1);
    const lines = all.filter((l) => /^\d{10} 00000 n $/.test(l));
    expect(lines).toHaveLength(9);
    lines.forEach((line, idx) => {
      const offset = parseInt(line.slice(0, 10), 10);
      expect(text.slice(offset, offset + 7)).toBe(`${idx + 1} 0 obj`);
    });
    const startxref = parseInt(text.match(/startxref\n(\d+)/)?.[1] || '0', 10);
    expect(startxref).toBe(xrefPos);
  });

  it('échappe les accents et les parenthèses des métadonnées', () => {
    const pdf = buildMultiPagePdf([page(1)], { title: 'Édition (spéciale) — été', subject: 'Plan' });
    const text = decodeLatin1(pdf);
    expect(text).toContain('/Title (\xc9dition \\(sp\xe9ciale\\)');
    expect(text).toContain('/Subject (Plan)');
  });

  it('refuse un document vide', () => {
    expect(() => buildMultiPagePdf([])).toThrow();
  });
});
