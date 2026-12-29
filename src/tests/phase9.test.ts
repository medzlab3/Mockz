import { describe, expect, it } from 'vitest';
import {
  highlightParts,
  orderCommandsWithRecents,
  pushRecentCommand,
  readRecentCommands,
  resultCountLabel
} from '../space/palette';
import { alignBoxesX, distributeBoxes, distributeBoxesGaps, type AlignBox } from '../space/align';
import { clampToVenue, snapPlacementWithGuide, snapToNeighbors } from '../space/snap';
import { applyMarqueeSelection, itemInMarquee, marqueeModeFor } from '../space/marquee';
import {
  dissolveGroup,
  groupName,
  lockedGroupIds,
  moveGroup,
  renameGroup,
  setGroupLocked,
  groupMembers
} from '../space/groups';
import { moveItem, orderKindsByFavorites, orderKindsWithRecents, removeItem } from '../space/libraryOrder';
import type { ResolvedVenue } from '../space/geometry/room';
import type { SpaceProject } from '../space/types';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    }
  };
}

const rectVenue: ResolvedVenue = {
  shape: 'rect',
  width: 6,
  depth: 4,
  height: 2.6,
  area: 24
} as unknown as ResolvedVenue;
const circleVenue: ResolvedVenue = {
  shape: 'circle',
  radius: 3,
  height: 2.6,
  area: Math.PI * 9
} as unknown as ResolvedVenue;

describe('palette (9.1)', () => {
  it('place les commandes récentes en tête et mémorise les récents', () => {
    const st = memoryStorage();
    const cmds = [
      { id: 'a', group: 'G', label: 'Ajouter plante' },
      { id: 'b', group: 'G', label: 'Étape suivante' },
      { id: 'c', group: 'G', label: 'Exporter image' }
    ];
    expect(orderCommandsWithRecents(cmds, ['c', 'a']).map((c) => c.id)).toEqual(['c', 'a', 'b']);
    pushRecentCommand('b', st);
    pushRecentCommand('c', st);
    pushRecentCommand('b', st);
    expect(readRecentCommands(st)).toEqual(['b', 'c']);
    expect(resultCountLabel(1)).toBe('1 résultat');
    expect(resultCountLabel(3)).toBe('3 résultats');
  });

  it('surligne les termes trouvés sans tenir compte des accents ni de la casse', () => {
    const parts = highlightParts('Ajouter : Kakémono', 'kakemono');
    expect(parts.map((p) => p.text).join('')).toBe('Ajouter : Kakémono');
    expect(parts.some((p) => p.hit && p.text === 'Kakémono')).toBe(true);
    expect(highlightParts('Étape suivante', 'etape').some((p) => p.hit && p.text === 'Étape')).toBe(true);
    expect(highlightParts('Texte', '')).toEqual([{ text: 'Texte', hit: false }]);
    const multi = highlightParts('Vue enregistrée', 'vue regist');
    expect(multi.filter((p) => p.hit).length).toBeGreaterThanOrEqual(2);
  });
});

describe('alignement et répartition (9.2)', () => {
  const boxes: AlignBox[] = [
    { id: 'a', x: 0, z: 0, width: 2, depth: 1 },
    { id: 'b', x: 3, z: 2, width: 1, depth: 1 },
    { id: 'c', x: 5, z: 4, width: 2, depth: 2 }
  ];

  it('aligne sur le dernier élément comme référence', () => {
    const centers = alignBoxesX(boxes, 'center', 'b');
    expect(centers).toEqual({ a: 3, b: 3, c: 3 });
    const starts = alignBoxesX(boxes, 'start', 'b');
    // bord gauche de b = 2.5 → a (largeur 2) se centre à 3.5, c (largeur 2) à 3.5
    expect(starts).toEqual({ a: 3.5, b: 3, c: 3.5 });
    // sans référence : comportement d'origine (aligné sur l'ensemble)
    expect(alignBoxesX(boxes, 'center')).toEqual({ a: 2.5, b: 2.5, c: 2.5 });
  });

  it('répartit avec des intervalles d’air égaux entre les bords', () => {
    const gap = distributeBoxesGaps(boxes, 'x');
    // premier reste à 0, dernier reste à 5 ; bords : 1..6, total tailles 5 → 2 intervalles de 0.5
    expect(gap.a).toBe(0);
    expect(gap.c).toBe(5);
    // bords : a occupe -1..1, c occupe 4..6, b (largeur 1) au centre 2.5 → air de 1 de chaque côté
    expect(gap.b).toBe(2.5);
    // la répartition par centres reste disponible
    expect(distributeBoxes(boxes, 'x')).toEqual({ a: 0, b: 2.5, c: 5 });
  });
});

