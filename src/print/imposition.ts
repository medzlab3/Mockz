import { PageFormat } from '../types';
import { printSize, sheetSizeMm } from './printFormat';
import { escapeXml } from './pageTemplates';

export interface ImpositionSheet {
  /** Numéro de feuille (1 à total). */
  index: number;
  total: number;
  /** Pages visibles au recto : [gauche, droite]. */
  front: [number, number];
  /** Pages visibles au verso : [gauche, droite]. */
  back: [number, number];
}

/**
 * Imposition en piqûre à cheval pour un livret de N pages (multiple de 4) :
 * feuille k porte au recto [N − 2(k−1), 2k − 1] et au verso [2k, N − 2k + 1].
 */
export function impositionSheets(pageCount: number): ImpositionSheet[] {
  if (!Number.isInteger(pageCount) || pageCount < 4 || pageCount % 4 !== 0) return [];
  const total = pageCount / 4;
  const sheets: ImpositionSheet[] = [];
  for (let k = 1; k <= total; k += 1) {
    sheets.push({
      index: k,
      total,
      front: [pageCount - 2 * (k - 1), 2 * k - 1],
      back: [2 * k, pageCount - 2 * k + 1]
    });
  }
  return sheets;
}

export interface MontageInfo {
  sheets: number;
  /** Plis par feuille (1 pli central). */
  folds: number;
  /** Points d'agrafage sur la pliure. */
  stitches: number;
  trimMm: number;
  pagesFrontBack: number;
  notes: string[];
}

export function montageInfo(pageCount: number): MontageInfo {
  const sheets = Number.isInteger(pageCount) && pageCount >= 4 && pageCount % 4 === 0 ? pageCount / 4 : 0;
  return {
    sheets,
    folds: 1,
    stitches: 2,
    trimMm: 2,
    pagesFrontBack: sheets * 4,
    notes: [
      'Impression à 100 % (sans ajustement à la page), recto-verso.',
      'Retournement de la feuille de gauche à droite (bords longs).',
      'Plier chaque feuille en deux au milieu (pli central).',
      'Assembler les feuilles dans l’ordre (feuille 1 au centre si plusieurs feuilles), agrafer 2 points sur la pliure.',
      'Rogner 2 mm sur les trois côtés ouverts après agrafage.'
    ]
  };
}

export interface MontageSheetOptions {
  format: PageFormat;
  projectName: string;
  clientName?: string;
  /** Aperçus des pages par numéro (data URL), facultatifs. */
  previews?: Record<number, string>;
  showMarks?: boolean;
}

const A4P = { w: 794, h: 1123 };

/**
 * Planche de montage (A4 portrait en unités SVG) pour une feuille :
 * recto en haut, verso en bas, pli central, repères de coupe et consignes.
 */
