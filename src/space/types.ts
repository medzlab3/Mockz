import type { ShareVisit } from './shareStats';
// ─────────────────────────────────────────────────────────────
//  Mockz Espace — modèle de données (Phase 1 : la pièce)
//  Unités : 1 unité Three.js = 1 mètre.
// ─────────────────────────────────────────────────────────────

export type SpaceShape = 'rect' | 'square' | 'circle' | 'polygon';

export interface PolygonPoint {
  x: number;
  z: number;
}

export type PolygonTemplateKind = 'l' | 'u' | 't';

/**
 * Modèle paramétrable de pièce en polygone non convexe : L, U ou T.
 * Les dimensions sont en mètres ; `entryWidth` est la largeur de l'entrée
 * (jambe du L, tige du T, largeur d'une jambe du U), `backWidth` la largeur
 * du dos / de la barre, `length` la longueur totale et `backDepth` la
 * profondeur du retour / de la barre / du fond.
 */
export interface PolygonTemplateSpec {
  kind: PolygonTemplateKind;
  entryWidth: number;
  backWidth: number;
  length: number;
  backDepth: number;
  /** L : retour du côté gauche au lieu de la droite (vu depuis l'entrée). */
  flip?: boolean;
}

/**
 * n = fond (z-), s = façade porte (z+), w = gauche (x-), e = droite (x+),
 * circle = mur continu, edge-N = côté N d'un polygone (0 = façade sud, puis horaire).
 */
export type WallId = 'n' | 'e' | 's' | 'w' | 'circle' | `edge-${number}`;

export type FloorMaterialId = 'concrete' | 'oak' | 'red' | 'dark';
export type WallMaterialId = 'white' | 'warm';
export type Ambience = 'studio' | 'gallery' | 'night' | 'day';

/** Entrée designée — aucune porte battante standard. `svg` = portail vectoriel importé. */
export type DoorDesign = 'frame' | 'portal' | 'arch' | 'tower' | 'svg';

export interface DoorSpec {
  wall: WallId;
  /** Position le long du mur (0..1), ou fraction d'angle pour le cercle */
  offset: number;
  width: number;
  height: number;
  /** Forme du portail d'entrée */
  design: DoorDesign;
  /** Couleur de marque du portail (hex) */
  color: string;
  /** Enseigne affichée sur le bandeau (vide = pas d'enseigne) */
  sign: string;
  /** Couleur du texte de l'enseigne (hex) */
  textColor: string;
  /** Logo / image affiché sur le bandeau à la place du texte */
  signAssetId?: string | null;
  /** Asset SVG (design === 'svg') — chemin vectoriel extrudé */
  svgAssetId?: string | null;
  /** Hauteur cible du portail SVG en mètres */
  svgHeight?: number;
}

export interface VenueSpec {
  shape: SpaceShape;
  /** Surface au sol en m² — source de vérité des dimensions */
  area: number;
  /** Rapport largeur / profondeur pour le rectangle (1 = carré) */
  aspect: number;
  wallHeight: number;
  /** Une ou plusieurs entrées designées (portes) */
  doors: DoorSpec[];
  floor: FloorMaterialId;
  walls: WallMaterialId;
  /** Murs de la pièce masqués (les panneaux font alors office de mur) */
  hiddenWalls: WallId[];
  /** Polygone : nombre de côtés du polygone régulier (3..12, défaut 5) */
  polygonSides?: number;
  /** Polygone personnalisé : sommets en mètres (centre 0,0), prioritaire sur polygonSides */
  polygonPoints?: PolygonPoint[];
  /** Modèle paramétrable (L, U, T) à l'origine des sommets, pour réédition rapide */
  polygonTemplate?: PolygonTemplateSpec;
}

// ── Entités prévues pour les phases suivantes (déjà typées) ──

export interface PanelVisual {
  assetId: string;
  fit: 'contain' | 'cover' | 'fill';
  offsetX: number;
  offsetY: number;
  scale: number;
  rotation: number;
  /** substrate = impression sur support opaque ; cutout = découpe réelle (alpha) */
  alphaMode: 'substrate' | 'cutout';
}