describe('aimant : voisins, repère et bornage (9.3, 9.7)', () => {
  it('accroche au centre ou au contact bord à bord et donne le repère', () => {
    const others = [{ x: 1, z: 0, width: 2, depth: 1 }];
    // centre décalé de 6 cm → accroché sur le centre (x = 1)
    const c = snapToNeighbors(1.06, 2, 1, 1, others);
    expect(c.x).toBe(1);
    expect(c.guideX).toBe(1);
    // bord droit de l'autre (2) et élément de largeur 1 → contact à 2.5 ; proche → accroché
    const edge = snapToNeighbors(2.45, 2, 1, 1, others);
    expect(edge.x).toBe(2.5);
    // trop loin : rien ne bouge
    const far = snapToNeighbors(4, 2, 1, 1, others);
    expect(far).toEqual({ x: 4, z: 2, guideX: null, guideZ: null });
  });

  it('combine aimant murs/grille et accrochage aux objets avec guide', () => {
    const res = snapPlacementWithGuide(rectVenue, 2.44, 0, 1, 1, true, [
      { x: 2, z: 1, width: 2, depth: 1 }
    ]);
    expect(res.x).toBe(2.5);
    expect(res.guideX).toBe(2);
    // désactivé : position brute, pas de guide
    const off = snapPlacementWithGuide(rectVenue, 2.44, 0, 1, 1, false, [{ x: 2, z: 1, width: 2, depth: 1 }]);
    expect(off).toEqual({ x: 2.44, z: 0, guideX: null, guideZ: null });
  });

  it('ramène un dépôt dans l’enceinte (rectangle et cercle)', () => {
    expect(clampToVenue(rectVenue, 10, -8, 1, 1)).toEqual({ x: 2.5, z: -1.5 });
    const c = clampToVenue(circleVenue, 10, 0, 1, 1);
    expect(c.x).toBe(2.5);
    expect(c.z).toBe(0);
    // déjà dedans : inchangé
    expect(clampToVenue(rectVenue, 0.5, 0.5, 1, 1)).toEqual({ x: 0.5, z: 0.5 });
  });
});

describe('sélection par rectangle (9.6)', () => {
  it('prend en compte un élément dont un coin entre dans le rectangle', () => {
    const item = {
      type: 'furniture' as const,
      id: 'f1',
      x: 0,
      z: 0,
      width: 2,
      depth: 1,
      points: [
        { x: 500, y: 500 }, // centre hors rectangle
        { x: 40, y: 40 } // coin dans le rectangle
      ]
    };
    expect(itemInMarquee(item, { x1: 0, y1: 0, x2: 100, y2: 100 })).toBe(true);
    expect(itemInMarquee(item, { x1: 200, y1: 200, x2: 300, y2: 300 })).toBe(false);
  });

  it('gère remplacement, ajout et soustraction (Alt)', () => {
    const current = [
      { type: 'furniture', id: 'a' },
      { type: 'freePanel', id: 'b' }
    ];
    const hits = [{ type: 'furniture', id: 'b' }, { type: 'furniture', id: 'c' }];
    expect(applyMarqueeSelection(current, hits, 'replace')).toEqual([
      { type: 'furniture', id: 'b' },
      { type: 'furniture', id: 'c' }
    ]);
    expect(applyMarqueeSelection(current, hits, 'add')).toEqual([
      { type: 'furniture', id: 'a' },
      { type: 'freePanel', id: 'b' },
      { type: 'furniture', id: 'b' },
      { type: 'furniture', id: 'c' }
    ]);
    expect(applyMarqueeSelection(current, [{ type: 'freePanel', id: 'b' }], 'subtract')).toEqual([
      { type: 'furniture', id: 'a' }
    ]);
    expect(marqueeModeFor(false, true)).toBe('subtract');
    expect(marqueeModeFor(true, false)).toBe('add');
    expect(marqueeModeFor(false, false)).toBe('replace');
  });
});

describe('groupes (9.5)', () => {
  const project = {
    furniture: [
      { id: 'f1', groupId: 'g1', x: 0, z: 0 },
      { id: 'f2', groupId: 'g1', x: 2, z: 0 },
      { id: 'f3', groupId: null, x: 5, z: 5 }
    ],
    freePanels: [{ id: 'p1', groupId: 'g1', x: 1, z: 3 }],
    groupMeta: {}
  } as unknown as SpaceProject;

  it('nomme, verrouille et déplace un groupe', () => {
    let next = renameGroup(project, 'g1', '  Coin bar  ') as SpaceProject;
    expect(groupName(next, 'g1')).toBe('Coin bar');
    expect(groupMembers(next, 'g1')).toHaveLength(3);
    next = moveGroup(next, 'g1', 1, -0.5) as SpaceProject;
    expect(next.furniture[0]).toMatchObject({ x: 1, z: -0.5 });
    expect(next.furniture[2]).toMatchObject({ x: 5, z: 5 });
    next = setGroupLocked(next, 'g1', true) as SpaceProject;
    const blocked = moveGroup(next, 'g1', 3, 3) as SpaceProject;
    expect(blocked.furniture[0]).toMatchObject({ x: 1, z: -0.5 });
    expect([...lockedGroupIds(next, ['f1', 'f3'])].sort()).toEqual(['f1']);
  });

  it('dissout le groupe en gardant les éléments', () => {
    const next = dissolveGroup(project, 'g1');
    expect(next.furniture.map((f) => f.id)).toEqual(['f1', 'f2', 'f3']);
    expect(next.furniture.every((f) => !f.groupId)).toBe(true);
    expect(next.freePanels).toHaveLength(1);
    expect(next.freePanels[0].groupId).toBeNull();
  });
});

describe('bibliothèque : derniers ajouts et favoris (9.4)', () => {
  it('met les derniers ajouts en tête sans doublon', () => {
    const order = ['table', 'chaise', 'plante', 'bar'];
    expect(orderKindsWithRecents(order, ['plante', 'table', 'inconnu'])).toEqual([
      'plante',
      'table',
      'chaise',
      'bar'
    ]);
    expect(orderKindsWithRecents(order, [])).toEqual(order);
  });

  it('ordonne les favoris et les déplace', () => {
    expect(orderKindsByFavorites(['a', 'b', 'c'], ['c', 'a'])).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveItem(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveItem(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(removeItem(['a', 'b', 'c'], 'b')).toEqual(['a', 'c']);
  });
});
