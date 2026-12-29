export type PageFormat = 'a5' | 'a4' | 'square' | 'landscape';

export type PaperFinish = 'matte' | 'glossy' | 'kraft' | 'textured';

export type PaperWeight = 120 | 250 | 350;

/** Réglages colorimétriques d'un visuel de page (1 = neutre). */
export interface PageImageLook {
  brightness: number;
  contrast: number;
  saturation: number;
}

/** Visuel posé sur une page du livret (jusqu'à 4 par page, en grille). */
export interface PageImage {
  id: string;
  url: string;
  /** Remplir le cadre (cover) ou l'ajuster entier (contain). */
  fit: 'cover' | 'contain';
  /** Zoom 1 à 3. */
  zoom: number;
  /** Cadrage horizontal / vertical, en fraction du cadre (±0,5). */
  offsetX: number;
  offsetY: number;
  /** Rotation en degrés (±180). */
  rotation: number;
  brightness: number;
  contrast: number;
  saturation: number;
}

export type PageTemplateLayoutId =
  | 'cover'
  | 'section'
  | 'text'
  | 'quote'
  | 'grid'
  | 'contact'
  | 'summary';

export type PageTone = 'light' | 'dark' | 'kraft';

/** Champs éditables d'un modèle de page. */
export interface PageTemplateValues {
  title: string;
  subtitle: string;
  body: string;
  footer: string;
  accent: string;
  tone: PageTone;
}

export interface PageTemplateRef {
  layoutId: PageTemplateLayoutId;
  values: PageTemplateValues;
  /** Nom du modèle enregistré, si personnalisé. */
  customName?: string;
}

export interface PageSlot {
  index: number;
  label: string;
  sublabel: string;
  imageUrl: string | null;
  side: 'cover-front' | 'inside-left' | 'inside-right' | 'cover-back' | 'page-left' | 'page-right';
  /** Titre de la page (affiché au sommaire automatique). */
  title?: string;
  /** Visuels de la page (1 à 4). Absent = visuel simple ou page vierge. */
  images?: PageImage[];
  /** Modèle de page appliqué (gabarit). */
  template?: PageTemplateRef;
}

export interface BookSettings {
  format: PageFormat;
  pageCount: number; // min 4, must be multiple of 2 (or 4 for signature)
  openAngle: number; // 0 (closed) to 180 (flat open)
  currentSpread: number; // 0 = closed cover (P1), 1 = P2-3, 2 = P4-5, ... S = closed back (PN)

  // Separate paper specs: Cover (Couverture 4 volets) vs Inside Pages (Feuillets intérieurs)
  coverPaperWeight: PaperWeight;
  coverPaperFinish: PaperFinish;
  insidePaperWeight: PaperWeight;
  insidePaperFinish: PaperFinish;

  // Fallbacks / legacy
  paperFinish?: PaperFinish;
  paperWeight?: PaperWeight;

  autoRotate: boolean;
  roughness: number;
  metalness: number;
  showShadows: boolean;
  backgroundTheme: 'dark' | 'light' | 'studio' | 'transparent';
}

export interface CommentReply {
  id: string;
  author: string; // "Studio Mockz", "Graphiste", etc.
  text: string;
  createdAt: string;
}

export interface ClientComment {
  id: string;
  pageIndex: number | 'all'; // 1-based page index or 'all' for global
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
  resolvedAt?: string;
  resolvedBy?: string;
  replies?: CommentReply[];
}

export interface BATApproval {
  approved: boolean;
  approvedAt: string;
  clientName: string;
  clientEmail?: string;
  company?: string;
  format: PageFormat;
  coverPaperWeight: PaperWeight;
  coverPaperFinish: PaperFinish;
  insidePaperWeight: PaperWeight;
  insidePaperFinish: PaperFinish;
  paperWeight?: PaperWeight;
  paperFinish?: PaperFinish;
  pageCount: number;
  notes?: string;
  batReference?: string;
  /** Numéro de version validée (1, 2, …) et empreinte de la maquette validée. */
  revision?: number;
  pagesHash?: string;
}

export interface ProjectData {
  id: string;
  name?: string;
  clientName?: string;
  createdAt?: string;
  settings: BookSettings;
  pages: PageSlot[];
  comments: ClientComment[];
  batApproval: BATApproval | null;
  /** Historique des validations BAT du projet (la plus récente en tête). */
  batHistory?: BATApproval[];
  updatedAt: string;
}

export const FORMAT_DIMENSIONS: Record<PageFormat, { width: number; height: number; ratio: string; label: string }> = {
  a5: { width: 3.0, height: 4.24, ratio: '1 : 1.41', label: 'A5 Portrait (148 × 210 mm)' },
  a4: { width: 3.2, height: 4.52, ratio: '1 : 1.41', label: 'A4 Portrait (210 × 297 mm)' },
  square: { width: 3.5, height: 3.5, ratio: '1 : 1', label: 'Carré (150 × 150 mm)' },
  landscape: { width: 4.5, height: 3.18, ratio: '1.41 : 1', label: 'A5 Paysage (210 × 148 mm)' },
};
