import { describe, expect, it } from 'vitest';
import { buildMontagePageSvg, impositionSheets, montageInfo } from '../print/imposition';
import { mmToPt, pageRatio, printSize, pxForMm, sheetSizeMm } from '../print/printFormat';

describe('imposition et plan de montage', () => {
  it('impose un livret en piqûre à cheval (N multiple de 4)', () => {
    expect(impositionSheets(4)).toEqual([
      { index: 1, total: 1, front: [4, 1], back: [2, 3] }
    ]);
    expect(impositionSheets(8)).toEqual([
      { index: 1, total: 2, front: [8, 1], back: [2, 7] },
      { index: 2, total: 2, front: [6, 3], back: [4, 5] }
    ]);
    expect(impositionSheets(12)[2]).toEqual({ index: 3, total: 3, front: [8, 5], back: [6, 7] });
    expect(impositionSheets(6)).toEqual([]);
    expect(impositionSheets(0)).toEqual([]);
    expect(impositionSheets(3.5)).toEqual([]);
  });

  it('chaque page apparaît exactement une fois sur l’ensemble des feuilles', () => {
    for (const n of [4, 8, 12, 16, 24, 64]) {
      const seen: number[] = [];
      for (const sheet of impositionSheets(n)) {
        seen.push(...sheet.front, ...sheet.back);
      }
      const sorted = [...seen].sort((a, b) => a - b);
      expect(sorted).toEqual(Array.from({ length: n }, (_, i) => i + 1));
      expect(seen).toHaveLength(n);
    }
  });

  it('décrit le façonnage', () => {
    const info = montageInfo(12);
    expect(info.sheets).toBe(3);
    expect(info.folds).toBe(1);
    expect(info.stitches).toBe(2);
    expect(info.trimMm).toBe(2);
    expect(info.pagesFrontBack).toBe(12);
    expect(info.notes.length).toBeGreaterThanOrEqual(4);
    expect(info.notes.some((n) => /bords longs/i.test(n))).toBe(true);
    expect(montageInfo(6).sheets).toBe(0);
  });

  it('dessine une planche de montage lisible (recto, verso, pli, consignes)', () => {
    const sheets = impositionSheets(8);
    const svg = buildMontagePageSvg(sheets[0], {
      format: 'a5',
      projectName: 'Livret Test',
      clientName: 'Client Test',
      previews: { 8: 'data:image/jpeg;base64,AAA', 1: 'data:image/jpeg;base64,BBB' }
    });
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('width="210mm" height="297mm"');
    expect(svg).toContain('Livret Test');
    expect(svg).toContain('FEUILLE 1/2');
    expect(svg).toContain('Recto');
    expect(svg).toContain('Verso');
    expect(svg).toContain('PLI');
    expect(svg).toContain('P. 8');
    expect(svg).toContain('P. 1');
    expect(svg).toContain('P. 2');
    expect(svg).toContain('P. 7');
    expect(svg).toContain('href="data:image/jpeg;base64,AAA"');
    expect(svg).toContain('Retourner de gauche à droite');
    expect(svg).toContain('agrafage');
    expect(svg).toContain('rognage 2 mm');
    expect(svg).not.toContain('NaN');
    const withoutPreviews = buildMontagePageSvg(sheets[1], {
      format: 'a4',
      projectName: 'Sans aperçu',
      showMarks: false
    });
    expect(withoutPreviews).not.toContain('<image');
    expect(withoutPreviews).toContain('P. 6');
  });

  it('donne les dimensions réelles des formats et conversions', () => {
    expect(printSize('a5')).toMatchObject({ widthMm: 148, heightMm: 210 });
    expect(printSize('a4')).toMatchObject({ widthMm: 210, heightMm: 297 });
    expect(printSize('square')).toMatchObject({ widthMm: 150, heightMm: 150 });
    expect(printSize('landscape')).toMatchObject({ widthMm: 210, heightMm: 148 });
    expect(pageRatio('a5')).toBeCloseTo(1.419, 3);
    expect(sheetSizeMm('a5')).toEqual({ widthMm: 296, heightMm: 210 });
    expect(mmToPt(25.4)).toBe(72);
    expect(pxForMm(25.4, 150)).toBe(150);
  });
});
