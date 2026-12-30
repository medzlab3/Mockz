import { describe, expect, it } from 'vitest';
import { STUDIO_EN, STUDIO_EN_TEMPLATES } from '../i18nStudio';
import { translateStudioText } from '../i18nDom';

describe('traduction du studio (7.6b)', () => {
  it('traduit les libellés courants du studio et du catalogue', () => {
    expect(translateStudioText('Ajouter un élément')).toBe('Add an item');
    expect(translateStudioText('  Calques  ')).toBe('  Layers  ');
    expect(STUDIO_EN['Étagère']).toBe('Shelf');
    expect(STUDIO_EN['Tapis']).toBe('Carpet');
    expect(STUDIO_EN['Partager']).toBe('Share');
    expect(STUDIO_EN['Vue unique']).toBe('Single view');
  });

  it('traduit les gabarits avec variables et la scène 3D', () => {
    expect(translateStudioText('Ajouter une zone « Accueil »')).toBe('Add a “Accueil” zone');
    expect(translateStudioText('Afficher la vue Haut')).toBe('Show view Haut');
    expect(translateStudioText('Scène 3D : 0 panneau mural, 2 items de mobilier.')).toBe(
      '3D scene: 0 wall panels, 2 furniture items.'
    );
    expect(translateStudioText('Scène 3D : 1 panneau mural, 1 item de mobilier, 1 élément sélectionné.')).toBe(
      '3D scene: 1 wall panel, 1 furniture item, 1 selected item.'
    );
    expect(STUDIO_EN_TEMPLATES.length).toBeGreaterThan(100);
    expect(translateStudioText('0 personne pour 13 places debout (1,5 m² par personne).')).toBe(
      '0 persons for 13 standing places (1,5 m² per person).'
    );
    expect(translateStudioText('1 issue · 0,90 m de passage pour 0,90 m requis (effectif 13).')).toBe(
      '1 exit · 0,90 m passage for 0,90 m required (headcount 13).'
    );
  });

  it('laisse intacts les textes inconnus ou les noms propres', () => {
    expect(translateStudioText('Mockz')).toBeNull();
    expect(translateStudioText('MV Fix')).toBeNull();
    expect(translateStudioText('   ')).toBeNull();
  });
});
