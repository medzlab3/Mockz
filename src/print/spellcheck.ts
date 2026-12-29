/**
 * Correcteur orthographique léger pour les textes du studio Print
 * (commentaires, remarques BAT) : fautes courantes, répétitions, espaces et
 * ponctuation française, majuscules ; chaque alerte propose une correction.
 */

export interface SpellIssue {
  start: number;
  end: number;
  type: 'typo' | 'spacing' | 'punctuation' | 'repeat' | 'capital';
  message: string;
  /** Texte de remplacement quand une correction automatique existe. */
  replacement?: string;
  /** Libellé court du bouton de correction. */
  fixLabel?: string;
}

/** Fautes de frappe fréquentes (mot en minuscules → forme correcte). */
export const TYPO_DICTIONARY: Record<string, string> = {
  acceuil: 'accueil',
  activite: 'activité',
  categorie: 'catégorie',
  deuxieme: 'deuxième',
  edition: 'édition',
  evenement: 'événement',
  general: 'général',
  numero: 'numéro',
  premiere: 'première',
  publicite: 'publicité',
  qualite: 'qualité',
  securite: 'sécurité',
  societe: 'société',
  special: 'spécial',
  acceuillir: 'accueillir',
  aditionnel: 'additionnel',
  aparaitre: 'apparaître',
  apeller: 'appeler',
  appercu: 'aperçu',
  aprés: 'après',
  atravers: 'à travers',
  auqun: 'aucun',
  aurte: 'autre',
  beacoup: 'beaucoup',
  bientot: 'bientôt',
  bocoup: 'beaucoup',
  caractere: 'caractère',
  corespondance: 'correspondance',
  comerce: 'commerce',
  comunication: 'communication',
  cordiallement: 'cordialement',
  coulemment: 'coulamment',
  déja: 'déjà',
  developpement: 'développement',
  develloper: 'développer',
  diference: 'différence',
  diférent: 'différent',
  dimention: 'dimension',
  diponible: 'disponible',
  discution: 'discussion',
  eclairci: 'éclairci',
  eglement: 'également',
  epais: 'épais',
  equilibré: 'équilibré',
  evidement: 'évidemment',
  example: 'exemple',
  exellent: 'excellent',
  expedier: 'expédier',
  facon: 'façon',
  fenetre: 'fenêtre',
  generale: 'générale',
  immediatement: 'immédiatement',
  impresion: 'impression',
  independant: 'indépendant',
  interessant: 'intéressant',
  inversser: 'inverser',
  mercie: 'merci',
  necessaire: 'nécessaire',
  notement: 'notamment',
  occassion: 'occasion',
  particulié: 'particulier',
  peutetre: 'peut-être',
  plasse: 'place',
  précedement: 'précédemment',
  presentation: 'présentation',
  principalemnt: 'principalement',
  proffessionnel: 'professionnel',
  reclamation: 'réclamation',
  réspect: 'respect',
  separes: 'séparés',
  serie: 'série',
  seulment: 'seulement',
  specifique: 'spécifique',
  supper: 'souper',
  surtitre: 'sur-titre',
  telecharger: 'télécharger',
  tot: 'tôt',
  tres: 'très',
  vraiement: 'vraiment',
  voila: 'voilà',
};

const WORD_RE = /\p{L}+/gu;

function matchCase(original: string, suggestion: string): string {
  if (!original) return suggestion;
  if (original[0] === original[0].toUpperCase() && original[0] !== original[0].toLowerCase()) {
    return suggestion[0].toUpperCase() + suggestion.slice(1);
  }
  return suggestion;
}

interface RawIssue extends SpellIssue {}

