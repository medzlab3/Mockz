import { describe, expect, it } from 'vitest';
import {
  extractTemplate,
  instantiateTemplate,
  parseTemplateJson,
  templatePreviewDataUrl,
  templatePreviewSvg,
  templateToJson,
  type SpaceTemplate
} from '../space/templates';
import {
  applyBrandToProject,
  brandContrastChecks,
  brandForView,
  contrastRatio,
  relativeLuminance,
  sanitizeBrand
} from '../space/brand';
import {
  copyVisualFraming,
  customBleedFrame,
  normalizeCustomBleed
} from '../space/visualTransform';
import { boundsToVisualFrame, trimAlphaBounds } from '../space/autoCutout';
import {
  deleteVersion,
  diffProjectVersions,
  listVersions,
  restoreProjectFromVersion,
  saveVersion,
  setVersionLocked
} from '../space/versions';
import { parseProjectFile, projectFileJson, projectFileName } from '../space/projectFile';
import {
  furnitureForExport,
  layerDisplayName,
  lockAllLayers,
  moveLayerMeta,
  orderedLayerIds,
  showAllLayers,
  unlockAllLayers
} from '../space/layers';
import { previewScenePaste } from '../space/sceneClipboard';
import type { ClipboardPayload } from '../space/clipboard';
import type { SpaceProject } from '../space/types';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear()
  };
}

function baseProject(): SpaceProject {
  return {
    schemaVersion: 1,
    id: 'spc-a',
    name: 'Espace test',
    venue: { shape: 'rect', width: 6, depth: 4, wallHeight: 2.6 } as never,
    runs: [{ panelRun: [] } as never],
    stands: [],
    tour: { eyeHeight: 1.6, speed: 0.6, waypoints: [{ id: 'w1', x: 0, z: 0, pauseMs: 0, target: { kind: 'auto' } }] },
    views: [{ id: 'v1', name: 'Entrée', kind: 'entrance' } as never],
    ambience: 'studio',
    assets: [{ id: 'a1', name: 'Logo', mime: 'image/png', width: 10, height: 10 } as never],
    furniture: [
      { id: 'k1', kind: 'kakemono', x: 1, z: 1, width: 0.8, depth: 0.1, rotation: 0, height: 2, color: '#ffffff', accent: '#000000' } as never
    ],
    freePanels: [{ id: 'p1', type: 'freePanel', x: 0, z: 2, width: 1.2, height: 2, depth: 0.1, rotation: 0 } as never],
    zones: [{ id: 'z1', name: 'Accueil', color: '#8a6a3a', x: 0, z: 0, width: 2, depth: 2 } as never],
    updatedAt: '2026-12-29T10:00:00.000Z'
  } as unknown as SpaceProject;
}

describe('modèles (11.1)', () => {
  it('joint parcours, ambiance et vues au modèle, exporte et relit le JSON', () => {
    const p = baseProject();
    const tpl = extractTemplate('Coin bar', p, { furnitureIds: ['k1'], freePanelIds: ['p1'], zoneIds: ['z1'] });
    expect(tpl).not.toBeNull();
    expect(tpl?.meta?.ambience).toBe('studio');
    expect(tpl?.meta?.views?.map((v) => v.id)).toEqual(['v1']);
    expect(tpl?.meta?.tour?.waypoints).toHaveLength(1);
    const json = templateToJson(tpl as SpaceTemplate);
    const parsed = parseTemplateJson(json);
    expect(parsed?.name).toBe('Coin bar');
    expect(parsed?.entries).toHaveLength(3);
    expect(parsed?.meta?.views).toHaveLength(1);
    expect(parseTemplateJson('{"format":"autre"}')).toBeNull();
    expect(parseTemplateJson('pas du json')).toBeNull();
    const inst = instantiateTemplate(tpl as SpaceTemplate, { center: { x: 2, z: 2 } });
    expect(inst.furniture).toHaveLength(1);
    expect(inst.freePanels).toHaveLength(1);
    expect(inst.zones).toHaveLength(1);
    expect(inst.meta?.ambience).toBe('studio');
  });

  it('génère une vignette SVG colorée', () => {
    const tpl = extractTemplate('Coin', baseProject(), { furnitureIds: ['k1'], zoneIds: ['z1'] }) as SpaceTemplate;
    const svg = templatePreviewSvg(tpl, 100);
    expect(svg).toContain('<svg');
    expect(svg).toContain('#ffc300');
    expect(svg).toContain('#8a6a3a');
    expect(templatePreviewDataUrl(tpl)).toMatch(/^data:image\/svg\+xml/);
  });
});