export function buildMontagePageSvg(sheet: ImpositionSheet, opts: MontageSheetOptions): string {
  const page = printSize(opts.format);
  const sheetMm = sheetSizeMm(opts.format);
  const W = A4P.w;
  const H = A4P.h;
  const M = 46;
  const innerW = W - M * 2;
  const sheetRatio = sheetMm.heightMm / sheetMm.widthMm; // h / w de la feuille dépliée
  const titleH = 96;
  const topY = titleH + 26;
  const labelH = 30;
  const sheetGap = 46;
  const footerH = 140;
  const footY = H - footerH + 4;
  const maxSheetH = Math.floor((footY - 18 - topY - labelH * 2 - sheetGap) / 2);
  const sheetW = Math.min(innerW, Math.max(200, Math.floor(maxSheetH / sheetRatio)));
  const sheetH = Math.round(sheetW * sheetRatio);
  const halfW = Math.round(sheetW / 2);
  const sheetX = M + Math.round((innerW - sheetW) / 2);
  const rectoY = topY + labelH;
  const versoY = rectoY + sheetH + sheetGap + labelH;

  const preview = (n: number): string | null => {
    const url = opts.previews?.[n];
    return url ? url : null;
  };

  const drawSheet = (
    y: number,
    label: string,
    pages: [number, number],
    note: string,
    clipKey: string
  ): string => {
    const x = sheetX;
    let out = '';
    out += `<text x="${M}" y="${y - 11}" font-family="Helvetica, Arial, sans-serif" font-size="20" font-weight="700" fill="#1b1814">${escapeXml(
      label
    )}</text>`;
    out += `<text x="${M + 62}" y="${y - 11}" font-family="Helvetica, Arial, sans-serif" font-size="13.5" fill="#6d6455">${escapeXml(
      note
    )}</text>`;
    out += `<defs>`;
    for (let i = 0; i < 2; i += 1) {
      out += `<clipPath id="clip-${sheet.index}-${clipKey}-${i}"><rect x="${
        x + i * halfW
      }" y="${y}" width="${halfW}" height="${sheetH}"/></clipPath>`;
    }
    out += `</defs>`;
    out += `<rect x="${x}" y="${y}" width="${sheetW}" height="${sheetH}" fill="#ffffff" stroke="#1b1814" stroke-width="2"/>`;
    for (let i = 0; i < 2; i += 1) {
      const px = x + i * halfW;
      const pn = pages[i];
      out += `<rect x="${px}" y="${y}" width="${halfW}" height="${sheetH}" fill="#f3efe4"/>`;
      const pv = preview(pn);
      if (pv) {
        out += `<image href="${pv}" x="${px}" y="${y}" width="${halfW}" height="${sheetH}" preserveAspectRatio="xMidYMid slice" clip-path="url(#clip-${
          sheet.index
        }-${clipKey}-${i})"/>`;
      }
      const badgeW = 88;
      const badgeH = 32;
      out += `<rect x="${px + 8}" y="${y + 8}" width="${badgeW}" height="${badgeH}" rx="6" fill="#1b1814" opacity="0.86"/>`;
      out += `<text x="${px + 8 + badgeW / 2}" y="${y + 30}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="700" fill="#ffffff">P. ${pn}</text>`;
    }
    // Pli central (trait pointillé + libellé sous la feuille)
    const cx = x + halfW;
    out += `<line x1="${cx}" y1="${y - 10}" x2="${cx}" y2="${y + sheetH + 10}" stroke="#c0392b" stroke-width="2" stroke-dasharray="8 6"/>`;
    out += `<text x="${cx + 7}" y="${y + sheetH + 24}" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="700" fill="#c0392b">PLI</text>`;
    // Repères de coupe aux quatre coins
    if (opts.showMarks !== false) {
      const len = 16;
      const off = 10;
      const corners: Array<[number, number, number, number]> = [
        [x, y, -1, -1],
        [x + sheetW, y, 1, -1],
        [x, y + sheetH, -1, 1],
        [x + sheetW, y + sheetH, 1, 1]
      ];
      for (const [cx2, cy2, dx, dy] of corners) {
        out += `<line x1="${cx2 + dx * 4}" y1="${cy2}" x2="${
          cx2 + dx * (off + len)
        }" y2="${cy2}" stroke="#1b1814" stroke-width="1.5"/>`;
        out += `<line x1="${cx2}" y1="${cy2 + dy * 4}" x2="${cx2}" y2="${
          cy2 + dy * (off + len)
        }" stroke="#1b1814" stroke-width="1.5"/>`;
      }
    }
    return out;
  };

  const info = montageInfo(sheet.total * 4);

  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 ${W} ${H}">`;
  out += `<rect x="0" y="0" width="${W}" height="${H}" fill="#fbf8f0"/>`;

  // Cartouche
  out += `<rect x="0" y="0" width="${W}" height="${titleH}" fill="#15110b"/>`;
  out += `<rect x="${M}" y="30" width="8" height="38" fill="#ffc300"/>`;
  out += `<text x="${M + 24}" y="48" font-family="Georgia, 'Times New Roman', serif" font-size="27" font-weight="700" fill="#f6f0e1">${escapeXml(
    opts.projectName || 'Livret'
  )}</text>`;
  out += `<text x="${M + 24}" y="73" font-family="Helvetica, Arial, sans-serif" font-size="12.5" fill="#b8ab8f">${escapeXml(
    [
      opts.clientName,
      `Plan de montage · ${page.label}`,
      `feuille dépliée ${sheetMm.widthMm} × ${sheetMm.heightMm} mm`,
      `feuille ${sheet.index} / ${sheet.total} · ${sheet.total * 4} pages`
    ]
      .filter(Boolean)
      .join(' · ')
  )}</text>`;
  out += `<text x="${W - M}" y="58" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="17" font-weight="700" fill="#ffc300">FEUILLE ${sheet.index}/${sheet.total}</text>`;

  out += drawSheet(
    rectoY,
    'Recto',
    sheet.front,
    `Gauche : P. ${sheet.front[0]} · Droite : P. ${sheet.front[1]}`,
    'r'
  );
  out += drawSheet(
    versoY,
    'Verso',
    sheet.back,
    `Retourner de gauche à droite (bords longs) · Gauche : P. ${sheet.back[0]} · Droite : P. ${sheet.back[1]}`,
    'v'
  );

  // Consignes de façonnage
  out += `<line x1="${M}" y1="${footY}" x2="${W - M}" y2="${footY}" stroke="#d8cfbd" stroke-width="2"/>`;
  out += `<text x="${M}" y="${footY + 26}" font-family="Helvetica, Arial, sans-serif" font-size="15" font-weight="700" fill="#1b1814">Façonnage : ${info.sheets} feuille${
    info.sheets > 1 ? 's' : ''
  } · ${info.folds} pli central · ${info.stitches} points d’agrafage · rognage ${info.trimMm} mm</text>`;
  info.notes.slice(0, 4).forEach((n, i) => {
    out += `<text x="${M}" y="${footY + 48 + i * 17}" font-family="Helvetica, Arial, sans-serif" font-size="12.5" fill="#6d6455">• ${escapeXml(
      n
    )}</text>`;
  });

  out += `</svg>`;
  return out;
}
