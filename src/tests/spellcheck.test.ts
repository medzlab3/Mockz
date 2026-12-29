import { describe, expect, it } from 'vitest';
import {
  TEXT_SNIPPETS,
  TYPO_DICTIONARY,
  applyAllSpellIssues,
  applySpellIssue,
  autocorrect,
  proofread
} from '../print/spellcheck';

describe('correcteur orthographique', () => {
  it('signale une faute courante et propose la correction en gardant la casse', () => {
    const issues = proofread('Bienvenue à l’acceuil du salon.');
    const typo = issues.find((i) => i.type === 'typo');
    expect(typo).toBeDefined();
    expect(typo?.replacement).toBe('accueil');
    const fixed = applySpellIssue('Bienvenue à l’acceuil du salon.', typo!);
    expect(fixed).toBe('Bienvenue à l’accueil du salon.');
    const upper = proofread('Acceuil chaleureux');
    expect(upper.find((i) => i.type === 'typo')?.replacement).toBe('Accueil');
    expect(Object.keys(TYPO_DICTIONARY).length).toBeGreaterThan(40);
  });

  it('repère les mots répétés, les espaces multiples et la ponctuation française', () => {
    const repeat = proofread('Le le stand est prêt');
    expect(repeat.some((i) => i.type === 'repeat' && i.replacement === 'Le')).toBe(true);
    const spaces = proofread('Bonjour  tout le monde');
    expect(spaces.some((i) => i.type === 'spacing' && i.replacement === ' ')).toBe(true);
    const colon = proofread('Titre: le salon');
    const colonIssue = colon.find((i) => i.type === 'punctuation' && i.message.includes('avant « : »'));
    expect(colonIssue?.replacement).toBe(' :');
    expect(applySpellIssue('Titre: le salon', colonIssue!)).toBe('Titre : le salon');
    const comma = proofread('Oui , bien sûr');
    expect(comma.some((i) => i.type === 'punctuation' && i.replacement === ',')).toBe(true);
    const afterComma = proofread('Oui,merci');
    expect(afterComma.some((i) => i.type === 'punctuation' && i.replacement === ', ')).toBe(true);
    const sentence = proofread('Première phrase.Deuxième phrase');
    expect(sentence.some((i) => i.replacement === '. ')).toBe(true);
  });

  it('n’accuse pas les heures, les URL et les textes corrects', () => {
    expect(proofread('Rendez-vous à 14:30 sur https://exemple.fr')).toEqual([]);
    expect(proofread('Titre : le salon, demain !')).toEqual([]);
    expect(proofread('')).toEqual([]);
    expect(proofread('   ')).toEqual([]);
  });

  it('corrige la majuscule en début de phrase et applique tout d’un coup', () => {
    const text = 'bonjour  ,acceuil le le salon';
    const issues = proofread(text);
    expect(issues.some((i) => i.type === 'capital')).toBe(true);
    const all = applyAllSpellIssues(text, issues);
    expect(all).not.toContain('acceuil');
    expect(all).not.toContain('le le');
    expect(all.startsWith('B')).toBe(true);
    // Les corrections ne se chevauchent pas.
    for (let i = 1; i < issues.length; i += 1) {
      expect(issues[i].start).toBeGreaterThanOrEqual(issues[i - 1].end);
    }
    // Correction complète : les corrections en chaîne sont toutes appliquées.
    const fixed = autocorrect('Bonjour  ,acceuil le le salon. Titre: edition 2027');
    expect(fixed).toBe('Bonjour, accueil le salon. Titre : édition 2027');
    expect(proofread(fixed)).toEqual([]);
    expect(autocorrect(fixed)).toBe(fixed);
  });

  it('propose des phrases types pour les commentaires et les remarques BAT', () => {
    expect(TEXT_SNIPPETS.comment.length).toBeGreaterThanOrEqual(3);
    expect(TEXT_SNIPPETS.batNotes.length).toBeGreaterThanOrEqual(3);
    expect(TEXT_SNIPPETS.batNotes.some((s) => /exemplaires/.test(s))).toBe(true);
  });
});