describe('charte de marque (11.2)', () => {
  it('contraste WCAG de la palette et contrôle AA', () => {
    expect(relativeLuminance('#000000')).toBe(0);
    expect(relativeLuminance('#ffffff')).toBeCloseTo(1);
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    const checks = brandContrastChecks({ colors: ['#ffc300', '#1b1814', '#ffffff', '#8a6a3a'] });
    expect(checks).toHaveLength(4);
    expect(checks[0].label).toBe('Principale sur fond');
    expect(checks.every((c) => c.ratio >= 1 && typeof c.aa === 'boolean')).toBe(true);
    const bad = brandContrastChecks({ colors: ['#eeeeee', '#dddddd', '#ffffff', '#cccccc'] });
    expect(bad[0].aa).toBe(false);
  });

  it('conserve logo et typographies, applique la charte et gère la palette par vue', () => {
    const brand = sanitizeBrand({
      colors: ['#112233', '#445566', '#f0f0f0', '#ff0000'],
      applyToNew: true,
      logoDataUrl: 'data:image/png;base64,AA',
      fonts: { heading: 'Georgia', body: 'Verdana' }
    });
    expect(brand.logoDataUrl).toBe('data:image/png;base64,AA');
    expect(brand.fonts).toEqual({ heading: 'Georgia', body: 'Verdana' });
    expect(sanitizeBrand({ logoDataUrl: 'javascript:x' }).logoDataUrl).toBeNull();
    const p = baseProject();
    const applied = applyBrandToProject(p, brand);
    expect(applied.furniture[0].color).toBe('#112233');
    expect(applied.furniture[0].accent).toBe('#445566');
    expect(brandForView(applied, 'v1').colors[0]).toBe('#112233');
    const withOverride = {
      ...applied,
      views: [{ id: 'v1', name: 'Nuit', kind: 'night', brandOverride: { colors: ['#000000', '#111111', '#222222', '#333333'], applyToNew: false } } as never]
    };
    expect(brandForView(withOverride, 'v1').colors[0]).toBe('#000000');
    expect(brandForView(withOverride, 'inconnue').colors[0]).toBe('#112233');
  });
});

describe('visuels : cadrage, fond perdu, détourage (11.3)', () => {
  it('copie le cadrage sans toucher au visuel cible', () => {
    const copied = copyVisualFraming(
      { fit: 'cover', scale: 1.4, offsetX: 0.2, offsetY: -0.1, rotation: 0.3, assetId: 'a1' } as never,
      { assetId: 'a2' } as never
    );
    expect(copied).toMatchObject({ fit: 'cover', scale: 1.4, offsetX: 0.2, offsetY: -0.1, rotation: 0.3, assetId: 'a2' });
    expect(normalizeCustomBleed(20)).toBe(15);
    expect(normalizeCustomBleed(-3)).toBe(0);
    expect(normalizeCustomBleed('2.55')).toBe(2.6);
    expect(customBleedFrame({}, 12)).toEqual({ fit: 'cover', scale: 1.12 });
    expect(customBleedFrame({}, 50).scale).toBe(1.15);
  });

  it('détoure automatiquement selon l’alpha', () => {
    // Image 4×4 avec un carré opaque 2×2 en (1,1)
    const rgba = new Uint8ClampedArray(4 * 4 * 4);
    for (let y = 1; y <= 2; y += 1) {
      for (let x = 1; x <= 2; x += 1) {
        rgba[(y * 4 + x) * 4 + 3] = 255;
      }
    }
    const bounds = trimAlphaBounds(rgba, 4, 4);
    expect(bounds).toEqual({ x: 1, y: 1, width: 2, height: 2 });
    expect(trimAlphaBounds(new Uint8ClampedArray(4 * 4 * 4), 4, 4)).toBeNull();
    const frame = boundsToVisualFrame(bounds!, 4, 4);
    expect(frame.scale).toBe(2);
    expect(frame.offsetX).toBe(0);
    expect(frame.offsetY).toBe(0);
  });
});

