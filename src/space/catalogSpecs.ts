// ─────────────────────────────────────────────────────────────
//  Catalogue étendu (phase 5) : mobilier & accueil, restauration
//  et bar, scène, extérieur, végétal, déco murale, jeux.
//  Spécifications, ordre d'affichage et bornes de taille.
// ─────────────────────────────────────────────────────────────

import type { CatalogKind } from './types';
import type { FurnitureSpec } from './furniture';

export interface SizeLimits {
  minW: number;
  maxW: number;
  minD: number;
  maxD: number;
  minH: number;
  maxH: number;
}

export const CATALOG_SPECS: Record<CatalogKind, FurnitureSpec> = {
  // ── Mobilier & accueil ──────────────────────────────────
  armchair: {
    kind: 'armchair',
    label: 'Fauteuil',
    hint: 'Fauteuil d’accueil avec accoudoirs et coussin d’assise',
    group: 'mobilier',
    defaults: { width: 0.85, depth: 0.85, height: 0.85, color: '#b9895a', accent: '#2b241d' }
  },
  sofa: {
    kind: 'sofa',
    label: 'Canapé',
    hint: 'Canapé 2 à 3 places à dossier et accoudoirs, pour un coin repos ou un lounge',
    group: 'mobilier',
    defaults: { width: 2.0, depth: 0.9, height: 0.82, color: '#6b7d8a', accent: '#2b241d' }
  },
  pouf: {
    kind: 'pouf',
    label: 'Pouf',
    hint: 'Pouf rond souple, pour asseoir ou compléter un salon',
    group: 'mobilier',
    defaults: { width: 0.55, depth: 0.55, height: 0.42, color: '#c9a35a', accent: '#2b241d' }
  },
  stool: {
    kind: 'stool',
    label: 'Tabouret',
    hint: 'Tabouret haut à piètement et repose-pieds, pour un bar ou un comptoir',
    group: 'mobilier',
    defaults: { width: 0.42, depth: 0.42, height: 0.76, color: '#2b241d', accent: '#c9a54a' }
  },
  highTable: {
    kind: 'highTable',
    label: 'Table haute',
    hint: 'Mange-debout à plateau haut et piètement central',
    group: 'mobilier',
    defaults: { width: 1.1, depth: 0.7, height: 1.1, color: '#e9e0cd', accent: '#2b241d' }
  },
  lowTable: {
    kind: 'lowTable',
    label: 'Table basse',
    hint: 'Table basse à plateau et tablette inférieure, pour un lounge',
    group: 'mobilier',
    defaults: { width: 1.1, depth: 0.6, height: 0.42, color: '#b9895a', accent: '#2b241d' }
  },
  sideTable: {
    kind: 'sideTable',
    label: 'Table d’appoint',
    hint: 'Petite table ronde à piètement central, à poser près d’un fauteuil',
    group: 'mobilier',
    defaults: { width: 0.5, depth: 0.5, height: 0.56, color: '#d7b184', accent: '#2b241d' }
  },
  cornerCounter: {
    kind: 'cornerCounter',
    label: 'Comptoir d’angle',
    hint: 'Comptoir en L pour exploiter un angle de stand',
    group: 'mobilier',
    defaults: { width: 1.8, depth: 1.4, height: 0.95, color: '#e9e0cd', accent: '#ffc300' }
  },
  brochureRack: {
    kind: 'brochureRack',
    label: 'Porte-brochures',
    hint: 'Présentoir à dépliants sur pied, pochettes étagées',
    group: 'mobilier',
    defaults: { width: 0.6, depth: 0.45, height: 1.55, color: '#2b241d', accent: '#ffc300' }
  },
  rack: {
    kind: 'rack',
    label: 'Portant à vêtements',
    hint: 'Portant sur pieds avec tringle et vêtements suspendus',
    group: 'mobilier',
    defaults: { width: 1.4, depth: 0.55, height: 1.65, color: '#2b241d', accent: '#c9a54a' }
  },
  mannequin: {
    kind: 'mannequin',
    label: 'Mannequin',
    hint: 'Buste de présentation sur mât et socle',
    group: 'mobilier',
    defaults: { width: 0.5, depth: 0.4, height: 1.8, color: '#e9e0cd', accent: '#2b241d' }
  },
  posTerminal: {
    kind: 'posTerminal',
    label: 'Caisse & TPE',
    hint: 'Poste de caisse avec écran, tiroir et terminal de paiement',
    group: 'mobilier',
    defaults: { width: 1.0, depth: 0.6, height: 1.05, color: '#26221c', accent: '#ffc300' }
  },
  fridge: {
    kind: 'fridge',
    label: 'Frigo',
    hint: 'Réfrigérateur une porte avec poignée, pour un coin réserve',
    group: 'mobilier',
    defaults: { width: 0.65, depth: 0.65, height: 1.7, color: '#e9ecef', accent: '#8a939c' }
  },
  displayFridge: {
    kind: 'displayFridge',
    label: 'Vitrine réfrigérée',
    hint: 'Vitrine vitrée à étagères pour boissons et produits frais',
    group: 'mobilier',
    defaults: { width: 0.9, depth: 0.65, height: 1.85, color: '#26221c', accent: '#dff2ff' }
  },
  coffeeMachine: {
    kind: 'coffeeMachine',
    label: 'Machine à café',
    hint: 'Machine à café espresso avec buse, bac et tasses',
    group: 'mobilier',
    defaults: { width: 0.45, depth: 0.42, height: 0.42, color: '#26221c', accent: '#c9a54a' }
  },
  waterFountain: {
    kind: 'waterFountain',
    label: 'Fontaine à eau',
    hint: 'Fontaine à bonbonne et robinets, pour un coin pause',
    group: 'mobilier',
    defaults: { width: 0.45, depth: 0.45, height: 1.35, color: '#e9ecef', accent: '#3e8fb0' }
  },
  bin: {
    kind: 'bin',
    label: 'Corbeille',
    hint: 'Corbeille à déchets cylindrique à rebord',
    group: 'mobilier',
    defaults: { width: 0.4, depth: 0.4, height: 0.65, color: '#3d3a35', accent: '#c9a54a' }
  },
  extinguisher: {
    kind: 'extinguisher',
    label: 'Extincteur',
    hint: 'Extincteur sur socle avec lance et poignée',
    group: 'mobilier',
    defaults: { width: 0.28, depth: 0.28, height: 0.72, color: '#b23a2f', accent: '#26221c' }
  },
  stepStool: {
    kind: 'stepStool',
    label: 'Escabeau',
    hint: 'Escabeau pliant deux marches, pour accéder au haut d’un stand',
    group: 'mobilier',
    defaults: { width: 0.5, depth: 0.55, height: 0.62, color: '#c9a54a', accent: '#26221c' }
  },
  screenWall: {
    kind: 'screenWall',
    label: 'Cloison ajourée',
    hint: 'Cloison à lattes verticales espacées, pour séparer sans fermer',
    group: 'mobilier',
    defaults: { width: 1.6, depth: 0.12, height: 2.0, color: '#b9895a', accent: '#2b241d' }
  },
  pictureRail: {
    kind: 'pictureRail',
    label: 'Cimaise',
    hint: 'Cimaise sur pieds avec rail et tableaux suspendus',
    group: 'mobilier',
    defaults: { width: 1.4, depth: 0.35, height: 2.0, color: '#e9e0cd', accent: '#2b241d' }
  },
  // ── Restauration & bar ──────────────────────────────────
  barCounter: {
    kind: 'barCounter',
    label: 'Comptoir bar',
    hint: 'Comptoir de bar avec plateau, façade habillée et repose-pied',
    group: 'mobilier',
    defaults: { width: 2.2, depth: 0.7, height: 1.1, color: '#26221c', accent: '#c9a54a' }
  },
  beerTower: {
    kind: 'beerTower',
    label: 'Tireuse à bière',
    hint: 'Tireuse à colonne avec robinet et grille égouttoir',
    group: 'mobilier',
    defaults: { width: 0.4, depth: 0.45, height: 0.62, color: '#c9a54a', accent: '#26221c' }
  },
  chafingDish: {
    kind: 'chafingDish',
    label: 'Chafing dish',
    hint: 'Bain-marie sur réchaud avec couvercle entrouvert',
    group: 'mobilier',
    defaults: { width: 0.65, depth: 0.45, height: 0.42, color: '#c9ced3', accent: '#26221c' }
  },
  iceBin: {
    kind: 'iceBin',
    label: 'Bac à glace',
    hint: 'Bac inox rempli de glaçons, pour un bar ou un buffet',
    group: 'mobilier',
    defaults: { width: 0.6, depth: 0.45, height: 0.4, color: '#c9ced3', accent: '#dff2ff' }
  },
  cakeStand: {
    kind: 'cakeStand',
    label: 'Présentoir à gâteaux',
    hint: 'Présentoir sur pied avec gâteau à étages et cloche',
    group: 'mobilier',
    defaults: { width: 0.5, depth: 0.5, height: 0.9, color: '#f2ede2', accent: '#c9a54a' }
  },
  menuBoard: {
    kind: 'menuBoard',
    label: 'Ardoise menu',
    hint: 'Tableau à craie sur chevalet, pour afficher la carte',
    group: 'mobilier',
    defaults: { width: 0.8, depth: 0.55, height: 1.35, color: '#2b241d', accent: '#c9a54a' }
  },
  candyFloss: {
    kind: 'candyFloss',
    label: 'Barbe à papa',
    hint: 'Machine à barbe à papa sur chariot avec sa réserve rose',
    group: 'mobilier',
    defaults: { width: 0.9, depth: 0.65, height: 1.3, color: '#e05a7a', accent: '#f2ede2' }
  },
  // ── Scène & spectacle ───────────────────────────────────
  platform: {
    kind: 'platform',
    label: 'Praticable',
    hint: 'Estrade modulaire sur piètement, plus légère qu’une estrade pleine',
    group: 'scene',
    defaults: { width: 2.0, depth: 1.2, height: 0.3, color: '#1e1b17', accent: '#ffc300' }
  },
  stairs: {
    kind: 'stairs',
    label: 'Escalier',
    hint: 'Escalier trois marches pour monter sur une estrade',
    group: 'scene',
    defaults: { width: 1.2, depth: 0.9, height: 0.45, color: '#1e1b17', accent: '#ffc300' }
  },
  truss: {
    kind: 'truss',
    label: 'Truss & lyres',
    hint: 'Portique en treillis métallique avec projecteurs mobiles suspendus',
    group: 'scene',
    defaults: { width: 3.2, depth: 0.5, height: 3.2, color: '#c9ced3', accent: '#26221c' }
  },
  micStand: {
    kind: 'micStand',
    label: 'Micro sur pied',
    hint: 'Pied de micro sur embase ronde, micro incliné',
    group: 'scene',
    defaults: { width: 0.35, depth: 0.35, height: 1.55, color: '#26221c', accent: '#c9ced3' }
  },
  mixer: {
    kind: 'mixer',
    label: 'Table de mixage',
    hint: 'Console de mixage sur pied, aux commandes et faders',
    group: 'scene',
    defaults: { width: 1.2, depth: 0.6, height: 1.05, color: '#26221c', accent: '#ffc300' }
  },
  curtain: {
    kind: 'curtain',
    label: 'Rideau',
    hint: 'Rideau à plis sur tringle, pour habiller une scène',
    group: 'scene',
    defaults: { width: 2.4, depth: 0.25, height: 2.6, color: '#7a2230', accent: '#c9a54a' }
  },
  backdrop: {
    kind: 'backdrop',
    label: 'Fond de scène',
    hint: 'Fond plat cadré sur pieds, prêt à recevoir un visuel',
    group: 'scene',
    defaults: { width: 3.0, depth: 0.25, height: 2.4, color: '#17130c', accent: '#c9a54a' }
  },
  discoBall: {
    kind: 'discoBall',
    label: 'Boule à facettes',
    hint: 'Boule à facettes sur mât, à suspendre ou poser sur pied',
    group: 'scene',
    defaults: { width: 0.6, depth: 0.6, height: 2.3, color: '#c9ced3', accent: '#26221c' }
  },
  smokeMachine: {
    kind: 'smokeMachine',
    label: 'Machine à fumée',
    hint: 'Machine à fumée avec buse et réservoir de liquide',
    group: 'scene',
    defaults: { width: 0.55, depth: 0.35, height: 0.28, color: '#26221c', accent: '#c9a54a' }
  },
  logoProjector: {
    kind: 'logoProjector',
    label: 'Projecteur de logo',
    hint: 'Projecteur sur pied orientable pour projeter un logo',
    group: 'scene',
    defaults: { width: 0.45, depth: 0.45, height: 1.4, color: '#26221c', accent: '#ffc300' }
  },
  projectionScreen: {
    kind: 'projectionScreen',
    label: 'Écran de projection',
    hint: 'Écran sur trépied avec caisse enrouleuse et toile blanche',
    group: 'scene',
    defaults: { width: 2.0, depth: 0.4, height: 2.0, color: '#f2ede2', accent: '#26221c' }
  },
  gazebo: {
    kind: 'gazebo',
    label: 'Tonnelle',
    hint: 'Tonnelle à toit pyramidal sur quatre poteaux, pour un espace extérieur',
    group: 'scene',
    defaults: { width: 3.0, depth: 3.0, height: 2.7, color: '#e9e0cd', accent: '#6b4a2f' }
  },
  marquee: {
    kind: 'marquee',
    label: 'Chapiteau',
    hint: 'Grande tente à toit pointu et bandeau, pour un événement en extérieur',
    group: 'scene',
    defaults: { width: 5.0, depth: 5.0, height: 3.6, color: '#f2ede2', accent: '#b23a2f' }
  },
  cornhole: {
    kind: 'cornhole',
    label: 'Cornhole',
    hint: 'Planche inclinée à trou, jeu de lancer de sacs',
    group: 'scene',
    defaults: { width: 0.9, depth: 1.3, height: 0.4, color: '#c9a35a', accent: '#2b241d' }
  },
  jenga: {
    kind: 'jenga',
    label: 'Jenga géant',
    hint: 'Tour de blocs en bois à empiler, jeu géant',
    group: 'scene',
    defaults: { width: 0.5, depth: 0.5, height: 1.3, color: '#d7b184', accent: '#8a6a45' }
  },
  photobooth: {
    kind: 'photobooth',
    label: 'Photobooth',
    hint: 'Cabine photo avec rideaux, appareil et ring light',
    group: 'scene',
    defaults: { width: 1.5, depth: 1.5, height: 2.1, color: '#26221c', accent: '#e05a7a' }
  },
  arcade: {
    kind: 'arcade',
    label: 'Borne d’arcade',
    hint: 'Borne de jeu d’arcade avec écran, manette et panneau lumineux',
    group: 'scene',
    defaults: { width: 0.72, depth: 0.8, height: 1.8, color: '#26221c', accent: '#ffc300' }
  },
  pingPong: {
    kind: 'pingPong',
    label: 'Table de ping-pong',
    hint: 'Table de ping-pong avec filet central et piètement',
    group: 'scene',
    defaults: { width: 2.74, depth: 1.525, height: 0.76, color: '#2f5d50', accent: '#f2ede2' }
  },
  prizeWheel: {
    kind: 'prizeWheel',
    label: 'Roue de la chance',
    hint: 'Grande roue colorée sur pied avec flèche et moyeu',
    group: 'scene',
    defaults: { width: 1.2, depth: 0.5, height: 1.9, color: '#b23a2f', accent: '#ffc300' }
  },
  // ── Extérieur & circulation ─────────────────────────────
  vauban: {
    kind: 'vauban',
    label: 'Barrière Vauban',
    hint: 'Barrière métallique à croix, pour canaliser le public',
    group: 'circulation',
    defaults: { width: 2.0, depth: 0.45, height: 1.05, color: '#c9ced3', accent: '#8a939c' }
  },
  bollard: {
    kind: 'bollard',
    label: 'Potelet',
    hint: 'Potelet de circulation avec bande réfléchissante',
    group: 'circulation',
    defaults: { width: 0.22, depth: 0.22, height: 0.9, color: '#26221c', accent: '#ffc300' }
  },
  streetLamp: {
    kind: 'streetLamp',
    label: 'Lampadaire urbain',
    hint: 'Lampadaire à crosse avec foyer lumineux',
    group: 'decor',
    defaults: { width: 0.5, depth: 1.3, height: 4.2, color: '#26221c', accent: '#ffd66b' }
  },
  hedge: {
    kind: 'hedge',
    label: 'Haie',
    hint: 'Haie taillée dense, pour délimiter un espace extérieur',
    group: 'decor',
    defaults: { width: 2.4, depth: 0.6, height: 1.1, color: '#3f7d46', accent: '#356c3d' }
  },
  bush: {
    kind: 'bush',
    label: 'Buisson',
    hint: 'Buisson arrondi sur petit tronc',
    group: 'decor',
    defaults: { width: 0.9, depth: 0.9, height: 0.9, color: '#3f7d46', accent: '#5d3a24' }
  },
  hangingPlanter: {
    kind: 'hangingPlanter',
    label: 'Jardinière suspendue',
    hint: 'Pot suspendu à un support, avec feuillage retombant',
    group: 'decor',
    defaults: { width: 0.55, depth: 0.55, height: 2.1, color: '#b5653c', accent: '#3f8a4f' }
  },
  decking: {
    kind: 'decking',
    label: 'Platelage',
    hint: 'Caillebotis bois en lames, pour une terrasse ou une allée',
    group: 'circulation',
    defaults: { width: 2.4, depth: 3.2, height: 0.05, color: '#b9895a', accent: '#6b4a2f' }
  },
  gravel: {
    kind: 'gravel',
    label: 'Gravier',
    hint: 'Bande de graviers clairs, pour un chemin ou un parvis',
    group: 'circulation',
    defaults: { width: 2.4, depth: 3.2, height: 0.03, color: '#b8ae9c', accent: '#8f8572' }
  },
  slabs: {
    kind: 'slabs',
    label: 'Dalles',
    hint: 'Dalles béton en grands carrés décalés, pour une allée',
    group: 'circulation',
    defaults: { width: 2.4, depth: 3.2, height: 0.05, color: '#a8a399', accent: '#7d786f' }
  },
  curb: {
    kind: 'curb',
    label: 'Bordure',
    hint: 'Bordure basse pour marquer le bord d’une allée ou d’un massif',
    group: 'circulation',
    defaults: { width: 2.0, depth: 0.18, height: 0.12, color: '#a8a399', accent: '#7d786f' }
  },
  fountain: {
    kind: 'fountain',
    label: 'Fontaine',
    hint: 'Fontaine à bassin rond, vasque centrale et jet d’eau',
    group: 'decor',
    defaults: { width: 1.4, depth: 1.4, height: 1.6, color: '#a8a399', accent: '#6fb6d6' }
  },
  roadSign: {
    kind: 'roadSign',
    label: 'Panneau de signalisation',
    hint: 'Panneau rond sur mât avec plaque et socle',
    group: 'circulation',
    defaults: { width: 0.6, depth: 0.3, height: 2.2, color: '#f2ede2', accent: '#b23a2f' }
  },
  // ── Végétal ─────────────────────────────────────────────
  bananaTree: {
    kind: 'bananaTree',
    label: 'Bananier',
    hint: 'Bananier en pot à grandes feuilles retombantes',
    group: 'decor',
    defaults: { width: 1.2, depth: 1.2, height: 2.2, color: '#b5653c', accent: '#3f8a4f' }
  },
  bamboo: {
    kind: 'bamboo',
    label: 'Bambou',
    hint: 'Touffe de cannes de bambou en bac',
    group: 'decor',
    defaults: { width: 0.7, depth: 0.7, height: 2.4, color: '#e9e0cd', accent: '#6a9a48' }
  },
  oliveTree: {
    kind: 'oliveTree',
    label: 'Olivier',
    hint: 'Olivier en pot à tronc noueux et feuillage argenté',
    group: 'decor',
    defaults: { width: 1.4, depth: 1.4, height: 2.3, color: '#b5653c', accent: '#7d8f6a' }
  },
  ficus: {
    kind: 'ficus',
    label: 'Ficus',
    hint: 'Ficus en pot à houppier dense et brillant',
    group: 'decor',
    defaults: { width: 0.9, depth: 0.9, height: 1.9, color: '#e9e0cd', accent: '#2f7d46' }
  },
  cactus: {
    kind: 'cactus',
    label: 'Cactus',
    hint: 'Cactus en pot à colonne et bras, avec fleur',
    group: 'decor',
    defaults: { width: 0.5, depth: 0.5, height: 1.1, color: '#b5653c', accent: '#4f8a52' }
  },
  grasses: {
    kind: 'grasses',
    label: 'Graminées',
    hint: 'Bac de graminées à longues tiges fines',
    group: 'decor',
    defaults: { width: 0.9, depth: 0.45, height: 1.1, color: '#2b241d', accent: '#c9b36a' }
  },
  greenWall: {
    kind: 'greenWall',
    label: 'Mur végétal',
    hint: 'Cadre de mur végétal dense, pour habiller une cloison',
    group: 'decor',
    defaults: { width: 2.0, depth: 0.2, height: 2.2, color: '#2b241d', accent: '#3f7d46' }
  },
  trailingPlant: {
    kind: 'trailingPlant',
    label: 'Plantes retombantes',
    hint: 'Pot sur présentoir avec longues tiges retombantes',
    group: 'decor',
    defaults: { width: 0.6, depth: 0.6, height: 1.5, color: '#e9e0cd', accent: '#3f8a4f' }
  },
  // ── Déco murale & signalétique ──────────────────────────
  frames: {
    kind: 'frames',
    label: 'Cadres',
    hint: 'Ensemble de trois cadres de tailles différentes sur tablette',
    group: 'decor',
    defaults: { width: 1.2, depth: 0.3, height: 1.6, color: '#c9a54a', accent: '#f2ede2' }
  },
  neon: {
    kind: 'neon',
    label: 'Néon en lettres',
    hint: 'Lettres néon lumineuses sur socle, texte réglable',
    group: 'decor',
    defaults: { width: 1.6, depth: 0.25, height: 0.9, color: '#ff5a8a', accent: '#26221c' }
  },
  clock: {
    kind: 'clock',
    label: 'Horloge',
    hint: 'Grande horloge ronde sur pied avec aiguilles',
    group: 'decor',
    defaults: { width: 0.8, depth: 0.3, height: 1.8, color: '#26221c', accent: '#f2ede2' }
  },
  mirror: {
    kind: 'mirror',
    label: 'Miroir',
    hint: 'Miroir en arche sur pied, cadre doré',
    group: 'decor',
    defaults: { width: 0.9, depth: 0.3, height: 1.9, color: '#c9a54a', accent: '#d7e8ee' }
  },
  wallSticker: {
    kind: 'wallSticker',
    label: 'Stickers muraux',
    hint: 'Panneau de stickers graphiques à poser contre un mur',
    group: 'decor',
    defaults: { width: 1.4, depth: 0.1, height: 1.8, color: '#f2ede2', accent: '#e0762c' }
  },
  easel: {
    kind: 'easel',
    label: 'Chevalet',
    hint: 'Chevalet bois avec panneau et tablette',
    group: 'decor',
    defaults: { width: 0.8, depth: 0.8, height: 1.7, color: '#b9895a', accent: '#f2ede2' }
  },
  urn: {
    kind: 'urn',
    label: 'Urne',
    hint: 'Urne décorative sur piédestal',
    group: 'decor',
    defaults: { width: 0.5, depth: 0.5, height: 1.15, color: '#e9e0cd', accent: '#c9a54a' }
  },
};

