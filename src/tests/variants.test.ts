import { describe, expect, it } from 'vitest';
import type { SpaceProject } from '../space/types';
import {
  MAX_VARIANTS,
  addVariant,
  defaultVariantName,
  projectFromSnapshot,
  removeVariant,
  renameVariant,
  restoreVariant,
  tallyVotes,
  variantLetter,
  voteFor
} from '../space/variants';

function makeProject(): SpaceProject {
  return {
    schemaVersion: 1,
    id: 'spc-test',
    name: 'Espace test',
    venue: { wallHeight: 2.6 } as never,
    runs: [
      {
        wall: 'n',
        panels: [{ id: 'pan-1' }]
      } as never
    ],
    stands: [],
    tour: { waypoints: [] } as never,
    views: [],
    ambience: 'studio' as never,
    assets: [],
    furniture: [],
    freePanels: [],
    updatedAt: '2026-12-29T10:00:00.000Z',
    share: { shareId: 'ABCDEFGHIJKLMNOP', publishedAt: '2026-12-29T09:00:00.000Z', version: 2 },
    shareOptions: { role: 'guest', watermark: 'TEST' }
  };
}

describe('variantes A/B/C et votes (phase 6)', () => {
  it('crée jusqu’à trois variantes nommées A, B, C', () => {
    expect(MAX_VARIANTS).toBe(3);
    expect(variantLetter(0)).toBe('A');
    expect(variantLetter(1)).toBe('B');
    expect(variantLetter(2)).toBe('C');
    expect(defaultVariantName(1)).toBe('Variante B');
    let project = makeProject();
    let result = addVariant(project, ' Salon clair ');
    expect(result.added).toBe(true);
    expect(result.project.variants).toHaveLength(1);
    expect(result.project.variants?.[0].name).toBe('Salon clair');
    expect(result.project.variants?.[0].snapshot.name).toBe('Espace test');
    expect(result.project.variants?.[0].snapshot.runs).toHaveLength(1);
    project = result.project;
    result = addVariant(project);
    expect(result.added).toBe(true);
    expect(result.project.variants?.[1].name).toBe('Variante B');
    project = result.project;
    project = addVariant(project).project;
    const full = addVariant(project);
    expect(full.added).toBe(false);
    expect(full.project.variants).toHaveLength(3);
  });

  it('renomme et retire une variante', () => {
    let project = addVariant(makeProject()).project;
    const id = project.variants![0].id;
    project = renameVariant(project, id, 'Version nuit');
    expect(project.variants?.[0].name).toBe('Version nuit');
    project = renameVariant(project, id, '   ');
    expect(project.variants?.[0].name).toBe('Version nuit');
    project = removeVariant(project, id);
    expect(project.variants).toHaveLength(0);
  });

  it('réapplique une variante au brouillon en gardant le lien et les options', () => {
    let project = makeProject();
    project = addVariant(project).project;
    const id = project.variants![0].id;
    // Le brouillon change après l'enregistrement de la variante
    project = { ...project, name: 'Espace modifié', furniture: [] };
    const restored = restoreVariant(project, id);
    expect(restored.name).toBe('Espace modifié');
    expect(restored.runs).toHaveLength(1);
    expect(restored.share?.shareId).toBe('ABCDEFGHIJKLMNOP');
    expect(restored.shareOptions?.watermark).toBe('TEST');
    expect(restored.variants).toHaveLength(1);
    expect(restored.updatedAt).not.toBe(project.updatedAt);
    expect(restoreVariant(project, 'inconnue')).toBe(project);
  });

  it('enregistre un seul vote par auteur et compte les suffrages', () => {
    const variants = [
      { id: 'va', name: 'Variante A' },
      { id: 'vb', name: 'Variante B' }
    ];
    let votes = voteFor([], 'va', 'Awa', '2026-12-29T10:00:00.000Z');
    votes = voteFor(votes, 'va', 'Kossi', '2026-12-29T10:05:00.000Z');
    expect(tallyVotes(votes, variants)).toEqual([
      { variantId: 'va', name: 'Variante A', count: 2, voters: ['Awa', 'Kossi'] },
      { variantId: 'vb', name: 'Variante B', count: 0, voters: [] }
    ]);
    votes = voteFor(votes, 'vb', 'Awa', '2026-12-29T10:10:00.000Z');
    expect(votes).toHaveLength(2);
    expect(tallyVotes(votes, variants)[0].count).toBe(1);
    expect(tallyVotes(votes, variants)[1]).toEqual({
      variantId: 'vb',
      name: 'Variante B',
      count: 1,
      voters: ['Awa']
    });
    expect(voteFor(undefined, 'va', '  ', '2026-12-29T10:00:00.000Z')[0].author).toBe('Client');
  });

  it('reconstruit un projet éditable depuis un instantané', () => {
    const project = makeProject();
    const variant = addVariant(project).project.variants![0];
    const copy = projectFromSnapshot(variant.snapshot, 'spc-copy', 'Copie');
    expect(copy.id).toBe('spc-copy');
    expect(copy.name).toBe('Copie');
    expect(copy.runs).toHaveLength(1);
    expect(copy.share).toBeUndefined();
    expect(copy.variants).toBeUndefined();
    expect(copy.shareOptions).toBeUndefined();
  });
});
