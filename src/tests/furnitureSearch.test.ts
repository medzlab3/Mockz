import { describe, expect, it } from 'vitest';
import { FURNITURE_ORDER } from '../space/furniture';
import {
  matchesFreePanel,
  normalizeSearch,
  searchFurnitureKinds
} from '../space/furnitureSearch';

describe('recherche du catalogue d’éléments', () => {
  it('normalise accents, majuscules et pluriels', () => {
    expect(normalizeSearch('  Kakémono  ÉCRAN ')).toBe('kakemono ecran');
    expect(normalizeSearch('Roll-up')).toBe('roll up');
  });

  it('sans recherche, renvoie tout le catalogue dans l’ordre', () => {
    expect(searchFurnitureKinds('')).toEqual(FURNITURE_ORDER);
    expect(searchFurnitureKinds('   ')).toEqual(FURNITURE_ORDER);
  });

  it('trouve par libellé, sans accent ni majuscule', () => {
    expect(searchFurnitureKinds('kakemono')).toContain('kakemono');
    expect(searchFurnitureKinds('ECRAN')).toContain('screen');
    expect(searchFurnitureKinds('velo')).toContain('bike');
    expect(searchFurnitureKinds('grande plante')).toEqual(['plant']);
  });

  it('trouve par synonyme et tolère le pluriel', () => {
    expect(searchFurnitureKinds('podium')).toContain('stage');
    expect(searchFurnitureKinds('pelouse')).toContain('grass');
    expect(searchFurnitureKinds('plantes')).toContain('plant');
    expect(searchFurnitureKinds('paves')).toContain('pavement');
    expect(searchFurnitureKinds('roll-up')).toContain('kakemono');
    expect(searchFurnitureKinds('tv')).toContain('screen');
    expect(searchFurnitureKinds('fleurs')).toEqual(
      expect.arrayContaining(['bouquet', 'flowerpot'])
    );
  });

  it('exige tous les mots et renvoie vide sans correspondance', () => {
    expect(searchFurnitureKinds('pot fleurs')).toContain('flowerpot');
    expect(searchFurnitureKinds('pot fleurs')).not.toContain('bench');
    expect(searchFurnitureKinds('zzz introuvable')).toEqual([]);
  });

  it('inclut le panneau libre quand la requête correspond', () => {
    expect(matchesFreePanel('')).toBe(true);
    expect(matchesFreePanel('panneau')).toBe(true);
    expect(matchesFreePanel('cloison libre')).toBe(true);
    expect(matchesFreePanel('plante')).toBe(false);
  });
});