export const CATALOG_ORDER: CatalogKind[] = [
  // Mobilier & accueil
  'armchair', 'sofa', 'pouf', 'stool', 'highTable', 'lowTable', 'sideTable', 'cornerCounter',
  'brochureRack', 'rack', 'mannequin', 'posTerminal', 'fridge', 'displayFridge', 'coffeeMachine',
  'waterFountain', 'bin', 'extinguisher', 'stepStool', 'screenWall', 'pictureRail',
  // Restauration & bar
  'barCounter', 'beerTower', 'chafingDish', 'iceBin', 'cakeStand', 'menuBoard', 'candyFloss',
  // Scène & spectacle
  'platform', 'stairs', 'truss', 'micStand', 'mixer', 'curtain', 'backdrop', 'discoBall',
  'smokeMachine', 'logoProjector', 'projectionScreen', 'gazebo', 'marquee',
  // Extérieur & circulation
  'vauban', 'bollard', 'streetLamp', 'decking', 'gravel', 'slabs', 'curb', 'roadSign',
  // Végétal (haie, buisson, suspendue, fontaine)
  'hedge', 'bush', 'hangingPlanter', 'fountain', 'bananaTree', 'bamboo', 'oliveTree', 'ficus',
  'cactus', 'grasses', 'greenWall', 'trailingPlant',
  // Déco murale & signalétique
  'frames', 'neon', 'clock', 'mirror', 'wallSticker', 'easel', 'urn',
  // Jeux & animation
  'cornhole', 'jenga', 'photobooth', 'arcade', 'pingPong', 'prizeWheel'
];