export type PanelShapeKind = 'flat' | 'zigzag' | 'curve' | 'wave' | 'fold';

export interface Panel {
  id: string;
  width: number;
  height: number;
  material: 'pvc' | 'forex' | 'wood' | 'acrylic' | 'backlit';
  trim: 'none' | 'alu' | 'wood';
  /** Profil du panneau : droit, zigzag accordéon, courbe, vague ou plié (défaut : flat). */
  shape?: PanelShapeKind;
  /** Nombre de zigzags / courbes / vagues / plis (défaut selon la forme). */
  shapeCount?: number;
  /** Force du relief, multiplicateur de l’amplitude (0 à 5, défaut 1). */
  shapeStrength?: number;
  /** Visuel face intérieure (pièce) */
  visual: PanelVisual | null;
  /** Visuel face extérieure (hors pièce) — indépendant */
  outerVisual?: PanelVisual | null;
  label?: string;
  /** Teinte de structure et d'armature (charte). */
  surfaceColor?: string | null;
  frameColor?: string | null;
}

export interface PanelRun {
  wall: WallId;
  margin: number;
  height: number;
  depth: number;
  pillar: boolean;
  pillarWidth: number;
  gap: number;
  panels: Panel[];
}

export type StandType = 'counter' | 'totem' | 'vitrine' | 'shelf' | 'table';

export interface Stand {
  id: string;
  name: string;
  type: StandType;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  body: 'lacquer' | 'wood' | 'melamine' | 'metal';
  color: string;
  glass: { top?: boolean; front?: boolean; sides?: boolean };
  branding: {
    faceAssetId?: string | null;
    logoAssetId?: string | null;
    faceFit?: 'contain' | 'cover';
  };
}

// ── Mobilier, paillote, figuration & panneaux libres ────────

/** Éléments historiques du catalogue (avant la phase 5). */
export type BaseFurnitureKind =
  | 'table'
  | 'shelf'
  | 'counter'
  | 'vitrine'
  | 'cube'
  | 'pillar'
  | 'paillote'
  | 'bike'
  | 'foosball'
  | 'swing'
  | 'figure'
  | 'carpet'
  | 'stanchion'
  | 'flowerpot'
  | 'lamp'
  | 'garland'
  | 'kakemono'
  | 'banner'
  | 'buffet'
  | 'barrier'
  | 'sign'
  | 'arche'
  | 'star'
  | 'bench'
  | 'stage'
  | 'screen'
  | 'speaker'
  | 'plant'
  | 'bouquet'
  | 'tree'
  | 'palm'
  | 'parasol'
  | 'road'
  | 'pavement'
  | 'grass';

/** Catalogue étendu (phase 5) : mobilier, restauration, scène, extérieur, végétal, déco, jeux. */
export type CatalogKind =
  | 'armchair' | 'sofa' | 'pouf' | 'stool' | 'highTable' | 'lowTable' | 'sideTable'
  | 'cornerCounter' | 'brochureRack' | 'rack' | 'mannequin' | 'posTerminal' | 'fridge'
  | 'displayFridge' | 'coffeeMachine' | 'waterFountain' | 'bin' | 'extinguisher' | 'stepStool'
  | 'screenWall' | 'pictureRail'
  | 'barCounter' | 'beerTower' | 'chafingDish' | 'iceBin' | 'cakeStand' | 'menuBoard' | 'candyFloss'
  | 'platform' | 'stairs' | 'truss' | 'micStand' | 'mixer' | 'curtain' | 'backdrop' | 'discoBall'
  | 'smokeMachine' | 'logoProjector' | 'projectionScreen' | 'gazebo' | 'marquee'
  | 'vauban' | 'bollard' | 'streetLamp' | 'decking' | 'gravel' | 'slabs' | 'curb' | 'roadSign'
  | 'hedge' | 'bush' | 'hangingPlanter' | 'fountain' | 'bananaTree' | 'bamboo' | 'oliveTree'
  | 'ficus' | 'cactus' | 'grasses' | 'greenWall' | 'trailingPlant'
  | 'frames' | 'neon' | 'clock' | 'mirror' | 'wallSticker' | 'easel' | 'urn'
  | 'cornhole' | 'jenga' | 'photobooth' | 'arcade' | 'pingPong' | 'prizeWheel';