describe('versions : verrou, comparaison .mockz (11.4)', () => {
  it('verrouille une version et refuse sa suppression', () => {
    const g = globalThis as unknown as { localStorage?: unknown };
    const prev = g.localStorage;
    g.localStorage = memoryStorage();
    try {
      const p = baseProject();
      const v = saveVersion(p, 'Avant retouche');
      expect(listVersions(p.id)).toHaveLength(1);
      setVersionLocked(p.id, v.id, true);
      expect(listVersions(p.id)[0].locked).toBe(true);
      deleteVersion(p.id, v.id);
      expect(listVersions(p.id)).toHaveLength(1);
      setVersionLocked(p.id, v.id, false);
      deleteVersion(p.id, v.id);
      expect(listVersions(p.id)).toHaveLength(0);
    } finally {
      g.localStorage = prev;
    }
  });

  it('compare deux versions et conserve les assets à la restauration', () => {
    const before = baseProject();
    const after = JSON.parse(JSON.stringify(before)) as SpaceProject;
    after.furniture = [{ ...(after.furniture[0] as unknown as Record<string, unknown>), x: 5 } as never];
    after.furniture.push({ id: 'k2', kind: 'armchair', x: 2, z: 2, width: 0.8, depth: 0.8, rotation: 0 } as never);
    after.zones = [];
    const diff = diffProjectVersions(before, after);
    expect(diff.furniture).toEqual({ added: 1, removed: 0, modified: 1 });
    expect(diff.zones).toEqual({ added: 0, removed: 1, modified: 0 });
    const version = {
      id: 'v1',
      name: 'V',
      createdAt: '2026-12-29T10:00:00.000Z',
      preview: null,
      project: { ...before, assets: [{ id: 'a2', name: 'Ancien', mime: 'image/png', width: 1, height: 1 } as never] }
    };
    const restored = restoreProjectFromVersion(
      { id: 'spc-a', assets: after.assets },
      version as never,
      new Date('2026-12-29T11:00:00.000Z')
    );
    expect(restored.id).toBe('spc-a');
    expect(restored.assets.map((a) => a.id).sort()).toEqual(['a1', 'a2']);
    expect(restored.updatedAt).toBe('2026-12-29T11:00:00.000Z');
  });

  it('exporte et relit un fichier projet .mockz', () => {
    const p = baseProject();
    expect(projectFileName(p)).toBe('espace-test.mockz');
    const json = projectFileJson(p, new Date('2026-12-29T12:00:00.000Z'));
    const parsed = parseProjectFile(json);
    expect(parsed?.name).toBe('Espace test');
    expect(parsed?.furniture).toHaveLength(1);
    expect(parsed?.share).toBeUndefined();
    const copy = parseProjectFile(json, { newId: true });
    expect(copy?.id).not.toBe(p.id);
    expect(copy?.id.startsWith('spc-')).toBe(true);
    expect(parseProjectFile('{"name":"x"}')).toBeNull();
    expect(parseProjectFile('nope')).toBeNull();
  });
});

describe('calques (11.5) et duplication de scène (11.6)', () => {
  it('tout afficher, tout verrouiller, renommer et ordonner', () => {
    const layers = { mobilier: { visible: false, locked: false }, decor: { visible: false, locked: true } };
    const shown = showAllLayers(layers);
    expect(Object.values(shown).every((s) => s && s.visible)).toBe(true);
    expect(shown.mobilier?.locked).toBe(false);
    expect(lockAllLayers(layers).mobilier?.locked).toBe(true);
    expect(lockAllLayers(layers).decor?.visible).toBe(false);
    expect(unlockAllLayers(layers).decor?.locked).toBe(false);
    const meta = { mobilier: { name: 'Meubles' }, stand: { order: -1 } };
    expect(layerDisplayName('mobilier', meta)).toBe('Meubles');
    expect(layerDisplayName('scene', meta)).toBe('Scène');
    expect(orderedLayerIds(meta)[0]).toBe('stand');
    const moved = moveLayerMeta(meta, 'stand', 1);
    expect(orderedLayerIds(moved)[1]).toBe('stand');
    expect(orderedLayerIds(moved)[0]).toBe('mobilier');
    const items = [
      { id: 'f1', kind: 'figure' },
      { id: 'f2', kind: 'armchair' },
      { id: 'f3', kind: 'armchair', hidden: true }
    ];
    expect(furnitureForExport(items, undefined, true).map((i) => i.id)).toEqual(['f2']);
    expect(furnitureForExport(items, { mobilier: { visible: false, locked: false } }, false).map((i) => i.id)).toEqual(['f1']);
    expect(furnitureForExport(items, undefined, false).map((i) => i.id)).toEqual(['f1', 'f2']);
  });

  it('décrit l’aperçu avant collage d’une scène copiée', () => {
    const payload: ClipboardPayload = {
      sourceName: 'Salon',
      copiedAt: '2026-12-29T10:00:00.000Z',
      center: { x: 1, z: 1 },
      assets: [],
      items: [
        { type: 'furniture', item: { id: 'a', x: 0, z: 0, width: 2, depth: 1 } as never },
        { type: 'furniture', item: { id: 'b', x: 2, z: 2, width: 1, depth: 1 } as never }
      ]
    };
    const preview = previewScenePaste(payload, { x: 3, z: 3 });
    expect(preview.sourceName).toBe('Salon');
    expect(preview.count).toBe(2);
    expect(preview.width).toBe(3.5);
    expect(preview.depth).toBe(3);
    expect(preview.target).toEqual({ x: 3, z: 3 });
  });
});
