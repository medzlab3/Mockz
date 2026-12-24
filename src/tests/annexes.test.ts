import { describe, expect, it } from 'vitest';
import { createDefaultSpaceProject, AnnexSpace, DEFAULT_DOOR } from '../space/types';
import {
  getAnnexBounds,
  getAnnexDoors,
  getSceneBounds,
  resolveAnnex
} from '../space/geometry/annexes';
import { createFreePanelItem } from '../space/furniture';
import { buildSnapshot, referencedAssetIds } from '../space/cloud/snapshot';

const prayer: AnnexSpace = {
  id: 'anx-1',
  name: 'Espace prière',
  shape: 'circle',
  area: 20,
  wallHeight: 0.6,
  x: 14,
  z: -2,
  floor: 'concrete',
  walls: 'white'
};

describe('espaces secondaires et élévation', () => {
  it('crée un projet neuf avec la liste d’annexes vide', () => {
    const p = createDefaultSpaceProject('spc-test');
    expect(p.annexes).toEqual([]);
  });

  it('résout un espace prière circulaire et sa boîte englobante décalée', () => {
    const rv = resolveAnnex(prayer);
    expect(rv.shape).toBe('circle');
    expect(rv.radius).toBeCloseTo(Math.sqrt(20 / Math.PI), 3);
    expect(rv.wallHeight).toBe(0.6);
    const b = getAnnexBounds(prayer);
    expect(b.minX).toBeCloseTo(14 - rv.radius, 3);
    expect(b.maxX).toBeCloseTo(14 + rv.radius, 3);
    expect(b.minZ).toBeCloseTo(-2 - rv.radius, 3);
    expect(b.maxZ).toBeCloseTo(-2 + rv.radius, 3);
  });

  it('étend la boîte de la scène pour inclure les annexes', () => {
    const project = createDefaultSpaceProject('spc-test');
    const before = getSceneBounds(project.venue, []);
    const after = getSceneBounds(project.venue, [prayer]);
    expect(after.maxX).toBeGreaterThan(before.maxX + 10);
    expect(after.minX).toBe(before.minX);
    expect(after.maxX).toBeCloseTo(getAnnexBounds(prayer).maxX, 3);
  });

  it('résout les annexes rectangulaires, carrées et polygonales', () => {
    for (const shape of ['rect', 'square', 'polygon'] as const) {
      const annex: AnnexSpace = {
        ...prayer,
        shape,
        area: 24,
        aspect: shape === 'rect' ? 1.5 : 1,
        polygonSides: shape === 'polygon' ? 6 : undefined
      };
      const rv = resolveAnnex(annex);
      expect(rv.area).toBeCloseTo(24, 1);
      expect(rv.width).toBeGreaterThan(0);
    }
  });

  it('utilise les mêmes entrées complètes (DoorSpec) que la pièce principale', () => {
    const annex: AnnexSpace = {
      ...prayer,
      doors: [
        {
          ...DEFAULT_DOOR,
          wall: 'circle',
          design: 'portal',
          color: '#112233',
          sign: 'PRIÈRE',
          signAssetId: 'asset-annex-sign',
          svgAssetId: 'asset-annex-svg'
        }
      ]
    };
    const rv = resolveAnnex(annex);
    expect(rv.doors).toHaveLength(1);
    expect(rv.doors[0].design).toBe('portal');
    expect(rv.doors[0].color).toBe('#112233');
    expect(rv.doors[0].sign).toBe('PRIÈRE');
    // Une annexe sans porte reçoit une entrée par défaut, comme la pièce principale.
    expect(getAnnexDoors(prayer)).toHaveLength(1);
    const project = createDefaultSpaceProject('spc-test');
    project.annexes = [annex];
    const snap = buildSnapshot(project);
    expect(snap.annexes?.[0].doors?.[0].design).toBe('portal');
    const ids = referencedAssetIds({
      venue: project.venue,
      annexes: project.annexes,
      runs: [],
      assets: [
        {
          id: 'asset-annex-sign',
          name: 'logo',
          mime: 'image/png',
          width: 64,
          height: 64,
          hasAlpha: true
        },
        {
          id: 'asset-annex-svg',
          name: 'portail',
          mime: 'image/svg+xml',
          width: 100,
          height: 100,
          hasAlpha: true
        }
      ]
    });
    expect(ids).toContain('asset-annex-sign');
    expect(ids).toContain('asset-annex-svg');
  });

  it('élève un panneau libre et conserve l’élévation dans l’instantané client', () => {
    const project = createDefaultSpaceProject('spc-test');
    const panel = { ...createFreePanelItem('fp-1', 1, 2, 0), elevation: 2.4 };
    project.freePanels = [panel];
    project.annexes = [prayer];
    expect(panel.elevation).toBe(2.4);
    const snap = buildSnapshot(project);
    expect(snap.freePanels?.[0].elevation).toBe(2.4);
    expect(snap.annexes).toHaveLength(1);
    expect(snap.annexes?.[0].name).toBe('Espace prière');
  });
});
