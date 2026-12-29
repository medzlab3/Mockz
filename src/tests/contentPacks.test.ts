import { describe, expect, it } from 'vitest';
import {
  CONTENT_PACKS,
  isKindUnlocked,
  lockedKinds,
  packById,
  packCountLabel,
  packForKind
} from '../space/contentPacks';
import { FURNITURE_ORDER } from '../space/furniture';

describe('packs de contenus premium (8.2)', () => {
  it('répartit 53 éléments de spécialité en six packs, tous connus du catalogue', () => {
    expect(CONTENT_PACKS).toHaveLength(6);
    const all = CONTENT_PACKS.flatMap((p) => p.kinds);
    expect(all).toHaveLength(53);
    expect(new Set(all).size).toBe(53);
    for (const kind of all) expect(FURNITURE_ORDER).toContain(kind);
    expect(packCountLabel(CONTENT_PACKS[0])).toBe('7 éléments');
    expect(packById('stage')?.name).toBe('Scène & spectacle');
    expect(packById('inconnu')).toBeNull();
  });

  it('garde le mobilier et l’accueil gratuits et verrouille les packs non débloqués', () => {
    const free = { pro: false, packs: [] };
    expect(isKindUnlocked('armchair', free)).toBe(true);
    expect(isKindUnlocked('sofa', free)).toBe(true);
    expect(isKindUnlocked('table', free)).toBe(true);
    expect(isKindUnlocked('barCounter', free)).toBe(false);
    expect(packForKind('truss')?.id).toBe('stage');
    expect(lockedKinds(free)).toHaveLength(53);
    const withFood = { pro: false, packs: ['food'] };
    expect(isKindUnlocked('barCounter', withFood)).toBe(true);
    expect(isKindUnlocked('truss', withFood)).toBe(false);
    expect(lockedKinds(withFood)).toHaveLength(46);
    const pro = { pro: true, packs: [] };
    expect(isKindUnlocked('truss', pro)).toBe(true);
    expect(lockedKinds(pro)).toHaveLength(0);
  });
});
