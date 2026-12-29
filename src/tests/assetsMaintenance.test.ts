import { describe, expect, it } from 'vitest';
import type { AssetMeta, SpaceProject } from '../space/types';
import {
  assetUsage,
  assetsWeight,
  duplicateAssetGroups,
  formatBytes,
  replaceAssetIds,
  unusedAssets
} from '../space/assetsMaintenance';

const asset = (id: string, name = id): AssetMeta => ({
  id,
  name,
  mime: 'image/png',
  width: 640,
  height: 360,
  hasAlpha: true
});

function project(): SpaceProject {
  return {
    schemaVersion: 1,
    id: 'spc-a',
    name: 'Espace',
    venue: {
      wallHeight: 2.6,
      doors: [{ signAssetId: 'a3', svgAssetId: null }]
    } as never,
    runs: [
      {
        wall: 'n',
        panels: [
          { id: 'p1', visual: { assetId: 'a1' }, outerVisual: null },
          { id: 'p2', visual: { assetId: 'a1' }, outerVisual: { assetId: 'a2' } }
        ]
      } as never
    ],
    stands: [],
    tour: { waypoints: [] } as never,
    views: [],
    ambience: 'studio' as never,
    assets: [asset('a1'), asset('a2'), asset('a3'), asset('a4')],
    furniture: [
      { id: 'f1', kind: 'kakemono', decorAssetId: 'a2' } as never
    ],
    freePanels: [],
    updatedAt: '2026-12-29T10:00:00.000Z'
  };
}

describe('entretien des visuels (7.3)', () => {
  it('compte toutes les références du projet (panneaux, portes, meubles)', () => {
    const usage = assetUsage(project());
    expect(usage.a1).toBe(2);
    expect(usage.a2).toBe(2);
    expect(usage.a3).toBe(1);
    expect(usage.a4).toBe(0);
  });

  it('liste les visuels inutilisés et leur poids', () => {
    const p = project();
    expect(unusedAssets(p).map((a) => a.id)).toEqual(['a4']);
    const data = { a4: `data:image/png;base64,${'A'.repeat(400)}` };
    expect(assetsWeight(data, ['a4'])).toBe(300);
    expect(formatBytes(300)).toBe('300 o');
    expect(formatBytes(2048)).toBe('2 Ko');
    expect(formatBytes(0)).toBe('0 Ko');
  });

  it('détecte les doublons par contenu puis par métadonnées', () => {
    const metas = [asset('x', 'Visuel'), asset('y', 'Visuel'), asset('z', 'Autre')];
    const byData = duplicateAssetGroups(metas, { x: 'data:image/png;base64,AAAA', y: 'data:image/png;base64,AAAA' });
    expect(byData).toHaveLength(1);
    expect(byData[0].map((m) => m.id)).toEqual(['x', 'y']);
    const byMeta = duplicateAssetGroups(metas);
    expect(byMeta[0].map((m) => m.id)).toEqual(['x', 'y']);
    expect(duplicateAssetGroups([asset('solo')])).toEqual([]);
  });

  it('réoriente toutes les références lors de la fusion de doublons', () => {
    const p = project();
    const merged = replaceAssetIds(p, { a1: 'a2', a3: 'a2' });
    expect(merged.venue.doors[0].signAssetId).toBe('a2');
    const run = merged.runs[0];
    expect(run.panels[0].visual?.assetId).toBe('a2');
    expect(run.panels[1].visual?.assetId).toBe('a2');
    expect(run.panels[1].outerVisual?.assetId).toBe('a2');
    // le projet d'origine n'est pas muté
    expect(p.runs[0].panels[0].visual?.assetId).toBe('a1');
    expect(replaceAssetIds(p, {})).toBe(p);
  });
});
