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
  counter: 'comptoir caisse accueil droit courbe',
  vitrine: 'vitrine presentoir verre exposition',
  cube: 'cube lettre logo caisson',
  pillar: 'pilier colonne totem signaletique',
  buffet: 'buffet nappe service repas restauration',
  bench: 'banc assise siege place',
  paillote: 'paillote kiosque paille chaume',
  arche: 'arche portail portique entree ronde plein cintre',
  stage: 'estrade podium scene spectacle ronde',
  screen: 'ecran led tv mur image moniteur',
  speaker: 'enceinte sono son baffle hp',
  bike: 'velo bicyclette',
  foosball: 'babyfoot football table',
  swing: 'balancoire',
  figure: 'figurant personne femme homme enfant ado fille garcon personne agee senior fauteuil roulant serveur barman agent securite hotesse photographe poussette couple groupe silhouette mannequin figurine',
  flowerpot: 'pot fleurs jardiniere plante fleuri bac',
  plant: 'plante vegetal feuillage feuille arbuste verte',
  bouquet: 'bouquet fleurs vase rose fleuri composition',
  tree: 'arbre vegetal feuillage ombre',
  palm: 'palmier tropique palme',
  parasol: 'parasol ombre soleil plage terrasse',
  lamp: 'lumiere lampadaire projecteur spot eclairage',
  garland: 'guirlande ampoules fanions lumineuse vegetale',
  kakemono: 'kakemono roll-up rollup en x mural toile banniere affiche double face verso',
  banner: 'logo suspendu banniere banderole',
  sign: 'lettrage lumineux lettres texte enseigne mot',
  star: 'logo lumineux etoile neon',
  carpet: 'tapis moquette entree imprimable visuel personnalise',
  road: 'route chaussee bitume asphalte circulation',
  pavement: 'paves dalle allee parvis sol',
  grass: 'gazon pelouse herbe synthetique bordure',
  stanchion: 'barriere corde pilier file attente',
  barrier: 'barriere visuel cloison',
  // ── Catalogue étendu (phase 5) ──
  armchair: 'fauteuil assise salon accueil coussin',
  sofa: 'canape salon lounge assise',
  pouf: 'pouf assise souple salon',
  stool: 'tabouret haut bar comptoir repose-pieds',
  highTable: 'table haute mange-debout cocktail',
  lowTable: 'table basse lounge salon',
  sideTable: 'table appoint petite table',
  cornerCounter: 'comptoir angle caisse accueil L',
  brochureRack: 'porte-brochures depliant presentoir flyers',
  rack: 'portant vetements tringle dressing',
  mannequin: 'mannequin buste vitrine presentation',
  posTerminal: 'caisse tpe terminal paiement encaissement',
  fridge: 'frigo refrigerateur reserve froid',
  displayFridge: 'vitrine refrigeree boissons froid',
  coffeeMachine: 'machine cafe espresso bar',
  waterFountain: 'fontaine eau bonbonne pause',
  bin: 'corbeille poubelle dechets',
  extinguisher: 'extincteur securite incendie',
  stepStool: 'escabeau marches pliant',
  screenWall: 'cloison ajouree lattes separateur',
  pictureRail: 'cimaise rail tableaux accrochage',
  barCounter: 'comptoir bar buffet boisson',
  beerTower: 'tireuse biere pression robinet',
  chafingDish: 'chafing dish bain-marie rechaud buffet',
  iceBin: 'bac glace glaçons inox',
  cakeStand: 'presentoir gateaux patisserie cloche',
  menuBoard: 'ardoise menu carte tableau craie',
  candyFloss: 'barbe a papa sucre machine',
  platform: 'praticable estrade modulaire scene',
  stairs: 'escalier marches estrade scene',
  truss: 'truss treillis portique lyres projecteurs scene',
  micStand: 'micro pied chant prise de parole',
  mixer: 'table mixage console son sono',
  curtain: 'rideau scene plis tringle',
  backdrop: 'fond scene toile fond de scene',
  discoBall: 'boule facettes disco soiree',
  smokeMachine: 'machine fumee brouillard spectacle',
  logoProjector: 'projecteur logo lumiere gobo',
  projectionScreen: 'ecran projection trepied toile',
  gazebo: 'tonnelle kiosque exterieur toit pyramidal',
  marquee: 'chapiteau tente exterieur evenement',
  cornhole: 'cornhole jeu lancer sacs',
  jenga: 'jenga tour blocs bois jeu',
  photobooth: 'photobooth cabine photo souvenir',
  arcade: 'borne arcade jeu console',
  pingPong: 'ping-pong table tennis jeu',
  prizeWheel: 'roue chance loterie jeu stand',
  vauban: 'barriere vauban croix metal circulation',
  bollard: 'potelet borne circulation',
  streetLamp: 'lampadaire urbain eclairage rue',
  hedge: 'haie verdure separation exterieur',
  bush: 'buisson arbuste verdure',
  hangingPlanter: 'jardiniere suspendue pot suspension retombant',
  decking: 'platelage terrasse caillebotis bois lames',
  gravel: 'gravier cailloux chemin parvis',
  slabs: 'dalles beton allee sol',
  curb: 'bordure massif allee',
  fountain: 'fontaine eau bassin jet',
  roadSign: 'panneau signalisation route direction',
  bananaTree: 'bananier feuilles tropique pot',
  bamboo: 'bambou cannes pot',
  oliveTree: 'olivier arbre pot feuillage argente',
  ficus: 'ficus arbre pot houppier',
  cactus: 'cactus pot fleur desert',
  grasses: 'graminees herbes bac',
  greenWall: 'mur vegetal cadre feuillage',
  trailingPlant: 'plantes retombantes pot presentoir suspension',
  frames: 'cadres tableaux photos mur',
  neon: 'neon lettres lumineux enseigne',
  clock: 'horloge pendule heure',
  mirror: 'miroir glace arche',
  wallSticker: 'stickers muraux autocollant graphique mur',
  easel: 'chevalet presentoir tableau',
  urn: 'urne vase decoratif piedestal',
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