/** Bornes de taille des éléments du catalogue étendu (m). */
export const CATALOG_LIMITS: Record<CatalogKind, SizeLimits> = {
  armchair: { minW: 0.55, maxW: 1.4, minD: 0.55, maxD: 1.4, minH: 0.6, maxH: 1.25 },
  sofa: { minW: 1.2, maxW: 4.0, minD: 0.6, maxD: 1.3, minH: 0.6, maxH: 1.3 },
  pouf: { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 0.25, maxH: 0.7 },
  stool: { minW: 0.3, maxW: 0.7, minD: 0.3, maxD: 0.7, minH: 0.4, maxH: 1.1 },
  highTable: { minW: 0.6, maxW: 3.0, minD: 0.5, maxD: 1.4, minH: 0.9, maxH: 1.25 },
  lowTable: { minW: 0.5, maxW: 2.4, minD: 0.4, maxD: 1.2, minH: 0.25, maxH: 0.65 },
  sideTable: { minW: 0.3, maxW: 0.9, minD: 0.3, maxD: 0.9, minH: 0.4, maxH: 0.85 },
  cornerCounter: { minW: 1.0, maxW: 4.0, minD: 1.0, maxD: 4.0, minH: 0.7, maxH: 1.25 },
  brochureRack: { minW: 0.3, maxW: 1.2, minD: 0.25, maxD: 0.8, minH: 0.8, maxH: 2.2 },
  rack: { minW: 0.8, maxW: 2.6, minD: 0.4, maxD: 0.9, minH: 1.2, maxH: 2.2 },
  mannequin: { minW: 0.3, maxW: 1.0, minD: 0.25, maxD: 0.9, minH: 1.2, maxH: 2.4 },
  posTerminal: { minW: 0.6, maxW: 2.0, minD: 0.4, maxD: 1.0, minH: 0.75, maxH: 1.4 },
  fridge: { minW: 0.45, maxW: 1.2, minD: 0.45, maxD: 1.0, minH: 1.1, maxH: 2.2 },
  displayFridge: { minW: 0.5, maxW: 1.8, minD: 0.45, maxD: 1.0, minH: 1.2, maxH: 2.3 },
  coffeeMachine: { minW: 0.25, maxW: 0.9, minD: 0.25, maxD: 0.8, minH: 0.25, maxH: 0.8 },
  waterFountain: { minW: 0.3, maxW: 0.9, minD: 0.3, maxD: 0.9, minH: 0.9, maxH: 1.9 },
  bin: { minW: 0.22, maxW: 0.8, minD: 0.22, maxD: 0.8, minH: 0.35, maxH: 1.1 },
  extinguisher: { minW: 0.15, maxW: 0.6, minD: 0.15, maxD: 0.6, minH: 0.4, maxH: 1.2 },
  stepStool: { minW: 0.35, maxW: 1.0, minD: 0.35, maxD: 1.0, minH: 0.35, maxH: 1.0 },
  screenWall: { minW: 0.6, maxW: 4.0, minD: 0.06, maxD: 0.4, minH: 1.0, maxH: 3.0 },
  pictureRail: { minW: 0.6, maxW: 3.5, minD: 0.15, maxD: 0.8, minH: 1.2, maxH: 2.8 },
  barCounter: { minW: 1.0, maxW: 5.0, minD: 0.45, maxD: 1.1, minH: 0.85, maxH: 1.3 },
  beerTower: { minW: 0.25, maxW: 0.9, minD: 0.25, maxD: 0.8, minH: 0.35, maxH: 1.1 },
  chafingDish: { minW: 0.35, maxW: 1.2, minD: 0.3, maxD: 0.9, minH: 0.25, maxH: 0.8 },
  iceBin: { minW: 0.35, maxW: 1.2, minD: 0.3, maxD: 0.9, minH: 0.25, maxH: 0.9 },
  cakeStand: { minW: 0.3, maxW: 1.0, minD: 0.3, maxD: 1.0, minH: 0.5, maxH: 1.4 },
  menuBoard: { minW: 0.4, maxW: 1.4, minD: 0.3, maxD: 1.0, minH: 0.7, maxH: 2.0 },
  candyFloss: { minW: 0.5, maxW: 1.5, minD: 0.4, maxD: 1.0, minH: 0.8, maxH: 1.8 },
  platform: { minW: 0.8, maxW: 8, minD: 0.6, maxD: 6, minH: 0.1, maxH: 0.9 },
  stairs: { minW: 0.6, maxW: 3.0, minD: 0.5, maxD: 2.0, minH: 0.2, maxH: 0.9 },
  truss: { minW: 1.5, maxW: 8, minD: 0.3, maxD: 2.5, minH: 2.0, maxH: 6 },
  micStand: { minW: 0.2, maxW: 0.8, minD: 0.2, maxD: 0.8, minH: 1.0, maxH: 2.0 },
  mixer: { minW: 0.6, maxW: 2.4, minD: 0.35, maxD: 1.0, minH: 0.6, maxH: 1.4 },
  curtain: { minW: 0.8, maxW: 8, minD: 0.1, maxD: 0.8, minH: 1.5, maxH: 5 },
  backdrop: { minW: 1.2, maxW: 10, minD: 0.1, maxD: 0.8, minH: 1.5, maxH: 5 },
  discoBall: { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 1.4, maxH: 4.5 },
  smokeMachine: { minW: 0.3, maxW: 1.0, minD: 0.2, maxD: 0.7, minH: 0.15, maxH: 0.6 },
  logoProjector: { minW: 0.25, maxW: 0.9, minD: 0.25, maxD: 0.9, minH: 0.8, maxH: 2.4 },
  projectionScreen: { minW: 1.0, maxW: 5, minD: 0.2, maxD: 1.0, minH: 1.2, maxH: 3.5 },
  gazebo: { minW: 1.8, maxW: 6, minD: 1.8, maxD: 6, minH: 2.0, maxH: 4.0 },
  marquee: { minW: 2.5, maxW: 12, minD: 2.5, maxD: 12, minH: 2.2, maxH: 6 },
  cornhole: { minW: 0.5, maxW: 1.4, minD: 0.8, maxD: 2.0, minH: 0.2, maxH: 0.7 },
  jenga: { minW: 0.3, maxW: 1.0, minD: 0.3, maxD: 1.0, minH: 0.6, maxH: 2.2 },
  photobooth: { minW: 1.0, maxW: 2.6, minD: 1.0, maxD: 2.6, minH: 1.8, maxH: 2.8 },
  arcade: { minW: 0.5, maxW: 1.2, minD: 0.5, maxD: 1.3, minH: 1.3, maxH: 2.3 },
  pingPong: { minW: 2.0, maxW: 3.6, minD: 1.2, maxD: 2.2, minH: 0.6, maxH: 1.0 },
  prizeWheel: { minW: 0.8, maxW: 2.2, minD: 0.35, maxD: 1.0, minH: 1.3, maxH: 2.8 },
  vauban: { minW: 1.2, maxW: 3.5, minD: 0.3, maxD: 0.9, minH: 0.7, maxH: 1.5 },
  bollard: { minW: 0.12, maxW: 0.5, minD: 0.12, maxD: 0.5, minH: 0.5, maxH: 1.3 },
  streetLamp: { minW: 0.3, maxW: 1.2, minD: 0.6, maxD: 2.2, minH: 2.5, maxH: 7 },
  hedge: { minW: 0.8, maxW: 10, minD: 0.35, maxD: 1.4, minH: 0.4, maxH: 2.6 },
  bush: { minW: 0.4, maxW: 2.0, minD: 0.4, maxD: 2.0, minH: 0.4, maxH: 1.8 },
  hangingPlanter: { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 1.2, maxH: 3.2 },
  decking: { minW: 0.8, maxW: 15, minD: 0.8, maxD: 25, minH: 0.02, maxH: 0.15 },
  gravel: { minW: 0.8, maxW: 15, minD: 0.8, maxD: 25, minH: 0.01, maxH: 0.08 },
  slabs: { minW: 0.8, maxW: 15, minD: 0.8, maxD: 25, minH: 0.01, maxH: 0.1 },
  curb: { minW: 0.5, maxW: 15, minD: 0.1, maxD: 0.5, minH: 0.05, maxH: 0.3 },
  fountain: { minW: 0.8, maxW: 5, minD: 0.8, maxD: 5, minH: 0.8, maxH: 3.2 },
  roadSign: { minW: 0.4, maxW: 1.2, minD: 0.15, maxD: 0.8, minH: 1.4, maxH: 3.2 },
  bananaTree: { minW: 0.6, maxW: 2.4, minD: 0.6, maxD: 2.4, minH: 1.2, maxH: 4.5 },
  bamboo: { minW: 0.4, maxW: 1.8, minD: 0.4, maxD: 1.8, minH: 1.2, maxH: 5 },
  oliveTree: { minW: 0.7, maxW: 3, minD: 0.7, maxD: 3, minH: 1.2, maxH: 5 },
  ficus: { minW: 0.5, maxW: 2.2, minD: 0.5, maxD: 2.2, minH: 1.0, maxH: 4 },
  cactus: { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 0.5, maxH: 2.4 },
  grasses: { minW: 0.4, maxW: 2.2, minD: 0.25, maxD: 1.2, minH: 0.5, maxH: 2.2 },
  greenWall: { minW: 0.8, maxW: 6, minD: 0.1, maxD: 0.6, minH: 1.0, maxH: 4 },
  trailingPlant: { minW: 0.3, maxW: 1.2, minD: 0.3, maxD: 1.2, minH: 0.8, maxH: 2.6 },
  frames: { minW: 0.6, maxW: 2.6, minD: 0.15, maxD: 0.6, minH: 0.9, maxH: 2.4 },
  neon: { minW: 0.6, maxW: 4.0, minD: 0.1, maxD: 0.6, minH: 0.4, maxH: 2.0 },
  clock: { minW: 0.4, maxW: 1.4, minD: 0.15, maxD: 0.6, minH: 1.2, maxH: 2.6 },
  mirror: { minW: 0.4, maxW: 1.6, minD: 0.15, maxD: 0.6, minH: 1.0, maxH: 2.6 },
  wallSticker: { minW: 0.6, maxW: 4.0, minD: 0.04, maxD: 0.3, minH: 0.8, maxH: 3.0 },
  easel: { minW: 0.5, maxW: 1.4, minD: 0.5, maxD: 1.4, minH: 1.1, maxH: 2.4 },
  urn: { minW: 0.3, maxW: 1.0, minD: 0.3, maxD: 1.0, minH: 0.6, maxH: 1.8 }
};