export type FurnitureKind = BaseFurnitureKind | CatalogKind;

export type DecorStyle =
  | 'round'
  | 'square'
  | 'long'
  | 'floor'
  | 'spot'
  | 'lights'
  | 'flags'
  | 'foliage'
  | 'rollup'
  | 'xstand'
  | 'wall';

export type TableShape = 'rect' | 'round' | 'oval';
export type CarpetShape = 'rect' | 'round';
export type FigureVariant =
  | 'woman'
  | 'man'
  | 'child'
  | 'teen'
  | 'girl'
  | 'boy'
  | 'senior'
  | 'wheelchair'
  | 'waiter'
  | 'bartender'
  | 'security'
  | 'host'
  | 'photographer'
  | 'stroller'
  | 'couple'
  | 'group'
  | 'group4'
  | 'group5'
  | 'group6'
  | 'wheelchairCompanion';
export type PailloteShape = 'round' | 'square' | 'rect';
export type BrandMode = 'none' | 'letter' | 'logo';

/** Marquage d'une face latérale de pilier : lettre(s) ou logo, ou rien. */
export interface PillarFaceBrand {
  mode: BrandMode;
  text: string;
  assetId: string | null;
}

/** Élément libre posé au sol (rotation en radians autour de Y, x/z en mètres). */
export interface FurnitureItem {
  id: string;
  kind: FurnitureKind;
  x: number;
  z: number;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  color: string;
  accent: string;
  /** Table : plateau rectangulaire, rond ou ovale + nombre de chaises autour (0..12). */
  tableShape?: TableShape;
  chairs?: number;
  /** Étagère : nombre de niveaux. */
  levels?: number;
  /** Figurant : femme (pagne), homme (boubou), enfant. */
  variant?: FigureVariant;
  /** Paillote : toiture circulaire, carrée ou rectangulaire. */
  pailloteShape?: PailloteShape;
  /** Décoration : variante de pot, lumière, guirlande. */
  decorStyle?: DecorStyle;
  /** Kakémono / logo suspendu : visuel ou logo affiché (asset de la bibliothèque). */
  decorAssetId?: string | null;
  /** Cube : marquage lettre ou logo répété sur les 6 faces. */
  brandMode?: BrandMode;
  brandText?: string;
  brandAssetId?: string | null;
  /**
   * Pilier : marquage indépendant des 4 faces latérales, dans l'ordre
   * [Avant (+Z), Droite (+X), Arrière (-Z), Gauche (-X)].
   * Le dessus et le dessous gardent la couleur principale.
   */
  faceBrands?: PillarFaceBrand[];
  /** Dernier étage : plan 2D, commentaires, etc. */
  locked?: boolean;
  /** Masqué dans la scène 3D (reste éditable dans la liste et le plan 2D). */
  hidden?: boolean;
  /** Calque libre personnalisé (sinon calque d'après la famille). */
  customLayer?: string | null;
  /** Groupe : les éléments d'un même groupe se sélectionnent et se déplacent ensemble. */
  groupId?: string | null;
  /** Tapis : rectangle ou rond (frange et bordure adaptées). */
  carpetShape?: CarpetShape;
  /** Estrade : plateau rectangulaire ou rond (estrade ronde). */
  stageShape?: 'rect' | 'round';
  /** Comptoir : droit ou courbe (arc). */
  counterShape?: 'rect' | 'curve';
  /** Gazon : bordure périphérique contrastée. */
  grassBorder?: boolean;
  /** Kakémono : visuel identique imprimé au verso (double face). */
  kakemonoDouble?: boolean;
  /** Barrière à cordes : nombre de piliers (2..8), corde tendue entre chacun. */
  posts?: number;
  /** Lettrage / logo lumineux / arche : support (mâts, socle, piétement) affiché ou non. */
  support?: boolean;
  /** Texte 3D (lettrage, arche) : verso lisible affiché ou non. */
  verso?: boolean;
  /** Arche : type de tracé (brisée orientale, romane, gothique, portique, SVG). */
  archeStyle?: ArcheStyle;
  /** Arche : contenu du sommet (aucun, texte 3D ou logo). */
  archeTop?: ArcheTop;
  /** Arche SVG : visuel vectoriel importé qui définit la forme extrudée. */
  archeSvgAssetId?: string | null;
  label?: string;
  /** Couleurs par partie : pot / feuillage, plateau / piètement, toile / armature. */
  partColors?: {
    pot?: string;
    leaves?: string;
    top?: string;
    base?: string;
    fabric?: string;
    frame?: string;
  };
  /** Figurant : pose debout ou assise (approximation visuelle). */
  figurePose?: 'stand' | 'sit';
  /** Orientation vers un point du plan (regard vers la scène, un comptoir…). */
  lookAt?: { x: number; z: number } | null;
  /** Éclairage : intensité 0 à 2 et halo au sol. */
  lightIntensity?: number;
  lightHalo?: boolean;
  /** Platelage : sens des lames. */
  deckDirection?: 'x' | 'z';
  /** Dalles : décalage des rangées (0 à 1). */
  slabOffset?: number;
  /** Gravier : densité des galets. */
  gravelDensity?: 'low' | 'medium' | 'high';
  /** Bordure : extrémités arrondies. */
  curbRound?: boolean;
}

