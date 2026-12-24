import { describe, expect, it } from 'vitest';
import {
  createDefaultSpaceProject,
  SpaceProject
} from '../space/types';
import {
  buildClientShareUrl,
  buildLocalPreviewUrl,
  buildShareDoc,
  buildSnapshot,
  findPanelLocation,
  makeShareId,
  referencedAssetIds,
  totalSnapshotPanels
} from '../space/cloud/snapshot';
import { autoFillRun } from '../space/geometry/panels';
import { resolveVenue } from '../space/geometry/room';

function fixtureProject(): SpaceProject {
  const base = createDefaultSpaceProject('spc-test01');
  const rv = resolveVenue(base.venue);
  const run = autoFillRun(rv, 's', { count: 3, margin: 0.1 });
  run.panels[0].visual = {
    assetId: 'asset-a',
    fit: 'contain',
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    alphaMode: 'substrate'
  };
  run.panels[1].outerVisual = {
    assetId: 'asset-b',
    fit: 'cover',
    offsetX: 0,
    offsetY: 0,
    scale: 1,
    rotation: 0,
    alphaMode: 'cutout'
  };
  return {
    ...base,
    name: 'Stand Salon',
    clientName: 'ACME',
    runs: [run],
    assets: [
      { id: 'asset-a', name: 'a.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true },
      { id: 'asset-b', name: 'b.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true },
      { id: 'asset-c', name: 'logo.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true },
      { id: 'asset-d', name: 'svg.svg', mime: 'image/svg+xml', width: 100, height: 100, hasAlpha: true },
      { id: 'asset-unused', name: 'u.png', mime: 'image/png', width: 100, height: 100, hasAlpha: true }
    ],
    venue: {
      ...base.venue,
      doors: [
        { ...base.venue.doors[0], signAssetId: 'asset-c', svgAssetId: 'asset-d' }
      ]
    },
    tour: {
      ...base.tour,
      waypoints: [
        { id: 'w1', x: 0, z: 0, pauseMs: 1000, label: 'Accueil', target: { kind: 'auto' } }
      ]
    },
    views: [
      { id: 'v1', name: 'Vue 1', position: [1, 2, 3], target: [0, 1, 0] }
    ],
    share: { shareId: 'OLD', publishedAt: '2026-01-01T00:00:00.000Z', version: 2 }
  };
}

describe('snapshot de publication', () => {
  it('makeShareId : 16 caractères base62, non déterministe', () => {
    const a = makeShareId();
    const b = makeShareId();
    expect(a).toMatch(/^[0-9A-Za-z]{16}$/);
    expect(b).toMatch(/^[0-9A-Za-z]{16}$/);
    expect(a).not.toBe(b);
  });

  it('buildSnapshot : copie immuable, sans champs locaux (updatedAt, share)', () => {
    const project = fixtureProject();
    const snap = buildSnapshot(project);
    expect(snap.name).toBe('Stand Salon');
    expect(snap.clientName).toBe('ACME');
    expect(snap.runs).toHaveLength(1);
    expect(snap.assets).toHaveLength(5);
    expect((snap as unknown as Record<string, unknown>).updatedAt).toBeUndefined();
    expect((snap as unknown as Record<string, unknown>).share).toBeUndefined();
    // Toute mutation ultérieure du brouillon ne touche pas le snapshot
    project.runs[0].panels[0].width = 99;
    expect(snap.runs[0].panels[0].width).not.toBe(99);
    expect(snap.schemaVersion).toBe(1);
  });

  it('buildSnapshot : copie mobilier & panneaux libres, hors assets non référencés', () => {
    const project = fixtureProject();
    project.furniture = [
      {
        id: 'fur1',
        kind: 'table',
        x: 1,
        z: -2,
        rotation: 0.5,
        width: 1.6,
        depth: 0.9,
        height: 0.75,
        color: '#d7b184',
        accent: '#2b241d',
        tableShape: 'oval',
        chairs: 6
      }
    ];
    project.freePanels = [
      {
        id: 'fpl1',
        x: 0,
        z: 0,
        rotation: 0,
        width: 1.2,
        height: 1.4,
        depth: 0.05,
        material: 'pvc',
        trim: 'alu',
        visual: {
          assetId: 'asset-a',
          fit: 'contain',
          offsetX: 0,
          offsetY: 0,
          scale: 1,
          rotation: 0,
          alphaMode: 'substrate'
        },
        outerVisual: null
      }
    ];
    const snap = buildSnapshot(project);
    expect(snap.furniture).toHaveLength(1);
    expect(snap.furniture?.[0].chairs).toBe(6);
    expect(snap.freePanels).toHaveLength(1);
    // Immuable comme le reste du snapshot
    project.furniture[0].x = 99;
    expect(snap.furniture?.[0].x).toBe(1);
    const ids = referencedAssetIds(project);
    expect(ids).toContain('asset-a');
  });

  it('referencedAssetIds : logo de cube / pilier inclus', () => {
    const project = fixtureProject();
    project.furniture = [
      {
        id: 'cube-logo',
        kind: 'cube',
        x: 0,
        z: 0,
        rotation: 0,
        width: 0.6,
        depth: 0.6,
        height: 0.6,
        color: '#ffc300',
        accent: '#17130c',
        brandMode: 'logo',
        brandAssetId: 'asset-unused'
      }
    ];
    expect(referencedAssetIds(project)).toContain('asset-unused');
    project.furniture[0].brandMode = 'none';
    expect(referencedAssetIds(project)).not.toContain('asset-unused');
  });

  it('buildSnapshot : conserve les réglages des vols drone et immersion', () => {
    const project = fixtureProject();
    project.droneSettings = { altitudeOffset: 3.2, distanceFactor: 0.8, duration: 24 };
    project.immersionSettings = {
      height: 1.6,
      clearance: 0.5,
      lookAhead: 1.1,
      duration: 14,
      reverse: true
    };
    const snap = buildSnapshot(project);
    expect(snap.droneSettings).toEqual(project.droneSettings);
    expect(snap.immersionSettings).toEqual(project.immersionSettings);
    expect(snap.droneSettings).not.toBe(project.droneSettings);
  });

  it('referencedAssetIds : SVG d’arche personnalisée inclus', () => {
    const project = fixtureProject();
    project.assets = [
      ...project.assets,
      {
        id: 'asset-arche-svg',
        name: 'Arche.svg',
        mime: 'image/svg+xml',
        width: 300,
        height: 400,
        hasAlpha: true
      }
    ];
    project.furniture = [
      {
        id: 'arche-svg',
        kind: 'arche',
        x: 0,
        z: 0,
        rotation: 0,
        width: 3,
        depth: 0.5,
        height: 3.2,
        color: '#17130c',
        accent: '#ffc300',
        archeStyle: 'svg',
        archeTop: 'none',
        archeSvgAssetId: 'asset-arche-svg'
      }
    ];
    expect(referencedAssetIds(project)).toContain('asset-arche-svg');
    project.furniture[0].archeSvgAssetId = null;
    expect(referencedAssetIds(project)).not.toContain('asset-arche-svg');
  });

  it('referencedAssetIds : logos par face de pilier, dessus/dessous ignorés', () => {
    const project = fixtureProject();
    project.furniture = [
      {
        id: 'pilier-logo',
        kind: 'pillar',
        x: 0,
        z: 0,
        rotation: 0,
        width: 0.5,
        depth: 0.5,
        height: 2.2,
        color: '#ffc300',
        accent: '#17130c',
        brandMode: 'letter',
        brandText: 'A',
        brandAssetId: null,
        faceBrands: [
          { mode: 'letter', text: 'A', assetId: null },
          { mode: 'logo', text: 'B', assetId: 'asset-face' },
          { mode: 'none', text: 'C', assetId: null },
          { mode: 'none', text: 'D', assetId: null }
        ]
      }
    ];
    project.assets = [
      ...project.assets,
      { ...project.assets[0], id: 'asset-face', name: 'Logo face.svg' }
    ];
    expect(referencedAssetIds(project)).toContain('asset-face');
    project.furniture[0].faceBrands![1] = { mode: 'letter', text: 'B', assetId: null };
    expect(referencedAssetIds(project)).not.toContain('asset-face');
  });

  it('referencedAssetIds : visuels intérieurs/extérieurs, enseigne, portail SVG', () => {
    const project = fixtureProject();
    const ids = referencedAssetIds(project);
    expect(ids).toEqual(['asset-a', 'asset-b', 'asset-c', 'asset-d']);
    expect(ids).not.toContain('asset-unused');
  });

  it('buildShareDoc : document Firestore < 1 MiB avec 20 panneaux', () => {
    const project = fixtureProject();
    const rv = resolveVenue(project.venue);
    const run = autoFillRun(rv, 's', { count: 20, margin: 0.1 });
    project.runs = [run];
    const doc = buildShareDoc(project, '2026-12-23T10:00:00.000Z', 3);
    expect(doc.projectId).toBe('spc-test01');
    expect(doc.version).toBe(3);
    expect(doc.publishedAt).toBe('2026-12-23T10:00:00.000Z');
    const snapshot = doc.snapshot as ReturnType<typeof buildSnapshot>;
    expect(totalSnapshotPanels(snapshot)).toBe(20);
    // Aucune dataURL d'image dans le document partagé
    const serialized = JSON.stringify(doc);
    expect(serialized).not.toContain('data:image');
    expect(serialized.length).toBeLessThan(200_000);
    // Le lien de partage reste un chemin propre
    expect(buildClientShareUrl('https://mockz.fr', '/', 'AbCdEfGhIjKlMnOp')).toBe(
      'https://mockz.fr/?app=space&view=client&s=AbCdEfGhIjKlMnOp'
    );
    expect(buildLocalPreviewUrl('https://mockz.fr', '/', 'spc test/01')).toBe(
      'https://mockz.fr/?app=space&view=client&preview=spc%20test%2F01'
    );
  });

  it('referencedAssetIds : visuel de kakémono / logo suspendu inclus', () => {
    const project = fixtureProject();
    project.furniture = [
      {
        id: 'kakemono-1',
        kind: 'kakemono',
        x: 0,
        z: 0,
        rotation: 0,
        width: 1,
        depth: 0.5,
        height: 2,
        color: '#f4efe4',
        accent: '#2b241d',
        decorAssetId: 'asset-decor'
      }
    ];
    project.assets = [
      ...project.assets,
      { ...project.assets[0], id: 'asset-decor', name: 'Logo kakémono.svg' }
    ];
    expect(referencedAssetIds(project)).toContain('asset-decor');
    project.furniture[0].decorAssetId = null;
    expect(referencedAssetIds(project)).not.toContain('asset-decor');
  });

  it('findPanelLocation : retrouve le mur et l’index 1-based du panneau', () => {
    const project = fixtureProject();
    const panelId = project.runs[0].panels[2].id;
    const loc = findPanelLocation(project.runs, panelId);
    expect(loc).not.toBeNull();
    expect(loc?.wall).toBe('s');
    expect(loc?.index).toBe(3);
    expect(findPanelLocation(project.runs, 'inconnu')).toBeNull();
  });
});
