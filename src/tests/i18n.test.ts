import { describe, expect, it } from 'vitest';
import { detectLang, EN, getLang, normalizeLang, setLang, tr } from '../i18n';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    }
  };
}

describe('internationalisation FR / EN (7.6)', () => {
  it('détecte la langue : paramètre d’URL, préférence, navigateur, défaut français', () => {
    expect(detectLang({ search: 'en' })).toBe('en');
    expect(detectLang({ search: 'fr', nav: 'en-US' })).toBe('fr');
    expect(detectLang({ stored: 'en' })).toBe('en');
    expect(detectLang({ nav: 'en-US' })).toBe('en');
    expect(detectLang({ nav: 'de-DE' })).toBe('fr');
    expect(detectLang({})).toBe('fr');
    expect(normalizeLang('EN')).toBe('en');
    expect(normalizeLang('en-GB')).toBe('en');
    expect(normalizeLang('nordique')).toBe('fr');
  });

  it('mémorise la langue choisie', () => {
    const st = memoryStorage();
    expect(getLang(st)).toBe('fr');
    setLang('en', st);
    expect(getLang(st)).toBe('en');
  });

  it('traduit les textes du portail et remplace les variables', () => {
    expect(tr('fr', 'Commenter')).toBe('Commenter');
    expect(tr('en', 'Commenter')).toBe('Comments');
    expect(tr('en', 'Étapes')).toBe('Steps');
    expect(tr('en', 'Version {n}', { n: 3 })).toBe('Version 3');
    expect(tr('en', 'Vote enregistré pour {name}', { name: 'Variante A' })).toBe(
      'Vote saved for Variante A'
    );
    expect(tr('en', 'Variante {letter} affichée', { letter: 'B' })).toBe('Variant B shown');
    expect(tr('en', 'texte inconnu')).toBe('texte inconnu');
  });

  it('fournit une traduction anglaise pour chaque entrée', () => {
    for (const [fr, en] of Object.entries(EN)) {
      expect(fr.length).toBeGreaterThan(1);
      expect(en.length).toBeGreaterThan(1);
      expect(en.trim().length).toBeGreaterThan(1);
    }
  });
});
