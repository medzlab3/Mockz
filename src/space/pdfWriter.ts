/**
 * Écriture d'un PDF minimal (une page, une image JPEG pleine page) sans
 * dépendance : structure PDF 1.4 classique avec table xref exacte.
 */

export interface ImagePdfOptions {
  /** Octets JPEG (commençant par FF D8). */
  jpeg: Uint8Array;
  imgWidth: number;
  imgHeight: number;
  /** Dimensions de page en points (défaut : A4 paysage). */
  pageWidthPt?: number;
  pageHeightPt?: number;
  title?: string;
  author?: string;
  /** Marge en points autour de l'image (défaut 0). */
  marginPt?: number;
}

const A4_LANDSCAPE_W = 841.89;
const A4_LANDSCAPE_H = 595.28;

/** Encode une chaîne PDF (latin1, échappée pour les littéraux). */
function pdfString(text: string): Uint8Array {
  const accents: Record<string, number> = {
    'é': 0xe9,
    'è': 0xe8,
    'ê': 0xea,
    'ë': 0xeb,
    'à': 0xe0,
    'â': 0xe2,
    'ä': 0xe4,
    'ç': 0xe7,
    'î': 0xee,
    'ï': 0xef,
    'ô': 0xf4,
    'ö': 0xf6,
    'ù': 0xf9,
    'û': 0xfb,
    'ü': 0xfc,
    'É': 0xc9,
    'È': 0xc8,
    'À': 0xc0,
    'Ç': 0xc7,
    '°': 0xb0,
    '€': 0x80,
    '’': 0x92,
    '«': 0xab,
    '»': 0xbb,
    '—': 0x97,
    '–': 0x96,
    '×': 0xd7,
    '²': 0xb2
  };
  const bytes: number[] = [0x28]; // (
  for (const ch of text) {
    let code = ch.charCodeAt(0);
    if (accents[ch] !== undefined) code = accents[ch];
    if (code > 0xff) code = 0x3f; // ?
    if (code === 0x28 || code === 0x29 || code === 0x5c) bytes.push(0x5c);
    bytes.push(code);
  }
  bytes.push(0x29); // )
  return Uint8Array.from(bytes);
}

const latin1 = (s: string): Uint8Array => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

/** Assemble un PDF 1.4 à partir de l'image JPEG et des métadonnées. */
export function buildImagePdf(opts: ImagePdfOptions): Uint8Array {
  const pageW = opts.pageWidthPt ?? A4_LANDSCAPE_W;
  const pageH = opts.pageHeightPt ?? A4_LANDSCAPE_H;
  const margin = opts.marginPt ?? 0;
  const drawW = pageW - margin * 2;
  const drawH = pageH - margin * 2;
  const content = `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${margin.toFixed(2)} ${margin.toFixed(2)} cm /Im0 Do Q`;

  const chunks: Uint8Array[] = [];
  let length = 0;
  const offsets: number[] = [];
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? latin1(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const beginObj = (n: number) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
  };

  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  beginObj(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  beginObj(2);
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  beginObj(3);
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /XObject << /Im0 5 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 4 0 R >>\nendobj\n`
  );
  beginObj(4);
  push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);
  beginObj(5);
  push(
    `<< /Type /XObject /Subtype /Image /Width ${Math.round(opts.imgWidth)} /Height ${Math.round(
      opts.imgHeight
    )} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${opts.jpeg.length} >>\nstream\n`
  );
  push(opts.jpeg);
  push('\nendstream\nendobj\n');
  beginObj(6);
  const addInfo = (key: string, value: string) => {
    push(`/${key} `);
    push(pdfString(value));
    push('\n');
  };
  push('<< ');
  if (opts.title) addInfo('Title', opts.title);
  if (opts.author) addInfo('Author', opts.author);
  addInfo('Producer', 'Mockz');
  push('/CreationDate (D:' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + 'Z)\n');
  push('>>\nendobj\n');

  const xrefOffset = length;
  push(`xref\n0 7\n0000000000 65535 f \n`);
  for (let i = 1; i <= 6; i += 1) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}