export type ArcheStyle = 'orientale' | 'romane' | 'gothique' | 'portique' | 'svg';
export type ArcheTop = 'none' | 'text' | 'logo';

/** Panneau libre (double-face) à assembler librement pour construire un stand. */
export interface FreePanelItem {
  id: string;
  x: number;
  z: number;
  rotation: number;
  /** Hauteur du bord bas au-dessus du sol (m), 0 = posé au sol. */
  elevation?: number;
  width: number;
  height: number;
  depth: number;
  material: Panel['material'];
  trim: Panel['trim'];
  /** Profil du panneau libre : droit, zigzag, courbe, vague ou plié. */
  shape?: PanelShapeKind;
  /** Nombre de zigzags / courbes / vagues / plis. */
  shapeCount?: number;
  /** Force du relief (0 à 5, défaut 1). */
  shapeStrength?: number;
  visual: PanelVisual | null;
  outerVisual?: PanelVisual | null;
  label?: string;
  /** Verrouillé : ne se déplace plus au glisser ni aux flèches. */
  locked?: boolean;
  /** Masqué dans la scène 3D. */
  hidden?: boolean;
  /** Groupe : sélection et déplacement ensemble. */
  groupId?: string | null;
  /** Calque libre personnalisé (sinon calque « Stand »). */
  customLayer?: string | null;
  /** Teinte de la structure (charte de marque). */
  surfaceColor?: string | null;
  frameColor?: string | null;
}

/** Entité sélectionnable dans la scène. */
export type SceneEntity =
  | { type: 'panel'; id: string }
  | { type: 'annex'; id: string }
  | { type: 'furniture'; id: string }
  | { type: 'freePanel'; id: string };

export interface Waypoint {
  id: string;
  x: number;
  z: number;
  pauseMs: number;
  label?: string;
  target:
    | { kind: 'auto' }
    | { kind: 'panel'; id: string }
    | { kind: 'stand'; id: string }
    | { kind: 'point'; x: number; z: number };
}

export interface Tour {
  eyeHeight: number;
  speed: number;
  /** Champ de vision du parcours POV (degrés). */
  fov?: number;
  /** Distance du point visé devant la caméra en regard automatique (m). */
  lookAhead?: number;
  waypoints: Waypoint[];
}

export interface SavedView {
  id: string;
  name: string;
  position: [number, number, number];
  target: [number, number, number];
  /** Palette de marque propre à cette vue (facultatif). */
  brandOverride?: BrandPalette;
}

