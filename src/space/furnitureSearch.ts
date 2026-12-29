// Recherche dans le catalogue d'éléments : libellés, descriptions et synonymes.
// Insensible aux accents et à la casse, multi-mots (tous les mots doivent correspondre),
// pluriel simple toléré (« plantes » trouve « Grande plante »).
import { FURNITURE_ORDER, FURNITURE_SPECS } from './furniture';
import type { FurnitureKind } from './types';

export function normalizeSearch(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const GROUP_LABELS: Record<string, string> = {
  mobilier: 'mobilier meuble rangement',
  scene: 'scene figuration spectacle',
  decor: 'deco suspension decoration',
  circulation: 'circulation sol chemin'
};

export const KIND_SEARCH_KEYWORDS: Record<FurnitureKind, string> = {
  table: 'table chaises repas banquet',
  shelf: 'etagere presentoir rangement',
  counter: 'comptoir caisse accueil',
  vitrine: 'vitrine presentoir verre exposition',
  cube: 'cube lettre logo caisson',
  pillar: 'pilier colonne totem signaletique',
  buffet: 'buffet nappe service repas restauration',
  bench: 'banc assise siege place',
  paillote: 'paillote kiosque paille chaume',
  arche: 'arche portail portique entree',
  stage: 'estrade podium scene spectacle',
  screen: 'ecran led tv mur image moniteur',
  speaker: 'enceinte sono son baffle hp',
  bike: 'velo bicyclette',
  foosball: 'babyfoot football table',
  swing: 'balancoire',
  figure: 'figurant personne femme homme enfant ado silhouette mannequin figurine',
  flowerpot: 'pot fleurs jardiniere plante fleuri bac',
  plant: 'plante vegetal feuillage feuille arbuste verte',
  bouquet: 'bouquet fleurs vase rose fleuri composition',
  tree: 'arbre vegetal feuillage ombre',
  palm: 'palmier tropique palme',
  parasol: 'parasol ombre soleil plage terrasse',
  lamp: 'lumiere lampadaire projecteur spot eclairage',
  garland: 'guirlande ampoules fanions lumineuse vegetale',
  kakemono: 'kakemono roll-up rollup en x mural toile banniere affiche',
  banner: 'logo suspendu banniere banderole',
  sign: 'lettrage lumineux lettres texte enseigne mot',
  star: 'logo lumineux etoile neon',
  carpet: 'tapis moquette entree',
  road: 'route chaussee bitume asphalte circulation',
  pavement: 'paves dalle allee parvis sol',
  grass: 'gazon pelouse herbe synthetique',
  stanchion: 'barriere corde pilier file attente',
  barrier: 'barriere visuel cloison'
};

export const FREE_PANEL_KEYWORDS = 'panneau libre cloison stand separateur mural';

function tokens(query: string): string[] {
  return normalizeSearch(query).split(' ').filter(Boolean);
}

function tokenMatches(haystack: string, token: string): boolean {
  if (haystack.includes(token)) return true;
  // Pluriel simple : « plantes » → « plante », « paves » → « pave ».
  if (token.length > 3 && token.endsWith('s') && haystack.includes(token.slice(0, -1))) {
    return true;
  }
  return false;
}

function kindHaystack(kind: FurnitureKind): string {
  const spec = FURNITURE_SPECS[kind];
  return normalizeSearch(
    [
      spec.label,
      spec.hint,
      spec.group,
      GROUP_LABELS[spec.group] ?? '',
      KIND_SEARCH_KEYWORDS[kind] ?? ''
    ].join(' ')
  );
}

function haystackMatches(haystack: string, tk: string[]): boolean {
  return tk.every((t) => tokenMatches(haystack, t));
}

/** Types correspondant à la recherche, dans l'ordre du catalogue. Vide → tout le catalogue. */
export function searchFurnitureKinds(query: string): FurnitureKind[] {
  const tk = tokens(query);
  if (tk.length === 0) return [...FURNITURE_ORDER];
  return FURNITURE_ORDER.filter((kind) => haystackMatches(kindHaystack(kind), tk));
}

/** Le panneau libre (tuile « Stand ») correspond-il à la recherche ? */
export function matchesFreePanel(query: string): boolean {
  const tk = tokens(query);
  if (tk.length === 0) return true;
  return haystackMatches(normalizeSearch(`Panneau libre ${FREE_PANEL_KEYWORDS}`), tk);
}
