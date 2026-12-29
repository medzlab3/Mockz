import { describe, expect, it } from 'vitest';
import {
  buildPlanDxf,
  buildPlanSheet,
  dxfToLatin1,
  formatDateFr,
  sheetToSvg,
  SHEET_H,
  SHEET_W
} from '../space/planExport';
import { createDefaultSpaceProject, DEFAULT_VENUE } from '../space/types';
import { createFurnitureItem } from '../space/furniture';

function sampleProject() {
  const proj = createDefaultSpaceProject('p-plan');
  proj.name = 'Stand Salon';
  proj.clientName = 'Client Test';
  proj.venue = { ...DEFAULT_VENUE, area: 24, aspect: 1.5 };
  const t1 = createFurnitureItem('table', 't1', -1.5, -0.8, 0);
  t1.tableShape = 'round';
  t1.width = 1.2;
  t1.depth = 1.2;
  t1.chairs = 4;
  const t2 = createFurnitureItem('table', 't2', 1.5, -0.8, 0);
  t2.tableShape = 'round';
  t2.width = 1.2;
  t2.depth = 1.2;
  t2.chairs = 2;
  const b1 = createFurnitureItem('bench', 'b1', 0, 1.2, 0);
  const fig = createFurnitureItem('figure', 'f1', 2.3, 1, 0);
  proj.furniture = [t1, t2, b1, fig];
  proj.freePanels = [
    { id: 'fp1', label: 'Panneau A', x: -2, z: 1.4, rotation: 0, width: 1.2, depth: 0.1, height: 2.2 } as never
  ];
  proj.zones = [{ id: 'z1', name: 'Accueil', color: '#ffc300', x: 0, z: 0.5, width: 3, depth: 2 }];
  proj.safety = [
    { id: 's1', kind: 'extinguisher', x: 2.5, z: -1.6 },
    { id: 's2', kind: 'exit', x: -2.5, z: 1.5 }
  ];
  proj.tour = {
    ...proj.tour,
    waypoints: [
      { id: 'w1', x: -2.5, z: 1.5, pauseMs: 0, target: { kind: 'auto' } },
      { id: 'w2', x: 0, z: 0, pauseMs: 0, target: { kind: 'auto' } },
      { id: 'w3', x: 2.5, z: -1.5, pauseMs: 0, target: { kind: 'auto' } }
    ]
  };
  return proj;
}

const now = new Date(2026, 11, 29);

describe('export du plan (planche A3, SVG, DXF)', () => {
  it('choisit une échelle normalisée et une planche A3 paysage', () => {
    const sheet = buildPlanSheet(sampleProject(), { now });
    expect(sheet.width).toBe(SHEET_W);
    expect(sheet.height).toBe(SHEET_H);
    // Pièce 6 × 4 m dans 268 × 254 mm utiles : 1:20 (300 mm) ne tient pas, 1:25 (240 mm) oui.
    expect(sheet.scaleDenom).toBe(25);
    expect(sheet.mmPerM).toBe(40);
    expect(sheet.scaleLabel).toBe('1:25');
  });

  it('compose le cartouche, la légende et les cotes', () => {
    const sheet = buildPlanSheet(sampleProject(), { now });
    const texts = sheet.prims.filter((p) => p.kind === 'text').map((p) => (p.kind === 'text' ? p.text : ''));
    expect(texts).toContain('PLAN 2D');
    expect(texts).toContain('Stand Salon');
    expect(texts).toContain('Client Test');
    expect(texts).toContain('Accueil');
    expect(texts).toContain('6,00 m');
    expect(texts).toContain('4,00 m');
    expect(texts).toContain('24,00 m²');
    expect(texts).toContain('Échelle 1:25');
    expect(texts).toContain('Entrée');
    expect(texts).toContain('EX');
    expect(texts).toContain('IS');
    expect(texts.some((t) => t.includes('29/12/2026'))).toBe(true);
    expect(sheet.legend).toEqual(
      expect.arrayContaining([
        { label: 'Table ronde', count: 2 },
        { label: 'Banc', count: 1 },
        { label: 'Figurant', count: 1 }
      ])
    );
    expect(sheet.zoneLegend).toEqual([{ name: 'Accueil', area: 6, color: '#ffc300' }]);
    expect(formatDateFr(now)).toBe('29/12/2026');
  });

  it('sérialise un SVG autonome sans valeur invalide', () => {
    const proj = sampleProject();
    proj.name = 'Stand & Salon "A"';
    const svg = sheetToSvg(buildPlanSheet(proj, { now }));
    expect(svg.startsWith('<?xml')).toBe(true);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="420mm"');
    expect(svg).toContain('viewBox="0 0 420 297"');
    expect(svg).toContain('Stand &amp; Salon &quot;A&quot;');
    expect(svg).toContain('<text');
    expect(svg).toContain('rotate(');
    expect(svg).not.toContain('NaN');
    expect(svg).not.toContain('undefined');
    expect(svg.trim().endsWith('</svg>')).toBe(true);
  });

  it('exporte un DXF R12 en millimètres réels avec calques', () => {
    const dxf = buildPlanDxf(sampleProject(), { now });
    expect(dxf.startsWith('0\r\nSECTION\r\n2\r\nHEADER')).toBe(true);
    expect(dxf).toContain('$ACADVER');
    expect(dxf).toContain('AC1009');
    expect(dxf).toContain('$DWGCODEPAGE');
    expect(dxf).toContain('ANSI_1252');
    expect(dxf).toContain('$INSUNITS');
    for (const layer of ['WALLS', 'DOORS', 'ZONES', 'FURNITURE', 'PANELS', 'SAFETY', 'FLOW', 'DIMENSIONS', 'TITLE']) {
      expect(dxf).toContain(`\r\n${layer}\r\n`);
    }
    expect(dxf).toContain('-3000');
    expect(dxf).toContain('3000');
    expect(dxf).toContain('Stand Salon');
    expect(dxf).not.toContain('NaN');
    expect(dxf.trim().endsWith('EOF')).toBe(true);
    const lines = dxf.split('\r\n').filter((l) => l === 'LINE').length;
    const circles = dxf.split('\r\n').filter((l) => l === 'CIRCLE').length;
    expect(lines).toBeGreaterThan(30);
    expect(circles).toBeGreaterThanOrEqual(10);
  });

  it('encode le DXF en latin1 pour les accents', () => {
    const bytes = dxfToLatin1('Étagère é');
    expect(Array.from(bytes.slice(0, 4))).toEqual([0xc9, 0x74, 0x61, 0x67]);
    expect(bytes[4]).toBe(0xe8);
    expect(bytes[8]).toBe(0xe9);
  });
});