export interface AssetMeta {
  id: string;
  name: string;
  mime: string;
  width: number;
  height: number;
  hasAlpha: boolean;
}

// ── Partage client, commentaires & BAT (Phase 5) ────────────

export interface SpaceShareRef {
  shareId: string;
  publishedAt: string;
  version: number;
}

/** Position d'un commentaire épinglée sur une face de panneau (u,v ∈ 0..1). */
export interface CommentAnchor {
  panelId: string;
  /** Numéro du panneau (1-based) dans son mur au moment de la publication. */
  panelIndex: number;
  wall: WallId;
  face: 'inner' | 'outer';
  u: number;
  v: number;
  /** Position monde de secours si le panneau n'existe plus dans le brouillon studio. */
  fallback?: [number, number, number];
}

export type SpaceCommentTarget = { kind: 'general' } | { kind: 'panel'; anchor: CommentAnchor };

export interface SpaceCommentReply {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface SpaceComment {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  target: SpaceCommentTarget;
  resolved?: boolean;
  replies?: SpaceCommentReply[];
  /** Capture automatique de la vue 3D au moment du commentaire (JPEG réduit). */
  capture?: string;
  /** Variante affichée quand le commentaire a été déposé (A/B…). */
  variantId?: string;
}

/** Rôle d'un lien client : invité (retours complets), lecteur (consultation), éditeur (copie studio). */
export type ShareRole = 'guest' | 'reader' | 'editor';

export interface ShareLinkOptions {
  role: ShareRole;
  /** Empreinte du mot de passe (protection simple côté client, pas un secret serveur). */
  passwordHash?: string | null;
  /** Date d'expiration ISO (le lien devient inutilisable après). */
  expiresAt?: string | null;
  /** Texte du filigrane affiché sur la vue client. */
  watermark?: string | null;
  /** URL de webhook appelée à chaque retour client (POST JSON). */
  webhookUrl?: string | null;
  /** Étape mise en avant dans le lien client (Espace, Habillage…). */
  step?: ClientStep | null;
  /** Messages personnalisables du portail client (français / anglais). */
  messages?: { fr?: { welcome?: string }; en?: { welcome?: string } } | null;
  /** Adresse e-mail pour prévenir le studio (lien mailto). */
  notifyEmail?: string | null;
}

export type ClientStep = 'espace' | 'habiller' | 'amenager' | 'presenter';

export interface SpaceValidation {
  step: ClientStep;
  author: string;
  validatedAt: string;
  note?: string;
  consentText?: string;
  consentAt?: string;
  signatureDataUrl?: string | null;
}

export interface ShareConsent {
  text: string;
  at: string;
  author: string;
  signatureDataUrl?: string | null;
}

export interface SpaceVoteLogEntry {
  variantId: string;
  author: string;
  at: string;
  action: 'vote' | 'change' | 'withdraw';
}

export interface SpaceVote {
  variantId: string;
  author: string;
  createdAt: string;
}

export interface SpaceVariantSnapshot {
  id: string;
  name: string;
  createdAt: string;
  snapshot: SpaceSnapshot;
}

export type ActivityKind =
  | 'project'
  | 'publish'
  | 'options'
  | 'comment'
  | 'reply'
  | 'resolve'
  | 'bat'
  | 'vote'
  | 'validation'
  | 'variant'
  | 'report'
  | 'qr';

export interface ActivityEvent {
  id: string;
  at: string;
  kind: ActivityKind;
  label: string;
  actor?: string;
}

export interface SpaceBatApproval {
  approved: true;
  name: string;
  notes?: string;
  approvedAt: string;
  version: number;
}

export interface SpaceSnapshot {
  schemaVersion: 1;
  id: string;
  name: string;
  clientName?: string;
  venue: VenueSpec;
  annexes?: AnnexSpace[];
  runs: PanelRun[];
  stands: Stand[];
  tour: Tour;
  views: SavedView[];
  ambience: Ambience;
  assets: AssetMeta[];
  furniture?: FurnitureItem[];
  freePanels?: FreePanelItem[];
  droneSettings?: DroneFlightSettings;
  immersionSettings?: ImmersionFlightSettings;
  /** Variantes A/B/C publiées pour vote du client. */
  variants?: SpaceVariantSnapshot[];
}

export interface SpaceShare {
  shareId: string;
  projectId: string;
  publishedAt: string;
  version: number;
  snapshot: SpaceSnapshot;
  comments: SpaceComment[];
  batApproval: SpaceBatApproval | null;
  options?: ShareLinkOptions;
  variants?: SpaceVariantSnapshot[];
  votes?: SpaceVote[];
  voteLog?: SpaceVoteLogEntry[];
  consent?: ShareConsent | null;
  validations?: SpaceValidation[];
  visits?: ShareVisit[];
}

/** Épingle de commentaire à afficher dans la scène 3D. */
export interface SpaceCommentPin {
  id: string;
  number: number;
  anchor: CommentAnchor;
  resolved?: boolean;
  active?: boolean;
}

export interface AnnexSpace {
  id: string;
  name: string;
  shape: SpaceShape;
  /** Surface au sol en m² (source de vérité pour les formes régulières). */
  area: number;
  aspect?: number;
  /** Hauteur des murs ; 0 = simple plateau au sol sans mur. */
  wallHeight: number;
  /** Position du centre de l’annexe dans le projet (m). */
  x: number;
  z: number;
  floor: FloorMaterialId;
  walls: WallMaterialId;
  polygonSides?: number;
  polygonPoints?: PolygonPoint[];
  polygonTemplate?: PolygonTemplateSpec;
  /** Mêmes entrées (design, enseigne, SVG, dimensions) que la pièce principale. */
  doors?: DoorSpec[];
}

export interface DroneFlightSettings {
  /** Décalage d'élévation en mètres par rapport à la hauteur automatique. */
  altitudeOffset?: number;
  /** Facteur de distance : 1 = automatique, moins de 1 = plus près. */
  distanceFactor?: number;
  /** Durée d'un tour complet en secondes. */
  duration?: number;
}

export interface ImmersionFlightSettings {
  /** Hauteur de vol au-dessus du sol (m). */
  height?: number;
  /** Marge de contournement autour des éléments (m). */
  clearance?: number;
  /** Avancée du regard devant la caméra (m). */
  lookAhead?: number;
  /** Durée du parcours en secondes. */
  duration?: number;
  /** Inverse le sens de parcours de la boucle. */
  reverse?: boolean;
}

export interface SpaceProject {
  schemaVersion: 1;
  id: string;
  name: string;
  clientName?: string;
  venue: VenueSpec;
  /** Espaces secondaires séparés (espace prière, annexe, réserve…). */
  annexes?: AnnexSpace[];
  runs: PanelRun[];
  stands: Stand[];
  tour: Tour;
  views: SavedView[];
  ambience: Ambience;
  assets: AssetMeta[];
  /** Nom et verrouillage des groupes d'éléments (clé = groupId). */
  groupMeta?: Record<string, { name?: string; locked?: boolean }>;
  furniture: FurnitureItem[];
  freePanels: FreePanelItem[];
  /** Zones nommées du plan 2D (accueil, bar, scène, réserve…). */
  zones?: SpaceZone[];
  /** Équipements de sécurité repérés sur le plan 2D. */
  safety?: SafetyMarker[];
  /** Ratio d'occupation debout (m²/personne), réglable de 0,5 à 2. */
  standingRatio?: number;
  /** Plan existant importé en fond de plan 2D. */
  planBackground?: PlanBackground | null;
  /** Charte de marque : palette de 4 couleurs appliquée aux nouveaux éléments. */
  brand?: BrandPalette;
  /** Calques du catalogue : visibilité et verrouillage par famille. */
  layers?: LayerStates;
  /** Noms et ordre personnalisés des calques (facultatif). */
  layerMeta?: Record<string, { name?: string; order?: number }>;
  /** Masquer les figurants lors des exports d'image. */
  hideFiguresOnExport?: boolean;
  droneSettings?: DroneFlightSettings;
  immersionSettings?: ImmersionFlightSettings;
  updatedAt: string;
  /** Dernière publication client (lien + version). */
  share?: SpaceShareRef;
  /** Options du lien client (rôle, mot de passe, expiration, filigrane, notifications). */
  shareOptions?: ShareLinkOptions;
  /** Variantes A/B/C prêtes à publier pour vote. */
  variants?: SpaceVariantSnapshot[];
  /** Journal d'activité local du projet. */
  activity?: ActivityEvent[];
}

/** Zone nommée d'un plan 2D : rectangle coloré avec un nom et une surface. */
export interface SpaceZone {
  id: string;
  name: string;
  color: string;
  /** Centre du rectangle dans le projet (m). */
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Rotation de la zone autour de son centre (radians). */
  rotation?: number;
}

export type SafetyKind = 'extinguisher' | 'firstaid' | 'exit';

/** Équipement de sécurité repéré sur le plan 2D. */
export interface SafetyMarker {
  id: string;
  kind: SafetyKind;
  x: number;
  z: number;
}

/** Charte de marque : palette de 4 couleurs appliquée aux éléments. */
export interface BrandPalette {
  /** [couleur principale, secondaire, fond, accent]. */
  colors: [string, string, string, string];
  /** Teinte automatiquement les éléments ajoutés (mobilier, déco, scène…). */
  applyToNew: boolean;
  /** Logo client (data URL) imprimé dans le cartouche du plan exporté. */
  logoDataUrl?: string | null;
  /** Typographies de l'espace (titres et textes courants). */
  fonts?: { heading: string; body: string };
}

/** État d'un calque : visible dans la scène et le plan, ou verrouillé. */
export interface LayerState {
  visible: boolean;
  locked: boolean;
}

export type LayerId = 'mobilier' | 'scene' | 'decor' | 'circulation' | 'stand' | (string & {});
export type LayerStates = Partial<Record<LayerId, LayerState>>;

/** Plan existant importé en fond de plan 2D, calé en mètres réels. */
export interface PlanBackground {
  dataUrl: string;
  name?: string;
  /** Centre de l'image dans le projet (m). */
  x: number;
  z: number;
  /** Largeur et hauteur de l'image en mètres réels. */
  width: number;
  height: number;
  /** Rotation de l'image dans le plan (radians). */
  rotation: number;
  /** Opacité de 0,05 à 1. */
  opacity: number;
  visible: boolean;
  /** Inclure le fond de plan dans l'export (PDF / SVG / PNG). */
  includeInExport?: boolean;
}

// ── Valeurs par défaut ──────────────────────────────────────

export const DEFAULT_DOOR: DoorSpec = {
  wall: 's',
  offset: 0.5,
  width: 0.9,
  height: 2.1,
  design: 'frame',
  color: '#ffc300',
  sign: '',
  textColor: '#17130c',
  signAssetId: null,
  svgAssetId: null,
  svgHeight: 2.6
};

export const DEFAULT_VENUE: VenueSpec = {
  shape: 'rect',
  area: 20,
  aspect: 1.6,
  wallHeight: 2.6,
  doors: [{ ...DEFAULT_DOOR }],
  floor: 'concrete',
  walls: 'white',
  hiddenWalls: []
};

export const DEFAULT_TOUR: Tour = {
  eyeHeight: 1.6,
  speed: 1.2,
  waypoints: [],
};

export function createDefaultSpaceProject(id: string): SpaceProject {
  return {
    schemaVersion: 1,
    id,
    name: 'Nouveau projet',
    venue: { ...DEFAULT_VENUE, doors: DEFAULT_VENUE.doors.map((d) => ({ ...d })) },
    annexes: [],
    runs: [],
    stands: [],
    tour: { ...DEFAULT_TOUR, waypoints: [] },
    views: [],
    ambience: 'studio',
    assets: [],
    furniture: [],
    freePanels: [],
    zones: [],
    safety: [],
    planBackground: null,
    updatedAt: new Date().toISOString(),
  };
}
