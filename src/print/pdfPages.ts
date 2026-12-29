/**
 * Écriture d'un PDF 1.4 multi-pages (une image JPEG pleine page par page)
 * sans dépendance, pour les exports du studio Print (livret, plan de montage).
 */

export interface PdfImagePage {
  jpeg: Uint8Array;
  width: number;
  height: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

export interface PdfDocMeta {
  title?: string;
  author?: string;
  subject?: string;
}

function pdfString(text: string): Uint8Array {
  const accents: Record<string, number> = {
    'é': 0xe9, 'è': 0xe8, 'ê': 0xea, 'ë': 0xeb, 'à': 0xe0, 'â': 0xe2, 'ä': 0xe4,
    'ç': 0xe7, 'î': 0xee, 'ï': 0xef, 'ô': 0xf4, 'ö': 0xf6, 'ù': 0xf9, 'û': 0xfb,
    'ü': 0xfc, 'É': 0xc9, 'È': 0xc8, 'À': 0xc0, 'Ç': 0xc7, '°': 0xb0, '€': 0x80,
    '’': 0x92, '«': 0xab, '»': 0xbb, '—': 0x97, '–': 0x96, '×': 0xd7, '²': 0xb2
  };
  const bytes: number[] = [0x28];
  for (const ch of text) {
    let code = ch.charCodeAt(0);
    if (accents[ch] !== undefined) code = accents[ch];
    if (code > 0xff) code = 0x3f;
    if (code === 0x28 || code === 0x29 || code === 0x5c) bytes.push(0x5c);
    bytes.push(code);
  }
  bytes.push(0x29);
  return Uint8Array.from(bytes);
}

const latin1 = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

/**
 * Assemble un PDF 1.4 : objets 1 catalogue, 2 pages, 3 info, puis pour chaque
 * page un triplet page / contenu / image (4+3i, 5+3i, 6+3i).
 */
export function buildMultiPagePdf(pages: PdfImagePage[], meta: PdfDocMeta = {}): Uint8Array {
  if (pages.length === 0) throw new Error('PDF sans page');
  const n = pages.length;
  const chunks: Uint8Array[] = [];
  let length = 0;
  const offsets: number[] = [];
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? latin1(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const beginObj = (num: number) => {
    offsets[num] = length;
    push(`${num} 0 obj\n`);
  };

  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');

  const pageObj = (i: number) => 4 + i * 3;
  const contentObj = (i: number) => 5 + i * 3;
  const imageObj = (i: number) => 6 + i * 3;

  beginObj(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  beginObj(2);
  push(`<< /Type /Pages /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] /Count ${n} >>\nendobj\n`);
  beginObj(3);
  push('<< ');
  if (meta.title) {
    push('/Title ');
    push(pdfString(meta.title));
    push('\n');
  }
  if (meta.author) {
    push('/Author ');
    push(pdfString(meta.author));
    push('\n');
  }
  if (meta.subject) {
    push('/Subject ');
    push(pdfString(meta.subject));
    push('\n');
  }
  push('/Producer (Mockz)\n');
  push(`/CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z)\n`);
  push('>>\nendobj\n');

  pages.forEach((page, i) => {
    const pW = page.pageWidthPt.toFixed(2);
    const pH = page.pageHeightPt.toFixed(2);
    const content = `q ${pW} 0 0 ${pH} 0 0 cm /Im0 Do Q`;

    beginObj(pageObj(i));
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pW} ${pH}] /Resources << /XObject << /Im0 ${imageObj(
        i
      )} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${contentObj(i)} 0 R >>\nendobj\n`
    );
    beginObj(contentObj(i));
    push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
    beginObj(imageObj(i));
    push(
      `<< /Type /XObject /Subtype /Image /Width ${Math.round(page.width)} /Height ${Math.round(
        page.height
      )} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${
        page.jpeg.length
      } >>\nstream\n`
    );
    push(page.jpeg);
    push('\nendstream\nendobj\n');
  });

  const size = 4 + n * 3;
  const xrefOffset = length;
  push(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let i = 1; i < size; i += 1) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}
