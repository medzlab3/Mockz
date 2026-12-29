// ─────────────────────────────────────────────────────────────
//  Internationalisation FR / EN du portail client.
//  Les textes sources restent en français dans le code ; la table
//  EN fournit la traduction anglaise par correspondance exacte.
// ─────────────────────────────────────────────────────────────

export type Lang = 'fr' | 'en';

export const LANG_KEY = 'mockz_lang';

export function normalizeLang(raw: unknown): Lang {
  const v = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return v === 'en' || v.startsWith('en-') ? 'en' : v === 'fr' || v.startsWith('fr-') ? 'fr' : 'fr';
}

export function detectLang(opts: {
  search?: string | null;
  stored?: string | null;
  nav?: string | null;
} = {}): Lang {
  if (opts.search) {
    const clean = opts.search.trim().toLowerCase();
    if (clean === 'fr' || clean === 'en') return clean;
  }
  if (opts.stored) {
    const s = opts.stored.trim().toLowerCase();
    if (s === 'fr' || s === 'en') return s;
  }
  if (opts.nav && /^en\b/i.test(opts.nav)) return 'en';
  return 'fr';
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

export function getLang(storage?: StorageLike | null): Lang {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    return detectLang({ stored: st?.getItem(LANG_KEY) ?? null });
  } catch {
    return 'fr';
  }
}

export function setLang(lang: Lang, storage?: StorageLike | null): void {
  try {
    const st = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
    st?.setItem(LANG_KEY, normalizeLang(lang));
  } catch {
    /* ignore */
  }
}

export const EN: Record<string, string> = {
  'Préparation de votre espace…': 'Preparing your space…',
  'Lien indisponible': 'Link unavailable',
  'Réessayer': 'Try again',
  'Retour à l’éditeur': 'Back to editor',
  'Ouvrir Mockz': 'Open Mockz',
  'Ce lien a expiré': 'This link has expired',
  'Demandez un nouveau lien à votre interlocuteur.': 'Ask your contact for a new link.',
  'Espace protégé': 'Protected space',
  'Saisissez le mot de passe communiqué avec le lien pour ouvrir « {name} ».':
    'Enter the password sent with the link to open “{name}”.',
  'votre espace': 'your space',
  'Mot de passe': 'Password',
  'Mot de passe incorrect.': 'Incorrect password.',
  'Ouvrir l’espace': 'Open space',
  'Aperçu local': 'Local preview',
  'Version {n}': 'Version {n}',
  'Commenter': 'Comments',
  'Étapes': 'Steps',
  'Valider le BAT': 'Approve proof',
  'BAT validé': 'Proof approved',
  'Copie éditable': 'Editable copy',
  'Parcours': 'POV tour',
  'Général': 'General',
  'Touchez un panneau pour y accrocher votre commentaire.': 'Tap a panel to pin your comment.',
  'Touchez un panneau (pas un mur).': 'Tap a panel (not a wall).',
  'Publiée': 'Published',
  'Voter pour': 'Vote for',
  'Variante {letter} affichée': 'Variant {letter} shown',
  'Version publiée affichée': 'Published version shown',
  'Validation par étape': 'Step approval',
  '{done} sur {total} étapes validées': '{done} of {total} steps approved',
  'Votre nom': 'Your name',
  'Optionnel': 'Optional',
  'En attente de validation': 'Awaiting approval',
  'Validée par': 'Approved by',
  'Valider': 'Approve',
  'Validée': 'Approved',
  'Fermer': 'Close',
  'Chaque étape validée est enregistrée avec votre nom et l’heure, et reprise dans le récapitulatif des retours.':
    'Each approved step is saved with your name and time, and included in the feedback summary.',
  'Nouveau commentaire': 'New comment',
  'Commentaire': 'Comment',
  'Votre remarque sur ce panneau…': 'Your note on this panel…',
  'Annuler': 'Cancel',
  'Envoyer le commentaire': 'Send comment',
  'Commentaire ajouté': 'Comment added',
  'Vote enregistré pour {name}': 'Vote saved for {name}',
  'Étape validée : {label}': 'Step approved: {label}',
  'Copie éditable téléchargée': 'Editable copy downloaded',
  'Copie impossible pour le moment.': 'Copy unavailable right now.',
  'Espace actualisé': 'Space refreshed',
  'Vote non enregistré. Réessayez.': 'Vote not saved. Try again.',
  'Validation non enregistrée. Réessayez.': 'Approval not saved. Try again.',
  'Commentaires': 'Comments',
  'Aucun commentaire pour l’instant': 'No comments yet',
  'Résolu': 'Resolved',
  'Épingler sur un panneau': 'Pin on a panel',
  'Touchez un panneau dans la vue 3D…': 'Tap a panel in the 3D view…',
  'Bon à tirer': 'Proof approval',
  'Bon à tirer validé': 'Proof approved',
  'Version': 'Version',
  'Notes': 'Notes',
  'Notes ou réserves (optionnel)': 'Notes or reservations (optional)',
  'Valider le bon à tirer': 'Approve proof',
  'Haut': 'Top',
  'Face': 'Front',
  'Entrée': 'Entrance',
  'Dos': 'Back',
  'Perspective': 'Perspective',
  'Drone': 'Drone',
  'Immersion': 'Walkthrough',
  'Vue {label}': 'View {label}',
  'Votre maquette en 3D': 'Your 3D mockup',
  'Glissez pour tourner autour de l’espace, pincez ou molette pour zoomer.':
    'Drag to orbit around the space, pinch or scroll to zoom.',
  'Choisissez une vue dans la barre : Perspective, Entrée, Drone.':
    'Pick a view in the bar: Perspective, Entrance, Drone.',
  'Commentez un panneau, puis validez le bon à tirer quand tout vous convient.':
    'Comment on a panel, then approve the proof once everything suits you.',
  'Compris, voir la maquette': 'Got it, show the mockup'
};

/** Traduit un texte français (source) vers la langue demandée, avec variables {clé}. */
export function tr(lang: Lang, fr: string, vars?: Record<string, string | number>): string {
  const template = lang === 'en' ? EN[fr] ?? fr : fr;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, key: string) =>
    key in vars ? String(vars[key]) : m
  );
}