/** Analyse un texte et renvoie les alertes triées, sans chevauchement. */
export function proofread(text: string): SpellIssue[] {
  const src = String(text ?? '');
  if (!src.trim()) return [];
  const issues: RawIssue[] = [];

  // 1. Mots du dictionnaire de fautes courantes
  for (const m of src.matchAll(WORD_RE)) {
    const word = m[0];
    const key = word.toLowerCase();
    const fix = TYPO_DICTIONARY[key];
    if (fix && fix.toLowerCase() !== key) {
      const start = m.index ?? 0;
      issues.push({
        start,
        end: start + word.length,
        type: 'typo',
        message: `« ${word} » : peut-être « ${matchCase(word, fix)} »`,
        replacement: matchCase(word, fix),
        fixLabel: `Corriger en « ${matchCase(word, fix)} »`
      });
    }
  }

  // 2. Mots répétés (« le le »)
  for (const m of src.matchAll(/\b([\p{L}’'-]+)(\s+)\1\b/giu)) {
    const start = m.index ?? 0;
    const first = m[1];
    const whole = m[0];
    issues.push({
      start,
      end: start + whole.length,
      type: 'repeat',
      message: `Mot répété : « ${first} ${first} »`,
      replacement: first,
      fixLabel: 'Supprimer le doublon'
    });
  }

  // 3. Espaces multiples
  for (const m of src.matchAll(/ {2,}/g)) {
    const start = m.index ?? 0;
    issues.push({
      start,
      end: start + m[0].length,
      type: 'spacing',
      message: 'Espaces en trop',
      replacement: ' ',
      fixLabel: 'Réduire à une espace'
    });
  }

  // 4. Espace manquante avant ; : ! ? (sauf « :// » et heures type 14:30)
  for (const m of src.matchAll(/(?<=[\p{L}\d»)”])([:;!?])(?!\/|\d)/gu)) {
    const start = m.index ?? 0;
    issues.push({
      start,
      end: start + 1,
      type: 'punctuation',
      message: `Espace avant « ${m[1]} »`,
      replacement: ` ${m[1]}`,
      fixLabel: `Ajouter une espace avant « ${m[1]} »`
    });
  }

  // 5. Espace en trop avant , .
  for (const m of src.matchAll(/ +([,.])/g)) {
    const start = m.index ?? 0;
    issues.push({
      start,
      end: start + m[0].length,
      type: 'punctuation',
      message: `Pas d’espace avant « ${m[1]} »`,
      replacement: m[1],
      fixLabel: `Coller « ${m[1]} »`
    });
  }

  // 6. Espace manquante après , ; : ou fin de phrase
  for (const m of src.matchAll(/([,;:])(?=[\p{L}])/gu)) {
    const start = m.index ?? 0;
    issues.push({
      start,
      end: start + 1,
      type: 'punctuation',
      message: `Espace après « ${m[1]} »`,
      replacement: `${m[1]} `,
      fixLabel: `Espacer après « ${m[1]} »`
    });
  }
  for (const m of src.matchAll(/([.!?])(?=[\p{Lu}])/gu)) {
    const start = m.index ?? 0;
    issues.push({
      start,
      end: start + 1,
      type: 'punctuation',
      message: 'Espace après la fin de phrase',
      replacement: `${m[1]} `,
      fixLabel: 'Espacer la phrase'
    });
  }

  // 7. Majuscule en début de phrase
  for (const m of src.matchAll(/(^|[.!?]\s+)([\p{Ll}])/gu)) {
    const start = (m.index ?? 0) + m[1].length;
    const up = m[2].toUpperCase();
    issues.push({
      start,
      end: start + 1,
      type: 'capital',
      message: 'Majuscule en début de phrase',
      replacement: up,
      fixLabel: `Mettre « ${up} »`
    });
  }

  issues.sort((a, b) => a.start - b.start || b.end - a.end);
  const out: SpellIssue[] = [];
  let lastEnd = -1;
  for (const it of issues) {
    if (it.start < lastEnd) continue;
    out.push(it);
    lastEnd = it.end;
    if (out.length >= 24) break;
  }
  return out;
}

/** Applique une correction et renvoie le nouveau texte. */
export function applySpellIssue(text: string, issue: SpellIssue): string {
  if (issue.replacement === undefined) return text;
  return text.slice(0, issue.start) + issue.replacement + text.slice(issue.end);
}

/** Applique une liste de corrections (de la fin vers le début). */
export function applyAllSpellIssues(text: string, issues: SpellIssue[]): string {
  let out = String(text ?? '');
  const sorted = [...issues].filter((i) => i.replacement !== undefined).sort((a, b) => b.start - a.start);
  for (const it of sorted) {
    out = out.slice(0, it.start) + (it.replacement as string) + out.slice(it.end);
  }
  return out;
}

/**
 * Correction automatique complète : repasse plusieurs fois pour traiter les
 * corrections en chaîne (une espace retirée peut révéler une espace manquante).
 */
export function autocorrect(text: string): string {
  let out = String(text ?? '');
  for (let pass = 0; pass < 5; pass += 1) {
    const issues = proofread(out);
    if (!issues.some((i) => i.replacement !== undefined)) break;
    const next = applyAllSpellIssues(out, issues);
    if (next === out) break;
    out = next;
  }
  return out;
}

/** Phrases types prêtes à l'emploi, par contexte. */
export const TEXT_SNIPPETS: Record<'comment' | 'batNotes', string[]> = {
  comment: [
    'Merci de remplacer ce visuel par la version haute définition.',
    'Pouvez-vous décaler cet élément vers le centre de la page ?',
    'Le texte doit être vérifié avant impression.',
    'Cette page est validée, rien à modifier.'
  ],
  batNotes: [
    'Tirage à 500 exemplaires, papier couché mat 350 g, finition pelliculage mat.',
    'Impression recto-verso, pliage au milieu, agrafage 2 points.',
    'Bleu de fond à remplacer par la teinte exacte de la charte.',
    'Rognage 2 mm après agrafage, exemplaires numérotés.'
  ]
};
