import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Amphora,
  ArrowLeftRight,
  Armchair,
  Beer,
  Blinds,
  BookOpen,
  Boxes,
  Cable,
  Cake,
  Calculator,
  Camera,
  CandyCane,
  CircleDot,
  ClipboardList,
  Clock,
  Cloud,
  Coffee,
  Clover,
  Cuboid,
  Dices,
  Disc3,
  Droplet,
  Droplets,
  FireExtinguisher,
  Footprints,
  Frame,
  Gamepad2,
  Grid2x2,
  Grip,
  Leaf,
  Martini,
  Mic,
  MonitorPlay,
  MoveUp,
  Paintbrush,
  PersonStanding,
  Presentation,
  Projector,
  RailSymbol,
  Refrigerator,
  Scan,
  Shirt,
  Shrub,
  Signpost,
  SlidersVertical,
  Snowflake,
  Sticker,
  Table,
  TableProperties,
  Target,
  TentTree,
  TrafficCone,
  TreePine,
  Vegan,
  Wheat,
  Zap,
  Bike,
  BookmarkPlus,
  Box,
  Columns3,
  Copy,
  DoorOpen,
  Eye,
  EyeOff,
  Fence,
  Flag,
  Flower,
  Flower2,
  GalleryVerticalEnd,
  Goal,
  Grid3x3,
  History,
  Image as ImageIcon,
  Lamp,
  Layers,
  LayoutGrid,
  LeafyGreen,
  Lightbulb,
  Lock,
  LockOpen,
  Monitor,
  PanelsTopLeft,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Route,
  Search,
  Sofa,
  Sparkles,
  Speaker,
  Sprout,
  SquareDashed,
  Star,
  Store,
  Table2,
  Tent,
  Theater,
  Trash2,
  TreeDeciduous,
  TreePalm,
  Type,
  Umbrella,
  Users,
  UtensilsCrossed,
  X
} from 'lucide-react';
import {
  AssetMeta,
  BrandMode,
  BrandPalette,
  CarpetShape,
  FreePanelItem,
  FurnitureItem,
  FurnitureKind,
  PailloteShape,
  PanelShapeKind,
  PillarFaceBrand,
  DecorStyle,
  SpaceProject,
  TableShape,
  FigureVariant,
  ArcheStyle,
  ArcheTop,
  LayerId
} from '../types';
import {
  createFreePanelItem,
  createFurnitureItem,
  FIGURE_VARIANTS,
  figureVariantPreset,
  FURNITURE_ORDER,
  FURNITURE_SPECS,
  furnitureLimits,
  PILLAR_FACE_LABELS,
  pillarFaceBrands
} from '../furniture';
import { entranceCarpetPlacement, freeSpot } from '../geometry/placement';
import {
  alignBoxesX,
  alignBoxesZ,
  distributeBoxesGaps,
  distributeBoxes,
  type AlignBox,
  type AlignMode
} from '../align';
import {
  PANEL_SHAPE_COUNT_LABELS,
  PANEL_SHAPE_COUNT_MAX,
  PANEL_SHAPE_COUNT_MIN,
  PANEL_SHAPE_DEFAULT_COUNT,
  PANEL_SHAPE_LABELS,
  PANEL_SHAPE_ORDER,
  PANEL_SHAPE_STRENGTH_DEFAULT,
  PANEL_SHAPE_STRENGTH_MAX,
  PANEL_SHAPE_STRENGTH_MIN
} from '../geometry/panelShapes';
import { makePanelVisual } from '../geometry/panels';
import {
  PANEL_MATERIAL_ORDER,
  PANEL_MATERIALS,
  PANEL_TRIM_ORDER,
  PANEL_TRIMS
} from '../panelMaterials';
import { NumberField, fmtNumber } from './NumberField';
import { ColorField } from './ColorField';
import { Collapsible } from './Collapsible';
import { SidebarHeader } from './SidebarHeader';
import { effectiveEntitlements } from '../../utils/plan';
import { isKindUnlocked, packForKind } from '../contentPacks';
import { AssetPickerModal } from './AssetPickerModal';
import { Plan2DModal } from './Plan2DModal';
import { matchesFreePanel, searchFurnitureKinds } from '../furnitureSearch';
import {
  clearRecentKinds,
  getFavoriteKinds,
  getRecentKinds,
  LIB_DRAG_MIME,
  LIBRARY_FAMILIES,
  pushRecentKind,
  removeRecentKind,
  saveFavoriteKinds,
  toggleFavoriteKind
} from '../libraryPrefs';
import {
  LIBRARY_SUGGESTIONS,
  moveItem,
  orderKindsByFavorites,
  orderKindsWithRecents
} from '../libraryOrder';
import {
  dissolveGroup,
  groupName,
  isGroupLocked,
  renameGroup,
  setGroupLocked
} from '../groups';
import { CHECKER_STYLE } from './uiStyles';
import { makeId } from '../utils/format';
import { LAYERS, getLayerState, layerCounts, toggleLayerFlag } from '../layers';
import {
  BRAND_SLOT_LABELS,
  HEX_RE,
  applyBrandToList,
  applyBrandToItem,
  brandNewFurniture,
  countBranded,
  brandContrastChecks,
  applyBrandToFreePanel,
  sanitizeBrand
} from '../brand';
import {
  addTemplate,
  extractTemplate,
  instantiateTemplate,
  loadTemplates,
  removeTemplate,
  type SpaceTemplate
} from '../templates';
import {
  buildClipboard,
  clipboardSummary,
  clearClipboard,
  pasteIntoProject,
  readClipboard,
  writeClipboard,
  type ClipboardPayload
} from '../clipboard';
import {
  deleteVersion,
  getVersion,
  listVersions,
  restoreProjectFromVersion,
  saveVersion,
  type SpaceVersionSummary
} from '../versions';
import { makeVersionPreview } from '../versionPreview';
import { getRoomBounds, resolveVenue } from '../geometry/room';
import { VisualAdjust } from './VisualAdjust';
import type { PanelVisual } from '../types';
import {
  CATALOG_SUBFAMILIES,
  countKindsBySubfamily,
  isometricThumbDataUrl,
  sortCatalogKinds,
  subfamilyForKind,
  type CatalogSort
} from '../catalogFamilies';
import { getSizePresets, sizeOutOfRangeWarning } from '../dimensionPresets';
import { PART_COLORS, partColorSlots, sanitizePartColors } from '../partColors';
import { chairsAroundTable, stoolsAlongCounter } from '../seating';
import {
  LIGHT_INTENSITY_MAX,
  LIGHT_INTENSITY_MIN,
  isLightKind,
  normalizeLightIntensity
} from '../lightingOptions';
import { copyVisualFraming } from '../visualTransform';
import { cutoutFrameFromDataUrl } from '../autoCutout';
import {
  downloadTemplateFile,
  parseTemplateJson,
  renameTemplate,
  templatePreviewDataUrl,
  touchTemplateUsage,
  unusedTemplateIds
} from '../templates';
import {
  diffProjectVersions,
  purgeOrphanVersions,
  saveBackupVersion,
  setVersionLocked
} from '../versions';
import { purgeOrphanClipboard } from '../clipboard';
import { USAGE_NOTES, hasSeenUsageNote, markUsageNoteSeen, type UsageNoteId } from '../usageNotes';
import { estimateMockzStorage, formatStorageSize } from '../../utils/storageUsage';
import { listSpaceProjects } from '../state/projectStore';
import { downloadProjectFile, parseProjectFile } from '../projectFile';
import {
  layerDisplayName,
  createCustomLayerMeta,
  customLayerIds,
  lockAllLayers,
  moveLayerMeta,
  orderedLayerIds,
  renameLayerMeta,
  showAllLayers,
  unlockAllLayers
} from '../layers';
import { buildSceneClipboard } from '../sceneClipboard';
import { ConfirmDialog } from './ConfirmDialog';

/** Date lisible d'une version : 29/12/2026 · 14:32. */
function formatVersionDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} · ${p2(d.getHours())}:${p2(
    d.getMinutes()
  )}`;
}

export interface SelectedElement {
  type: 'furniture' | 'freePanel';
  id: string;
}

interface ElementsPanelProps {
  project: SpaceProject;
  mutateProject: (updater: (p: SpaceProject) => SpaceProject) => void;
  assetData: Record<string, string>;
  importFiles: (files: File[]) => Promise<AssetMeta[]>;
  selectedElement: SelectedElement | null;
  selectedElements?: SelectedElement[];
  activeSpaceId?: string;
  onActiveSpaceChange?: (id: string) => void;
  onSelectElement: (el: SelectedElement | null) => void;
}

const KIND_ICONS: Record<FurnitureKind, React.ComponentType<{ className?: string }>> = {
  table: Table2,
  shelf: Layers,
  counter: Store,
  vitrine: PanelsTopLeft,
  cube: Box,
  pillar: Columns3,
  paillote: Tent,
  bike: Bike,
  foosball: Goal,
  swing: Armchair,
  figure: Users,
  flowerpot: Flower2,
  lamp: Lamp,
  garland: Sparkles,
  kakemono: GalleryVerticalEnd,
  banner: Flag,
  carpet: SquareDashed,
  stanchion: Fence,
  buffet: UtensilsCrossed,
  barrier: RectangleHorizontal,
  sign: Type,
  arche: DoorOpen,
  star: Lightbulb,
  bench: Sofa,
  stage: Theater,
  screen: Monitor,
  speaker: Speaker,
  plant: Sprout,
  bouquet: Flower,
  tree: TreeDeciduous,
  palm: TreePalm,
  parasol: Umbrella,
  road: Route,
  pavement: Grid3x3,
  grass: LeafyGreen,
  // Catalogue étendu (phase 5)
  armchair: Armchair,
  sofa: Sofa,
  pouf: Cuboid,
  stool: CircleDot,
  highTable: Table,
  lowTable: TableProperties,
  sideTable: Table2,
  cornerCounter: Store,
  brochureRack: BookOpen,
  rack: Shirt,
  mannequin: PersonStanding,
  posTerminal: Calculator,
  fridge: Refrigerator,
  displayFridge: Snowflake,
  coffeeMachine: Coffee,
  waterFountain: Droplets,
  bin: Trash2,
  extinguisher: FireExtinguisher,
  stepStool: Footprints,
  screenWall: Columns3,
  pictureRail: RailSymbol,
  barCounter: Martini,
  beerTower: Beer,
  chafingDish: UtensilsCrossed,
  iceBin: Box,
  cakeStand: Cake,
  menuBoard: ClipboardList,
  candyFloss: CandyCane,
  platform: Theater,
  stairs: MoveUp,
  truss: Cable,
  micStand: Mic,
  mixer: SlidersVertical,
  curtain: Blinds,
  backdrop: Presentation,
  discoBall: Disc3,
  smokeMachine: Cloud,
  logoProjector: Projector,
  projectionScreen: MonitorPlay,
  gazebo: TentTree,
  marquee: Tent,
  cornhole: Target,
  jenga: Boxes,
  photobooth: Camera,
  arcade: Gamepad2,
  pingPong: CircleDot,
  prizeWheel: Dices,
  vauban: Fence,
  bollard: TrafficCone,
  streetLamp: Lamp,
  hedge: Shrub,
  bush: Clover,
  hangingPlanter: Sprout,
  decking: Grid2x2,
  gravel: Grip,
  slabs: Grid3x3,
  curb: RectangleHorizontal,
  fountain: Droplet,
  roadSign: Signpost,
  bananaTree: TreePalm,
  bamboo: Wheat,
  oliveTree: TreeDeciduous,
  ficus: TreePine,
  cactus: Flower,
  grasses: Leaf,
  greenWall: LeafyGreen,
  trailingPlant: Vegan,
  frames: Frame,
  neon: Zap,
  clock: Clock,
  mirror: Scan,
  wallSticker: Sticker,
  easel: Paintbrush,
  urn: Amphora
};

const PRIMARY_KIND_LABELS: Partial<Record<FurnitureKind, string>> = {
  plant: 'Couleur du pot',
  bouquet: 'Couleur du vase',
  tree: 'Couleur du tronc',
  palm: 'Couleur du tronc',
  bench: 'Couleur du banc',
  stage: 'Couleur de l’estrade',
  screen: 'Couleur de l’écran',
  speaker: 'Couleur des enceintes',
  parasol: 'Couleur de la toile',
  road: 'Couleur de la chaussée',
  pavement: 'Couleur des pavés',
  grass: 'Couleur du gazon'
};

const ACCENT_KIND_LABELS: Partial<Record<FurnitureKind, string>> = {
  plant: 'Accent (feuillage, tiges)',
  bouquet: 'Accent (fleurs)',
  tree: 'Accent (feuillage)',
  palm: 'Accent (palmes)',
  bench: 'Accent (piètement)',
  stage: 'Accent (nez de marche)',
  screen: 'Accent (cadre, pieds)',
  speaker: 'Accent (grilles, liseré)',
  parasol: 'Accent (mât, baleines)',
  road: 'Accent (marquage)',
  pavement: 'Accent (joints)',
  grass: 'Accent (bandes de tonte)'
};

const KAKEMONO_STYLES: Array<{ id: DecorStyle; label: string; summary: string }> = [
  { id: 'round', label: 'Sur pied', summary: 'Kakémono sur pied' },
  { id: 'rollup', label: 'Roll-up', summary: 'Roll-up' },
  { id: 'xstand', label: 'En X', summary: 'Kakémono en X' },
  { id: 'wall', label: 'Mural', summary: 'Toile murale' }
];

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

const Segmented: React.FC<{
  options: Array<{ id: string; label: string }>;
  value: string;
  onChange: (id: string) => void;
}> = ({ options, value, onChange }) => (
  <div className="flex gap-1 rounded-xl border border-dark-800 bg-dark-950/50 p-1">
    {options.map((o) => {
      const active = value === o.id;
      return (
        <button
          key={o.id}
          type="button"
          aria-pressed={active}
          onClick={() => onChange(o.id)}
          className={`min-w-0 flex-1 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[10px] font-bold transition-colors ${
            active
              ? 'bg-gold-400 text-dark-950'
              : 'text-dark-300 hover:bg-dark-800/80 hover:text-dark-100'
          }`}
        >
          {o.label}
        </button>
      );
    })}
  </div>
);

const Stepper: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  unit?: string;
}> = ({ label, value, min, max, onChange, unit }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="text-[10px] font-semibold text-dark-400">{label}</span>
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        aria-label={`Diminuer ${label}`}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-sm font-bold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-30"
      >
        −
      </button>
      <span className="w-12 text-center font-mono text-xs font-bold text-dark-50">
        {value}
        {unit ? ` ${unit}` : ''}
      </span>
      <button
        type="button"
        aria-label={`Augmenter ${label}`}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-sm font-bold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-30"
      >
        +
      </button>
    </div>
  </div>
);

export const ElementsPanel: React.FC<ElementsPanelProps> = ({
  project,
  mutateProject,
  assetData,
  importFiles,
  selectedElement,
  selectedElements,
  activeSpaceId,
  onActiveSpaceChange,
  onSelectElement
}) => {
  const [pickerTarget, setPickerTarget] = useState<
    'inner' | 'outer' | 'brand' | 'decor' | 'archeSvg' | null
  >(null);
  const [importing, setImporting] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [pillarFace, setPillarFace] = useState(0);
  const [openSection, setOpenSection] = useState<
    | 'library'
    | 'placed'
    | 'opts'
    | 'dims'
    | 'colors'
    | 'free-look'
    | 'layers'
    | 'brand'
    | 'reuse'
    | 'versions'
    | 'settings'
    | null
  >('library');
  const [libQuery, setLibQuery] = useState('');
  const [libFamily, setLibFamily] = useState<string>('all');
  const [libSubfamily, setLibSubfamily] = useState<string>('all');
  const [libSort, setLibSort] = useState<CatalogSort>('default');
  const [favorites, setFavorites] = useState<string[]>(() => getFavoriteKinds());
  const [dragGhost, setDragGhost] = useState<{ label: string; x: number; y: number } | null>(null);

  // Fantôme sous le curseur pendant le glisser d'un élément de la bibliothèque.
  useEffect(() => {
    if (!dragGhost) return;
    const onMove = (e: DragEvent) => {
      setDragGhost((g) => (g ? { ...g, x: e.clientX, y: e.clientY } : g));
    };
    const onEnd = () => setDragGhost(null);
    window.addEventListener('dragover', onMove);
    window.addEventListener('dragend', onEnd);
    return () => {
      window.removeEventListener('dragover', onMove);
      window.removeEventListener('dragend', onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dragGhost !== null]);
  const [recents, setRecents] = useState<string[]>(() => getRecentKinds());
  const [packNotice, setPackNotice] = useState<string | null>(null);
  const [alignRefLast, setAlignRefLast] = useState(false);
  const [distGaps, setDistGaps] = useState(false);
  const [alignNotice, setAlignNotice] = useState<string | null>(null);
  const [usageNote, setUsageNote] = useState<{ id: UsageNoteId; title: string; text: string } | null>(null);
  const [settingsNotice, setSettingsNotice] = useState('');
  const [storageTick, setStorageTick] = useState(0);
  const toggleSection = (
    id:
      | 'library'
      | 'placed'
      | 'opts'
      | 'dims'
      | 'colors'
      | 'free-look'
      | 'layers'
      | 'brand'
      | 'reuse'
      | 'versions'
      | 'settings'
  ) => {
    const next = openSection === id ? null : id;
    if (next === 'layers' || next === 'brand' || next === 'reuse' || next === 'versions') {
      if (!hasSeenUsageNote(next)) {
        markUsageNoteSeen(next);
        setUsageNote({ id: next, ...USAGE_NOTES[next] });
      } else {
        setUsageNote(null);
      }
    } else {
      setUsageNote(null);
    }
    setOpenSection(next);
  };

  // Phase 3 : visuels, modèles, presse-papiers, versions.
  const [freeVisualFace, setFreeVisualFace] = useState<'inner' | 'outer'>('inner');
  const [templates, setTemplates] = useState<SpaceTemplate[]>(() => loadTemplates());
  const [templateName, setTemplateName] = useState('');
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(() => readClipboard());
  const [reuseNotice, setReuseNotice] = useState('');
  const [versions, setVersions] = useState<SpaceVersionSummary[]>(() =>
    listVersions(project.id)
  );
  useEffect(() => {
    const refresh = () => setVersions(listVersions(project.id));
    window.addEventListener('mockz:versions-updated', refresh);
    return () => window.removeEventListener('mockz:versions-updated', refresh);
  }, [project.id]);
  const storageUsage = useMemo(
    () => estimateMockzStorage(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storageTick, versions, clipboard, templates]
  );
  const [versionName, setVersionName] = useState('');
  const [versionBusy, setVersionBusy] = useState(false);
  const [versionNotice, setVersionNotice] = useState('');
  const [visualNotice, setVisualNotice] = useState('');
  const [cutoutBusy, setCutoutBusy] = useState(false);
  const tplFileRef = useRef<HTMLInputElement>(null);
  const mockzFileRef = useRef<HTMLInputElement>(null);
  const brandLogoRef = useRef<HTMLInputElement>(null);
  const [restoreTarget, setRestoreTarget] = useState<SpaceVersionSummary | null>(null);

  const furniture = useMemo(() => project.furniture ?? [], [project.furniture]);
  const freePanels = useMemo(() => project.freePanels ?? [], [project.freePanels]);
  const total = furniture.length + freePanels.length;

  const selectionList = useMemo<SelectedElement[]>(() => {
    if (selectedElements && selectedElements.length > 0) return selectedElements;
    return selectedElement ? [selectedElement] : [];
  }, [selectedElements, selectedElement]);
  const selectionKey = selectionList.map((s) => `${s.type}:${s.id}`).join('|');

  const selectedFurnitureItems = selectionList
    .filter((s) => s.type === 'furniture')
    .map((s) => furniture.find((f) => f.id === s.id))
    .filter((f): f is FurnitureItem => !!f);
  const selectedFreeItems = selectionList
    .filter((s) => s.type === 'freePanel')
    .map((s) => freePanels.find((f) => f.id === s.id))
    .filter((f): f is FreePanelItem => !!f);

  const multiFurnitureSameKind =
    selectionList.length > 1 &&
    selectedFreeItems.length === 0 &&
    selectedFurnitureItems.length === selectionList.length &&
    selectedFurnitureItems.every((f) => f.kind === selectedFurnitureItems[0]?.kind);
  const multiFreeSameKind =
    selectionList.length > 1 &&
    selectedFurnitureItems.length === 0 &&
    selectedFreeItems.length === selectionList.length;
  const multiMixed =
    selectionList.length > 1 && !multiFurnitureSameKind && !multiFreeSameKind;
  const multiSelectionCount = selectionList.length;

  const selectedFurniture =
    selectedFurnitureItems.length > 0 && (selectionList.length === 1 || multiFurnitureSameKind)
      ? selectedFurnitureItems[0]
      : null;
  const selectedFree =
    selectedFreeItems.length > 0 && (selectionList.length === 1 || multiFreeSameKind)
      ? selectedFreeItems[0]
      : null;

  // Sélectionner un élément ouvre directement la bonne section de réglages ;
  // désélectionner revient à la bibliothèque.
  useEffect(() => {
    setPillarFace(0);
    if (selectionList.length === 0) {
      setOpenSection((prev) =>
        prev === 'opts' || prev === 'dims' || prev === 'colors' || prev === 'free-look'
          ? 'library'
          : prev
      );
      return;
    }
    if (selectionList.length > 1) {
      if (multiFurnitureSameKind) {
        const kind = selectedFurnitureItems[0]?.kind;
        const hasOpts =
          !!kind &&
          [
            'table',
            'shelf',
            'figure',
            'cube',
            'pillar',
            'stanchion',
            'paillote',
            'flowerpot',
            'lamp',
            'garland',
            'kakemono',
            'banner',
            'carpet',
            'barrier',
            'sign',
            'arche',
            'star'
          ].includes(kind);
        setOpenSection(hasOpts ? 'opts' : 'dims');
        return;
      }
      if (multiFreeSameKind) {
        setOpenSection('free-look');
        return;
      }
      return;
    }
    const only = selectionList[0];
    if (only.type === 'freePanel') {
      setOpenSection('free-look');
      return;
    }
    const item = furniture.find((f) => f.id === only.id);
    const hasOpts =
      !!item &&
      [
        'table',
        'shelf',
        'figure',
        'cube',
        'pillar',
        'stanchion',
        'paillote',
        'flowerpot',
        'lamp',
        'garland',
        'kakemono',
        'banner',
        'carpet',
        'barrier',
        'sign',
        'arche'
      ].includes(item.kind);
    setOpenSection(hasOpts ? 'opts' : 'dims');
  }, [selectionKey]);

  // ── Calques du catalogue ────────────────────────────────
  const layers = project.layers;
  const toggleLayer = (id: LayerId, flag: 'visible' | 'locked') => {
    mutateProject((prev) => ({ ...prev, layers: toggleLayerFlag(prev.layers, id, flag) }));
  };
  const layerStats = layerCounts(project);

  // ── Charte de marque ────────────────────────────────────
  const brand = useMemo(() => sanitizeBrand(project.brand), [project.brand]);
  const updateBrand = (patch: Partial<BrandPalette>) => {
    mutateProject((prev) => ({ ...prev, brand: { ...sanitizeBrand(prev.brand), ...patch } }));
  };
  const setBrandColor = (index: number, hex: string) => {
    if (!HEX_RE.test(hex)) return;
    const colors = [...brand.colors] as BrandPalette['colors'];
    colors[index] = hex.toLowerCase();
    updateBrand({ colors });
  };
  const applyBrandToSelection = () => {
    const ids = new Set(selectedFurnitureItems.map((f) => f.id));
    const freeIds = new Set(selectedFreeItems.map((f) => f.id));
    if (ids.size === 0 && freeIds.size === 0) return;
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        ids.has(f.id) ? applyBrandToItem(f, brand) : f
      ),
      freePanels: (prev.freePanels ?? []).map((f) =>
        freeIds.has(f.id) ? applyBrandToFreePanel(f, brand) : f
      )
    }));
  };
  const applyBrandToAll = () => {
    mutateProject((prev) => ({
      ...prev,
      furniture: applyBrandToList(prev.furniture ?? [], brand),
      freePanels: (prev.freePanels ?? []).map((f) => applyBrandToFreePanel(f, brand))
    }));
  };
  const brandedCount = countBranded(furniture, brand);

  // ── Modèles d'aménagement & presse-papiers entre projets ──
  const selectedFurnitureIds = selectedFurnitureItems.map((f) => f.id);
  const selectedFreeIds = selectedFreeItems.map((f) => f.id);

  const saveSelectionAsTemplate = () => {
    const tpl = extractTemplate(templateName || 'Modèle', project, {
      furnitureIds: selectedFurnitureIds,
      freePanelIds: selectedFreeIds
    });
    if (!tpl) {
      setReuseNotice('Sélectionnez d’abord des éléments à enregistrer.');
      return;
    }
    setTemplates(addTemplate(tpl));
    setTemplateName('');
    setReuseNotice(
      `Modèle « ${tpl.name} » enregistré (${tpl.entries.length} élément${
        tpl.entries.length > 1 ? 's' : ''
      }).`
    );
  };

  const deleteSavedTemplate = (id: string) => {
    setTemplates(removeTemplate(id));
    setReuseNotice('Modèle supprimé.');
  };

  const insertTemplate = (tpl: SpaceTemplate) => {
    touchTemplateUsage(tpl.id);
    const rv = resolveVenue(project.venue);
    const b = getRoomBounds(rv);
    const inst = instantiateTemplate(tpl, {
      center: { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 },
      clamp: (x, z, w, d) => ({
        x: Math.max(b.minX + w / 2, Math.min(b.maxX - w / 2, x)),
        z: Math.max(b.minZ + d / 2, Math.min(b.maxZ - d / 2, z))
      })
    });
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), ...inst.furniture],
      freePanels: [...(prev.freePanels ?? []), ...inst.freePanels],
      zones: [...(prev.zones ?? []), ...inst.zones],
      ...(inst.meta?.tour ? { tour: inst.meta.tour } : {}),
      ...(inst.meta?.ambience ? { ambience: inst.meta.ambience } : {}),
      ...(inst.meta?.views
        ? {
            views: [
              ...(prev.views ?? []),
              ...inst.meta.views.map((v) => ({ ...v, id: makeId('view') }))
            ]
          }
        : {})
    }));
    const n = inst.furniture.length + inst.freePanels.length + inst.zones.length;
    const extras = [
      inst.meta?.tour ? 'parcours' : '',
      inst.meta?.ambience ? 'ambiance' : '',
      inst.meta?.views?.length ? `${inst.meta.views.length} vue${inst.meta.views.length > 1 ? 's' : ''}` : ''
    ].filter(Boolean);
    setReuseNotice(
      `Modèle « ${tpl.name} » inséré : ${n} élément${n > 1 ? 's' : ''}${extras.length ? ` · ${extras.join(', ')}` : ''}.`
    );
  };

  const handleTemplateImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const tpl = parseTemplateJson(text);
      if (!tpl) {
        setReuseNotice('Fichier de modèle illisible.');
        return;
      }
      setTemplates(addTemplate(tpl));
      setReuseNotice(`Modèle « ${tpl.name} » importé (${tpl.entries.length} éléments).`);
    } catch {
      setReuseNotice('Fichier de modèle illisible.');
    }
  };

  const handleTemplateExport = (tpl: SpaceTemplate) => {
    const name = downloadTemplateFile(tpl);
    setReuseNotice(`Modèle exporté : ${name}`);
  };

  const handleTemplateRename = (tpl: SpaceTemplate) => {
    const name = window.prompt('Renommer le modèle', tpl.name);
    if (!name || !name.trim()) return;
    setTemplates(renameTemplate(tpl.id, name));
    setReuseNotice('Modèle renommé.');
  };

  const handleBrandLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const fr = new FileReader();
    fr.onload = () => {
      const url = String(fr.result || '');
      if (url) updateBrand({ logoDataUrl: url });
    };
    fr.readAsDataURL(file);
  };

  const copyWholeScene = () => {
    const payload = buildSceneClipboard(project);
    if (!payload) {
      setReuseNotice('La scène est vide : rien à copier.');
      return;
    }
    writeClipboard(payload);
    setClipboard(payload);
    setReuseNotice(
      `Scène copiée : ${payload.items.length} élément${payload.items.length > 1 ? 's' : ''} · ${payload.sourceName}.`
    );
  };

  const copySelection = () => {
    const payload = buildClipboard(project, {
      furnitureIds: selectedFurnitureIds,
      freePanelIds: selectedFreeIds
    });
    if (!payload) {
      setReuseNotice('Sélectionnez un élément à copier.');
      return;
    }
    writeClipboard(payload);
    setClipboard(payload);
    setReuseNotice(`Copié : ${clipboardSummary(payload)}.`);
  };

  const pasteClipboardIntoProject = () => {
    if (!clipboard) return;
    const rv = resolveVenue(project.venue);
    const b = getRoomBounds(rv);
    const res = pasteIntoProject(project, clipboard, {
      x: (b.minX + b.maxX) / 2,
      z: (b.minZ + b.maxZ) / 2
    });
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), ...res.furniture],
      freePanels: [...(prev.freePanels ?? []), ...res.freePanels],
      zones: [...(prev.zones ?? []), ...res.zones],
      assets: res.assets
    }));
    setReuseNotice(
      `Collé : ${res.added} élément${res.added > 1 ? 's' : ''} de « ${clipboard.sourceName} ».`
    );
  };

  const forgetClipboard = () => {
    clearClipboard();
    setClipboard(null);
    setReuseNotice('Presse-papiers vidé.');
  };

  // ── Versions nommées ────────────────────────────────────
  const saveNamedVersion = async () => {
    if (versionBusy) return;
    setVersionBusy(true);
    try {
      const preview = await makeVersionPreview(project);
      saveVersion(project, versionName, preview);
      setVersions(listVersions(project.id));
      setVersionName('');
      setVersionNotice(
        preview
          ? 'Version enregistrée avec aperçu.'
          : 'Version enregistrée (aperçu indisponible sur cet appareil).'
      );
    } catch {
      setVersionNotice('Enregistrement impossible : stockage plein ou indisponible.');
    } finally {
      setVersionBusy(false);
    }
  };

  const toggleVersionLock = (v: SpaceVersionSummary) => {
    setVersionLocked(project.id, v.id, !v.locked);
    setVersions(listVersions(project.id));
    setVersionNotice(v.locked ? 'Version déverrouillée.' : 'Version verrouillée : suppression impossible.');
  };

  const compareVersion = (v: SpaceVersionSummary) => {
    const ver = getVersion(project.id, v.id);
    if (!ver) {
      setVersionNotice('Version introuvable.');
      return;
    }
    const d = diffProjectVersions(ver.project, project);
    const fmt = (x: { added: number; removed: number; modified: number }) =>
      `+${x.added}/−${x.removed}/~${x.modified}`;
    setVersionNotice(
      `Écart avec « ${v.name} » (avant → maintenant) : mobilier ${fmt(d.furniture)} · panneaux libres ${fmt(d.freePanels)} · zones ${fmt(d.zones)} · panneaux muraux ${fmt(d.panels)}.`
    );
  };

  const exportMockz = () => {
    const name = downloadProjectFile(project);
    setVersionNotice(`Projet exporté : ${name}`);
  };

  const importMockz = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = parseProjectFile(await file.text());
      if (!parsed) {
        setVersionNotice('Fichier .mockz illisible.');
        return;
      }
      if (!window.confirm(`Remplacer le projet courant par « ${parsed.name} » ?`)) return;
      saveBackupVersion(project, 'avant import .mockz');
      mutateProject(() => ({
        ...parsed,
        id: project.id,
        share: project.share,
        updatedAt: new Date().toISOString()
      }));
      setVersions(listVersions(project.id));
      setVersionNotice(`Projet importé : « ${parsed.name} ».`);
    } catch {
      setVersionNotice('Fichier .mockz illisible.');
    }
  };

  const removeNamedVersion = (id: string) => {
    deleteVersion(project.id, id);
    setVersions(listVersions(project.id));
    setVersionNotice('Version supprimée.');
  };

  const restoreNamedVersion = () => {
    if (!restoreTarget) return;
    const version = getVersion(project.id, restoreTarget.id);
    setRestoreTarget(null);
    if (!version) {
      setVersionNotice('Version introuvable.');
      return;
    }
    saveBackupVersion(project, `avant restauration « ${version.name} »`);
    mutateProject((prev) => restoreProjectFromVersion(prev, version));
    setVersions(listVersions(project.id));
    onSelectElement(null);
    setVersionNotice(
      `Version « ${version.name} » restaurée. Une sauvegarde automatique a été créée ; ⌘Z permet aussi de revenir en arrière.`
    );
  };

  const addFurniture = (kind: FurnitureKind) => {
    if (!isKindUnlocked(kind, effectiveEntitlements())) {
      const pack = packForKind(kind);
      setPackNotice(
        `« ${FURNITURE_SPECS[kind].label} » fait partie du pack « ${pack?.name ?? 'premium'} » — débloquez-le dans Offre & packs (tableau de bord).`
      );
      return;
    }
    setPackNotice(null);
    const id = makeId('fur');
    const spec = FURNITURE_SPECS[kind];
    let x: number;
    let z: number;
    let rotation = 0;
    if (kind === 'carpet') {
      // Tapis posé automatiquement au seuil de l'entrée, dans l'axe de la porte
      const spot = entranceCarpetPlacement(project.venue, spec.defaults.depth, spec.defaults.width);
      x = spot.x;
      z = spot.z;
      rotation = spot.rotation;
    } else {
      const spot = freeSpot(project, spec.defaults.width, spec.defaults.depth);
      x = spot.x;
      z = spot.z;
    }
    const item = brandNewFurniture(project, createFurnitureItem(kind, id, x, z, rotation));
    mutateProject((prev) => ({
      ...prev,
      furniture: [...(prev.furniture ?? []), item]
    }));
    setRecents(pushRecentKind(kind));
    onSelectElement({ type: 'furniture', id });
  };

  const addFreePanel = () => {
    const id = makeId('fpl');
    const spot = freeSpot(project, 1.2, 0.3);
    const item = createFreePanelItem(id, spot.x, spot.z, 0);
    mutateProject((prev) => ({
      ...prev,
      freePanels: [...(prev.freePanels ?? []), item]
    }));
    onSelectElement({ type: 'freePanel', id });
  };

  const updateFurniture = (id: string, patch: Partial<FurnitureItem>) => {
    const ids =
      multiFurnitureSameKind && selectedFurniture && id === selectedFurniture.id
        ? new Set(selectedFurnitureItems.map((f) => f.id))
        : new Set([id]);
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) => (ids.has(f.id) ? { ...f, ...patch } : f))
    }));
  };

  const updateFree = (id: string, patch: Partial<FreePanelItem>) => {
    const ids =
      multiFreeSameKind && selectedFree && id === selectedFree.id
        ? new Set(selectedFreeItems.map((f) => f.id))
        : new Set([id]);
    mutateProject((prev) => ({
      ...prev,
      freePanels: (prev.freePanels ?? []).map((f) => (ids.has(f.id) ? { ...f, ...patch } : f))
    }));
  };

  /** Verrouiller / masquer un élément précis (liste), sans effet de groupe. */
  const toggleFurnitureFlag = (id: string, key: 'locked' | 'hidden') => {
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        f.id === id ? { ...f, [key]: !f[key] } : f
      )
    }));
  };

  const toggleFreeFlag = (id: string, key: 'locked' | 'hidden') => {
    mutateProject((prev) => ({
      ...prev,
      freePanels: (prev.freePanels ?? []).map((f) =>
        f.id === id ? { ...f, [key]: !f[key] } : f
      )
    }));
  };

  const updatePillarFace = (faceIndex: number, patch: Partial<PillarFaceBrand>) => {
    if (!selectedFurniture) return;
    const faces = pillarFaceBrands(selectedFurniture).map((face, idx) =>
      idx === faceIndex ? { ...face, ...patch } : face
    );
    updateFurniture(selectedFurniture.id, { faceBrands: faces });
  };

  const removeElement = (type: 'furniture' | 'freePanel', id: string) => {
    mutateProject((prev) =>
      type === 'furniture'
        ? { ...prev, furniture: (prev.furniture ?? []).filter((f) => f.id !== id) }
        : { ...prev, freePanels: (prev.freePanels ?? []).filter((f) => f.id !== id) }
    );
    if (selectedElement?.id === id) onSelectElement(null);
  };

  const duplicateSelected = () => {
    if (selectedFurniture) {
      const id = makeId('fur');
      const copy: FurnitureItem = {
        ...selectedFurniture,
        id,
        x: round2(selectedFurniture.x + 0.4),
        z: round2(selectedFurniture.z + 0.4)
      };
      mutateProject((prev) => ({ ...prev, furniture: [...(prev.furniture ?? []), copy] }));
      onSelectElement({ type: 'furniture', id });
    } else if (selectedFree) {
      const id = makeId('fpl');
      const copy: FreePanelItem = {
        ...selectedFree,
        id,
        x: round2(selectedFree.x + 0.4),
        z: round2(selectedFree.z + 0.4)
      };
      mutateProject((prev) => ({ ...prev, freePanels: [...(prev.freePanels ?? []), copy] }));
      onSelectElement({ type: 'freePanel', id });
    }
  };

  const rotateSelected = (deltaDeg: number) => {
    if (selectedFurniture) {
      updateFurniture(selectedFurniture.id, {
        rotation: (selectedFurniture.rotation + (deltaDeg * Math.PI) / 180 + Math.PI * 2) % (Math.PI * 2)
      });
    } else if (selectedFree) {
      updateFree(selectedFree.id, {
        rotation: (selectedFree.rotation + (deltaDeg * Math.PI) / 180 + Math.PI * 2) % (Math.PI * 2)
      });
    }
  };

  const openPicker = (target: 'inner' | 'outer' | 'brand' | 'decor' | 'archeSvg') => {
    if (target === 'brand' || target === 'decor' || target === 'archeSvg') {
      if (!selectedFurniture) return;
    } else if (!selectedFree) {
      return;
    }
    setPickerTarget(target);
  };

  const applyPickedAsset = (assetId: string) => {
    if (pickerTarget === 'archeSvg') {
      if (!selectedFurniture) return;
      updateFurniture(selectedFurniture.id, {
        archeSvgAssetId: assetId,
        archeStyle: 'svg'
      });
      setPickerTarget(null);
      return;
    }
    if (pickerTarget === 'brand') {
      if (!selectedFurniture) return;
      if (selectedFurniture.kind === 'pillar') {
        updatePillarFace(pillarFace, { mode: 'logo', assetId });
      } else {
        updateFurniture(selectedFurniture.id, { brandMode: 'logo', brandAssetId: assetId });
      }
      setPickerTarget(null);
      return;
    }
    if (pickerTarget === 'decor') {
      if (!selectedFurniture) return;
      updateFurniture(selectedFurniture.id, { decorAssetId: assetId });
      setPickerTarget(null);
      return;
    }
    if (!selectedFree || !pickerTarget) return;
    const visual = makePanelVisual(assetId);
    updateFree(selectedFree.id, pickerTarget === 'inner' ? { visual } : { outerVisual: visual });
    setPickerTarget(null);
  };

  const handlePickerImport = async (files: File[]) => {
    setImporting(true);
    try {
      const metas = await importFiles(files);
      const first = metas[0];
      if (!first) return;
      if (pickerTarget === 'archeSvg' && selectedFurniture) {
        updateFurniture(selectedFurniture.id, {
          archeSvgAssetId: first.id,
          archeStyle: 'svg'
        });
        setPickerTarget(null);
      } else if (pickerTarget === 'brand' && selectedFurniture) {
        if (selectedFurniture.kind === 'pillar') {
          updatePillarFace(pillarFace, { mode: 'logo', assetId: first.id });
        } else {
          updateFurniture(selectedFurniture.id, { brandMode: 'logo', brandAssetId: first.id });
        }
        setPickerTarget(null);
      } else if (pickerTarget === 'decor' && selectedFurniture) {
        updateFurniture(selectedFurniture.id, { decorAssetId: first.id });
        setPickerTarget(null);
      } else if (first && selectedFree && pickerTarget) {
        const visual = makePanelVisual(first.id);
        updateFree(selectedFree.id, pickerTarget === 'inner' ? { visual } : { outerVisual: visual });
        setPickerTarget(null);
      }
    } finally {
      setImporting(false);
    }
  };

  const renderKindCard = (kind: FurnitureKind) => {
    const spec = FURNITURE_SPECS[kind];
    const fav = favorites.includes(kind);
    const pack = packForKind(kind);
    const locked = pack ? !isKindUnlocked(kind, effectiveEntitlements()) : false;
    return (
      <div
        key={kind}
        className="mz-lib-cell relative"
        draggable={!locked}
        onDragStart={(e) => {
          e.dataTransfer.setData(LIB_DRAG_MIME, kind);
          e.dataTransfer.setData('text/plain', spec.label);
          e.dataTransfer.effectAllowed = 'copy';
          setDragGhost({ label: spec.label, x: e.clientX, y: e.clientY });
        }}
        onDragEnd={() => setDragGhost(null)}
      >
        {libFamily === 'fav' && (
          <span className="absolute left-1 top-1 z-10 flex gap-0.5">
            <button
              type="button"
              aria-label={`Monter ${spec.label} dans les favoris`}
              onClick={(e) => {
                e.stopPropagation();
                setFavorites(saveFavoriteKinds(moveItem(favorites, kind, -1)));
              }}
              className="flex h-4 w-4 items-center justify-center rounded bg-dark-950/80 text-[9px] text-dark-300 hover:text-gold-400"
            >
              ↑
            </button>
            <button
              type="button"
              aria-label={`Descendre ${spec.label} dans les favoris`}
              onClick={(e) => {
                e.stopPropagation();
                setFavorites(saveFavoriteKinds(moveItem(favorites, kind, 1)));
              }}
              className="flex h-4 w-4 items-center justify-center rounded bg-dark-950/80 text-[9px] text-dark-300 hover:text-gold-400"
            >
              ↓
            </button>
          </span>
        )}
        <button
          type="button"
          title={locked ? `${spec.label} — pack ${pack?.name ?? 'premium'}` : spec.hint}
          onClick={() => addFurniture(kind)}
          className={`mz-lib-tile group relative${locked ? ' is-locked opacity-70' : ''}`}
        >
          <span className="mz-lib-art" aria-hidden="true">
            <img
              src={isometricThumbDataUrl(spec, 56)}
              alt=""
              draggable={false}
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </span>
          <span className="mz-lib-label">{spec.label}</span>
          {locked && (
            <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-md border border-gold-400/40 bg-dark-950/85 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-gold-400">
              Pack
            </span>
          )}
        </button>
        <button
          type="button"
          aria-label={
            fav ? `Retirer ${spec.label} des favoris` : `Ajouter ${spec.label} aux favoris`
          }
          aria-pressed={fav}
          title={fav ? 'Retirer des favoris' : 'Mettre en favori'}
          onClick={(e) => {
            e.stopPropagation();
            setFavorites(toggleFavoriteKind(kind));
          }}
          className="mz-lib-star"
        >
          <Star aria-hidden="true" fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
    );
  };

  const renderFreePanelCard = () => (
    <div
      key="freePanel"
      className="mz-lib-cell"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(LIB_DRAG_MIME, 'freePanel');
        e.dataTransfer.setData('text/plain', 'Panneau libre');
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <button
        type="button"
        title="Panneau double-face libre, déplaçable et pivotable pour construire un stand"
        onClick={addFreePanel}
        className="mz-lib-tile group"
      >
        <span className="mz-lib-art" aria-hidden="true">
          <PanelsTopLeft />
        </span>
        <span className="mz-lib-label">Panneau libre</span>
      </button>
    </div>
  );

  const libQueryActive = libQuery.trim().length > 0;
  const libFiltering = libQueryActive || libFamily !== 'all';
  const libHits = (
    libQueryActive
      ? searchFurnitureKinds(libQuery)
      : libFamily === 'fav'
        ? orderKindsByFavorites(FURNITURE_ORDER, favorites)
        : orderKindsWithRecents(FURNITURE_ORDER, recents)
  ).filter((kind) => {
    if (libSubfamily !== 'all' && subfamilyForKind(kind)?.id !== libSubfamily) return false;
    if (libFamily === 'all') return true;
    if (libFamily === 'fav') return favorites.includes(kind);
    return FURNITURE_SPECS[kind].group === libFamily;
  });
  const sortedLibHits = sortCatalogKinds(libHits, FURNITURE_SPECS, libSort, recents);
  const familyScoped = FURNITURE_ORDER.filter((k) => {
    if (libFamily === 'all') return true;
    if (libFamily === 'fav') return favorites.includes(k);
    return FURNITURE_SPECS[k].group === libFamily;
  });
  const subfamilyCounts = countKindsBySubfamily(familyScoped);
  const familyCount = (id: string) =>
    id === 'all'
      ? FURNITURE_ORDER.length
      : id === 'fav'
        ? favorites.length
        : FURNITURE_ORDER.filter((k) => FURNITURE_SPECS[k].group === id).length;
  const freePanelHit =
    matchesFreePanel(libQuery) && (libFamily === 'all' || libFamily === 'stand');
  const libResultCount = libHits.length + (freePanelHit ? 1 : 0);

  const limits = selectedFurniture ? furnitureLimits(selectedFurniture.kind) : null;
  const hasFurnitureOptions =
    !!selectedFurniture &&
    [
      'table',
      'shelf',
      'figure',
      'cube',
      'pillar',
      'stanchion',
      'paillote',
      'flowerpot',
      'lamp',
      'garland',
      'kakemono',
      'banner',
      'carpet',
      'barrier',
      'sign',
      'arche',
      'star',
      'decking',
      'slabs',
      'gravel',
      'curb',
      'neon',
      'streetLamp',
      'logoProjector',
      'projectionScreen',
      'backdrop',
      'photobooth',
      'arcade',
      'frames',
      'highTable',
      'gazebo',
      'marquee',
      'stage',
      'counter',
      'grass',
      'neon'
    ].includes(selectedFurniture.kind);
  const primaryLabel =
    selectedFurniture && PRIMARY_KIND_LABELS[selectedFurniture.kind]
      ? PRIMARY_KIND_LABELS[selectedFurniture.kind]!
      : selectedFurniture?.kind === 'kakemono'
        ? 'Fond de la toile'
        : selectedFurniture?.kind === 'banner'
          ? 'Fond de la bannière'
          : selectedFurniture?.kind === 'sign'
            ? 'Couleur du lettrage'
            : selectedFurniture?.kind === 'barrier'
              ? 'Fond de la barrière'
              : selectedFurniture?.kind === 'buffet'
                ? 'Couleur de la nappe'
                : selectedFurniture?.kind === 'star'
                  ? 'Couleur du lumineux'
                  : 'Couleur principale';
  const dimLabels =
    selectedFurniture?.kind === 'garland'
      ? { w: 'Portée', d: 'Flèche', h: 'Hauteur d’accroche' }
      : selectedFurniture?.kind === 'banner'
        ? { w: 'Largeur', d: 'Élévation', h: 'Hauteur du visuel' }
        : selectedFurniture &&
            ['road', 'pavement', 'grass'].includes(selectedFurniture.kind)
          ? { w: 'Largeur', d: 'Longueur', h: 'Épaisseur' }
          : { w: 'Largeur', d: 'Profondeur', h: 'Hauteur' };
  const pillarFaces =
    selectedFurniture?.kind === 'pillar' ? pillarFaceBrands(selectedFurniture) : null;
  const activePillarFace = pillarFaces
    ? pillarFaces[Math.max(0, Math.min(3, pillarFace))]
    : null;
  const activePillarLabel = PILLAR_FACE_LABELS[Math.max(0, Math.min(3, pillarFace))];
  const accentLabel =
    selectedFurniture && ACCENT_KIND_LABELS[selectedFurniture.kind]
      ? ACCENT_KIND_LABELS[selectedFurniture.kind]!
      : selectedFurniture?.kind === 'carpet'
        ? 'Accent (bordure, franges)'
        : selectedFurniture?.kind === 'stanchion'
          ? 'Accent (corde, bagues)'
          : selectedFurniture?.kind === 'cube' || selectedFurniture?.kind === 'pillar'
            ? 'Accent (marquage, liseré)'
            : selectedFurniture?.kind === 'flowerpot'
              ? 'Accent (fleurs, feuillage)'
              : selectedFurniture?.kind === 'lamp'
                ? 'Accent (ampoule, lumière)'
                : selectedFurniture?.kind === 'garland'
                  ? 'Accent (ampoules, fanions, fleurs)'
                  : selectedFurniture?.kind === 'kakemono' || selectedFurniture?.kind === 'banner'
                    ? 'Accent (structure, cordes)'
                    : selectedFurniture?.kind === 'buffet'
                      ? 'Accent (liseré, chemin de table)'
                      : selectedFurniture?.kind === 'barrier'
                        ? 'Accent (armature, pieds)'
                        : selectedFurniture?.kind === 'sign'
                          ? 'Accent (mâts, embases)'
                          : selectedFurniture?.kind === 'arche'
                            ? 'Accent (dorures, lettrage)'
                            : selectedFurniture?.kind === 'star'
                              ? 'Accent (socle, mât)'
                              : 'Accent (chaises, pieds, motifs)';
  const optionsSummary = !selectedFurniture
    ? ''
    : selectedFurniture.kind === 'paillote'
      ? `Paillote · ${
          ({ round: 'circulaire', square: 'carrée', rect: 'rectangulaire' } as Record<string, string>)[
            selectedFurniture.pailloteShape ?? 'round'
          ] ?? 'circulaire'
        }`
      : selectedFurniture.kind === 'flowerpot'
        ? `Pot ${
            ({ round: 'rond', square: 'carré', long: 'jardinière' } as Record<string, string>)[
              selectedFurniture.decorStyle ?? 'round'
            ] ?? 'rond'
          }`
        : selectedFurniture.kind === 'lamp'
          ? (selectedFurniture.decorStyle ?? 'floor') === 'spot'
            ? 'Projecteur sur pied'
            : 'Lampadaire'
          : selectedFurniture.kind === 'garland'
            ? `Guirlande ${
                ({ lights: 'lumineuse', flags: 'fanions', foliage: 'végétale' } as Record<
                  string,
                  string
                >)[selectedFurniture.decorStyle ?? 'lights'] ?? 'lumineuse'
              }`
            : selectedFurniture.kind === 'kakemono'
              ? (KAKEMONO_STYLES.find(
                  (s) => s.id === (selectedFurniture.decorStyle ?? 'round')
                )?.summary ?? 'Kakémono sur pied')
              : selectedFurniture.kind === 'figure'
                ? `Figurant · ${
                    (FIGURE_VARIANTS[selectedFurniture.variant ?? 'woman'] ?? FIGURE_VARIANTS.woman)
                      .label
                  }`
                : selectedFurniture.kind === 'banner'
                ? 'Logo suspendu'
                : selectedFurniture.kind === 'carpet'
                  ? `Tapis ${selectedFurniture.carpetShape === 'round' ? 'rond' : 'rectangulaire'}`
                  : selectedFurniture.kind === 'barrier'
                    ? 'Barrière avec visuels'
                    : selectedFurniture.kind === 'sign' || selectedFurniture.kind === 'arche'
                      ? `Lettrage « ${selectedFurniture.brandText || 'MARQUE'} »`
                      : FURNITURE_SPECS[selectedFurniture.kind].label;

  const selectedAlignBoxes: AlignBox[] = [
    ...furniture
      .filter((f) => selectionList.some((s) => s.type === 'furniture' && s.id === f.id))
      .map((f) => ({ id: f.id, x: f.x, z: f.z, width: f.width, depth: f.depth })),
    ...freePanels
      .filter((p) => selectionList.some((s) => s.type === 'freePanel' && s.id === p.id))
      .map((p) => ({ id: p.id, x: p.x, z: p.z, width: p.width, depth: p.depth }))
  ];

  const applyAxisPositions = (updates: Record<string, number>, axis: 'x' | 'z') => {
    if (Object.keys(updates).length === 0) return;
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        updates[f.id] !== undefined ? { ...f, [axis]: updates[f.id] } : f
      ),
      freePanels: (prev.freePanels ?? []).map((f) =>
        updates[f.id] !== undefined ? { ...f, [axis]: updates[f.id] } : f
      )
    }));
  };

  const alignSelection = (axis: 'x' | 'z', mode: AlignMode) => {
    const lastId = selectionList[selectionList.length - 1]?.id ?? null;
    const referenceId = alignRefLast ? lastId : null;
    const updates =
      axis === 'x'
        ? alignBoxesX(selectedAlignBoxes, mode, referenceId)
        : alignBoxesZ(selectedAlignBoxes, mode, referenceId);
    applyAxisPositions(updates, axis);
    setAlignNotice(
      alignRefLast
        ? 'Sélection alignée sur le dernier élément sélectionné.'
        : 'Sélection alignée sur l’ensemble.'
    );
  };

  const distributeSelection = (axis: 'x' | 'z') => {
    const updates = distGaps
      ? distributeBoxesGaps(selectedAlignBoxes, axis)
      : distributeBoxes(selectedAlignBoxes, axis);
    applyAxisPositions(updates, axis);
    setAlignNotice(
      distGaps
        ? 'Répartition avec des intervalles d’air égaux entre les bords.'
        : 'Répartition régulière des centres.'
    );
  };

  const selectedIdsSet = new Set(selectionList.map((s) => s.id));
  const selectionHasGroup =
    furniture.some((f) => selectedIdsSet.has(f.id) && !!f.groupId) ||
    freePanels.some((p) => selectedIdsSet.has(p.id) && !!p.groupId);
  const selectedGroupId =
    furniture.find((f) => selectedIdsSet.has(f.id) && f.groupId)?.groupId ??
    freePanels.find((p) => selectedIdsSet.has(p.id) && p.groupId)?.groupId ??
    null;
  const selectedGroupLocked = selectedGroupId ? isGroupLocked(project, selectedGroupId) : false;

  const groupSelection = () => {
    if (selectionList.length < 2) return;
    const gid = makeId('grp');
    const ids = new Set(selectionList.map((s) => s.id));
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        ids.has(f.id) ? { ...f, groupId: gid } : f
      ),
      freePanels: (prev.freePanels ?? []).map((f) =>
        ids.has(f.id) ? { ...f, groupId: gid } : f
      )
    }));
  };

  const ungroupSelection = () => {
    const ids = new Set(selectionList.map((s) => s.id));
    mutateProject((prev) => ({
      ...prev,
      furniture: (prev.furniture ?? []).map((f) =>
        ids.has(f.id) ? { ...f, groupId: null } : f
      ),
      freePanels: (prev.freePanels ?? []).map((f) =>
        ids.has(f.id) ? { ...f, groupId: null } : f
      )
    }));
  };

  return (
    <div className="pb-6">
      <SidebarHeader
        eyebrow="Mobilier & stands"
        title="Éléments"
        meta={`${total}`}
        description="Meublez et composez vos stands : mobilier, paillote, figurations et panneaux libres à déplacer dans la vue 3D."
        action={
          <button
            type="button"
            onClick={() => setPlanOpen(true)}
            className="inline-flex h-8 flex-shrink-0 items-center gap-1.5 rounded-lg border border-gold-400/40 bg-gold-400/10 px-2.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
            title="Ouvrir le plan 2D pour disposer les éléments au mètre près"
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Plan 2D
          </button>
        }
      />

      <div className="space-y-2 px-3.5 pt-3">
        {usageNote && (
          <div
            role="note"
            className="flex items-start justify-between gap-2 rounded-xl border border-gold-400/25 bg-gold-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-dark-300"
          >
            <span>
              <b className="text-gold-400">{usageNote.title} :</b> {usageNote.text}
            </span>
            <button
              type="button"
              aria-label="Fermer la note d’usage"
              onClick={() => setUsageNote(null)}
              className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md text-dark-400 hover:bg-dark-800 hover:text-dark-100"
            >
              ×
            </button>
          </div>
        )}
        {dragGhost && (
          <div
            className="pointer-events-none fixed z-[70] rounded-lg border border-gold-400/50 bg-dark-950/90 px-2 py-1 text-[10px] font-bold text-gold-300 shadow-lg"
            style={{ left: dragGhost.x + 12, top: dragGhost.y + 12 }}
          >
            {dragGhost.label}
          </div>
        )}
        {multiMixed && (
          <div
            role="status"
            className="rounded-xl border border-dark-700/70 bg-dark-950/40 px-3 py-2 text-[10px] leading-relaxed text-dark-300"
          >
            <b className="text-dark-100">{multiSelectionCount} éléments sélectionnés</b> de types
            différents : les réglages communs ne s’appliquent pas. Sélectionne des éléments du même
            type pour les modifier ensemble, ou appuie sur Suppr pour tout retirer.
          </div>
        )}
        {selectedFurniture && (
          <button
            type="button"
            onClick={() => addFurniture(selectedFurniture.kind)}
            className="w-full rounded-xl border border-dark-700/70 bg-dark-950/50 px-3 py-2 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
          >
            + Ajouter un autre {FURNITURE_SPECS[selectedFurniture.kind].label}
          </button>
        )}
        {(multiFurnitureSameKind || multiFreeSameKind) && (
          <div
            role="status"
            className="rounded-xl border border-gold-400/25 bg-gold-400/[0.06] px-3 py-2 text-[10px] leading-relaxed text-dark-200"
          >
            <b className="text-gold-400">{multiSelectionCount} éléments du même type</b> : les
            réglages ci-dessous s’appliquent à toute la sélection.
          </div>
        )}
        {selectedAlignBoxes.length >= 2 && (
          <div
            role="group"
            aria-label="Aligner et répartir la sélection"
            className="rounded-xl border border-dark-800 bg-dark-950/50 px-3 py-2.5"
          >
            <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
              Aligner la sélection
            </p>
            <div className="mt-1 flex gap-1" role="group" aria-label="Référence d’alignement">
              <button
                type="button"
                aria-pressed={!alignRefLast}
                onClick={() => setAlignRefLast(false)}
                className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                  !alignRefLast
                    ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                    : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                }`}
              >
                Ensemble
              </button>
              <button
                type="button"
                aria-pressed={alignRefLast}
                onClick={() => setAlignRefLast(true)}
                className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                  alignRefLast
                    ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                    : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                }`}
              >
                Dernier sélectionné
              </button>
            </div>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {(
                [
                  ['x', 'start', 'Gauche', 'Aligner sur le bord gauche de la sélection (X min)'],
                  ['x', 'center', 'Centre', 'Centrer la sélection sur X'],
                  ['x', 'end', 'Droite', 'Aligner sur le bord droit de la sélection (X max)'],
                  ['z', 'start', 'Avant', 'Aligner sur le bord avant de la sélection (Z min)'],
                  ['z', 'center', 'Milieu', 'Centrer la sélection sur Z'],
                  ['z', 'end', 'Arrière', 'Aligner sur le bord arrière de la sélection (Z max)']
                ] as Array<['x' | 'z', AlignMode, string, string]>
              ).map(([axis, mode, label, title]) => (
                <button
                  key={`${axis}-${mode}`}
                  type="button"
                  title={title}
                  onClick={() => alignSelection(axis, mode)}
                  className="min-w-0 whitespace-nowrap rounded-lg border border-dark-700/70 bg-dark-950/50 px-1.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                >
                  {label}
                </button>
              ))}
            </div>
            {selectedAlignBoxes.length >= 3 && (
              <>
                <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
                  Répartir également
                </p>
                <div className="mt-1 flex gap-1" role="group" aria-label="Mode de répartition">
                  <button
                    type="button"
                    aria-pressed={!distGaps}
                    onClick={() => setDistGaps(false)}
                    className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                      !distGaps
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    Centres
                  </button>
                  <button
                    type="button"
                    aria-pressed={distGaps}
                    onClick={() => setDistGaps(true)}
                    className={`min-w-0 flex-1 whitespace-nowrap rounded-lg border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                      distGaps
                        ? 'border-gold-400/50 bg-gold-400/10 text-gold-400'
                        : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                    }`}
                  >
                    Air égal (bords)
                  </button>
                </div>
                <div className="mt-1 grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    title="Répartir les éléments à intervalles égaux le long de X"
                    onClick={() => distributeSelection('x')}
                    className="min-w-0 whitespace-nowrap rounded-lg border border-dark-700/70 bg-dark-950/50 px-1.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                  >
                    En largeur (X)
                  </button>
                  <button
                    type="button"
                    title="Répartir les éléments à intervalles égaux le long de Z"
                    onClick={() => distributeSelection('z')}
                    className="min-w-0 whitespace-nowrap rounded-lg border border-dark-700/70 bg-dark-950/50 px-1.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                  >
                    En profondeur (Z)
                  </button>
                </div>
              </>
            )}
            <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.12em] text-dark-400">
              Groupe
            </p>
            <div className="mt-1 grid grid-cols-2 gap-1">
              <button
                type="button"
                title="Réunir la sélection : les éléments se sélectionnent et se déplacent ensemble"
                onClick={groupSelection}
                className="min-w-0 whitespace-nowrap rounded-lg border border-dark-700/70 bg-dark-950/50 px-1.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
              >
                Grouper
              </button>
              <button
                type="button"
                disabled={!selectionHasGroup}
                title={
                  selectionHasGroup
                    ? 'Séparer les éléments groupés'
                    : 'Aucun élément groupé dans la sélection'
                }
                onClick={ungroupSelection}
                className="min-w-0 whitespace-nowrap rounded-lg border border-dark-700/70 bg-dark-950/50 px-1.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Dégrouper
              </button>
            </div>
            {selectedGroupId && (
              <div className="mt-2 rounded-lg border border-dark-800 bg-dark-950/40 p-2">
                <label className="block">
                  <span className="text-[10px] font-semibold text-dark-400">Nom du groupe</span>
                  <input
                    type="text"
                    value={project.groupMeta?.[selectedGroupId]?.name ?? ''}
                    placeholder={groupName(project, selectedGroupId) === 'Groupe sans nom' ? 'Groupe sans nom' : groupName(project, selectedGroupId)}
                    onChange={(e) =>
                      mutateProject((prev) => renameGroup(prev, selectedGroupId, e.target.value))
                    }
                    aria-label="Nom du groupe"
                    className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1.5 text-[11px] text-dark-50 outline-none placeholder:text-dark-500 focus:border-gold-400/60"
                  />
                </label>
                <label className="mt-2 flex items-center gap-2 text-[10px] text-dark-300">
                  <input
                    type="checkbox"
                    checked={selectedGroupLocked}
                    onChange={(e) =>
                      mutateProject((prev) =>
                        setGroupLocked(prev, selectedGroupId, e.target.checked)
                      )
                    }
                    className="h-3.5 w-3.5 accent-gold-400"
                  />
                  <span>Verrouiller le groupe (déplacement et retrait bloqués)</span>
                </label>
                <button
                  type="button"
                  onClick={() => mutateProject((prev) => dissolveGroup(prev, selectedGroupId))}
                  className="mt-2 w-full rounded-lg border border-dark-700/70 px-2 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-red-400/50 hover:text-red-300"
                >
                  Supprimer le groupe (garder les éléments)
                </button>
              </div>
            )}
            {alignNotice && (
              <p role="status" className="mt-2 text-[10px] font-semibold text-gold-300">
                {alignNotice}
              </p>
            )}
          </div>
        )}
        {/* Bibliothèque */}
        <Collapsible
          title="Ajouter un élément"
          summary={
            libFiltering
              ? `${libResultCount} résultat${libResultCount > 1 ? 's' : ''}${
                  libQueryActive
                    ? ` · « ${libQuery.trim().slice(0, 28)} »`
                    : ` · ${
                        LIBRARY_FAMILIES.find((f) => f.id === libFamily)?.label ?? ''
                      }`
                }`
              : `${FURNITURE_ORDER.length + 1} éléments · mobilier, déco, scène, circulation, stand`
          }
          open={openSection === 'library'}
          onToggle={() => toggleSection('library')}
        >
          <div className="relative mb-2.5">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dark-500"
              aria-hidden="true"
            />
            <input
              type="text"
              role="searchbox"
              aria-label="Rechercher un élément à ajouter"
              enterKeyHint="search"
              autoComplete="off"
              spellCheck={false}
              value={libQuery}
              onChange={(e) => setLibQuery(e.target.value)}
              placeholder="Rechercher : plante, kakémono, route…"
              className="w-full rounded-xl border border-dark-700/70 bg-dark-950/70 py-2 pl-8 pr-8 text-[11px] font-semibold text-dark-50 outline-none transition-colors placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
            />
            {libQuery.length > 0 && (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setLibQuery('')}
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mz-lib-chips" role="group" aria-label="Filtrer par famille">
            {LIBRARY_FAMILIES.map((f) => (
              <button
                key={f.id}
                type="button"
                className="mz-lib-chip"
                aria-pressed={libFamily === f.id}
                onClick={() => setLibFamily(f.id)}
              >
                {f.label} ({familyCount(f.id)})
              </button>
            ))}
          </div>
          <div className="mz-lib-chips" role="group" aria-label="Filtrer par sous-famille">
            <button
              type="button"
              className="mz-lib-chip"
              aria-pressed={libSubfamily === 'all'}
              onClick={() => setLibSubfamily('all')}
            >
              Toutes ({familyScoped.length})
            </button>
            {CATALOG_SUBFAMILIES.filter((sf) => (subfamilyCounts[sf.id] ?? 0) > 0).map((sf) => (
              <button
                key={sf.id}
                type="button"
                className="mz-lib-chip"
                aria-pressed={libSubfamily === sf.id}
                onClick={() => setLibSubfamily(sf.id)}
              >
                {sf.label} ({subfamilyCounts[sf.id]})
              </button>
            ))}
          </div>
          <label className="mb-2 flex items-center gap-2 text-[10px] text-dark-400">
            <span className="font-semibold">Tri</span>
            <select
              aria-label="Trier la bibliothèque"
              value={libSort}
              onChange={(e) => setLibSort(e.target.value as CatalogSort)}
              className="rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1 text-[10px] font-semibold text-dark-100 outline-none focus:border-gold-400/60"
            >
              <option value="default">Par défaut</option>
              <option value="date">Ajouts récents</option>
              <option value="size-desc">Plus grands d’abord</option>
              <option value="size-asc">Plus petits d’abord</option>
            </select>
          </label>

          {packNotice && (
            <div
              role="status"
              className="mb-2 rounded-xl border border-gold-400/40 bg-gold-400/10 px-3 py-2 text-[10px] leading-relaxed text-gold-300"
            >
              {packNotice}
            </div>
          )}

          {libFiltering ? (
            libResultCount === 0 ? (
              <div className="rounded-xl border border-dashed border-dark-700/60 px-3 py-3 text-center text-[10px] leading-relaxed text-dark-400">
                {libQueryActive ? (
                  <span className="block">
                    Aucun élément pour « {libQuery.trim()} ». Essayez plutôt :
                    <span className="mt-1.5 flex flex-wrap justify-center gap-1">
                      {LIBRARY_SUGGESTIONS.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setLibQuery(s)}
                          className="rounded-full border border-dark-700/70 px-2 py-0.5 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                        >
                          {s}
                        </button>
                      ))}
                    </span>
                  </span>
                ) : libFamily === 'fav'
                    ? 'Aucun favori pour l’instant : touchez l’étoile d’un élément pour le retrouver ici.'
                    : 'Aucun élément dans cette famille.'}
              </div>
            ) : (
              <>
                <div className="mz-lib-grid">
                  {sortedLibHits.map(renderKindCard)}
                  {freePanelHit && renderFreePanelCard()}
                </div>
                <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                  {libResultCount} élément{libResultCount > 1 ? 's' : ''} sur{' '}
                  {FURNITURE_ORDER.length + 1}. Effacez la recherche ou revenez à « Tout » pour
                  revoir toutes les familles.
                </p>
              </>
            )
          ) : (
            <>
              {recents.length > 0 && (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                      Récents
                    </p>
                    <button
                      type="button"
                      onClick={() => setRecents(clearRecentKinds())}
                      title="Effacer la liste des derniers ajouts"
                      className="text-[10px] font-semibold text-dark-400 transition-colors hover:text-red-300"
                    >
                      Effacer
                    </button>
                    {FURNITURE_SPECS[recents[0] as FurnitureKind] && (
                      <button
                        type="button"
                        onClick={() => addFurniture(recents[0] as FurnitureKind)}
                        title={`Ajouter à nouveau : glisser ou cliquer`}
                        className="min-w-0 truncate text-[10px] font-semibold text-gold-400 transition-colors hover:text-gold-300"
                      >
                        ↺ Ajouter {FURNITURE_SPECS[recents[0] as FurnitureKind].label}
                      </button>
                    )}
                  </div>
                  <div className="mz-lib-grid">
                    {recents
                      .filter((k) => FURNITURE_SPECS[k as FurnitureKind])
                      .map((k) => (
                        <div key={`recent-${k}`} className="relative">
                          {renderKindCard(k as FurnitureKind)}
                          <button
                            type="button"
                            aria-label={`Retirer ${FURNITURE_SPECS[k as FurnitureKind].label} des récents`}
                            title="Retirer des récents"
                            onClick={() => setRecents(removeRecentKind(k))}
                            className="absolute -right-1 -top-1 z-10 flex h-4 w-4 items-center justify-center rounded-full border border-dark-700 bg-dark-900 text-[9px] text-dark-300 hover:border-red-400/60 hover:text-red-300"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                  </div>
                </>
              )}
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">Mobilier</p>
              <div className="mz-lib-grid">
                {FURNITURE_ORDER.filter((k) => FURNITURE_SPECS[k].group === 'mobilier').map(renderKindCard)}
              </div>

              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                Scène &amp; figuration
              </p>
              <div className="mz-lib-grid">
                {FURNITURE_ORDER.filter((k) => FURNITURE_SPECS[k].group === 'scene').map(renderKindCard)}
              </div>

              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                Déco &amp; suspension
              </p>
              <div className="mz-lib-grid">
                {FURNITURE_ORDER.filter((k) => FURNITURE_SPECS[k].group === 'decor').map(
                  renderKindCard
                )}
              </div>

              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                Circulation &amp; sol
              </p>
              <div className="mz-lib-grid">
                {FURNITURE_ORDER.filter((k) => FURNITURE_SPECS[k].group === 'circulation').map(
                  renderKindCard
                )}
              </div>

              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-dark-400">
                Stand
              </p>
              <div className="mz-lib-grid">{renderFreePanelCard()}</div>
              <p className="mt-2 text-[10px] leading-relaxed text-dark-400">
                Glissez un élément dans la vue 3D pour le déplacer au sol, à l’intérieur comme en
                dehors de l’enceinte. Le tapis se pose à l’entrée ; le cube accepte une lettre ou un
                logo sur ses 6 faces, le pilier sur chacune de ses 4 faces latérales.
              </p>
            </>
          )}
        </Collapsible>

        {/* Éléments placés */}
        <Collapsible
          title="Éléments placés"
          summary={
            total === 0
              ? 'Aucun élément sur la scène'
              : `${total} élément${total > 1 ? 's' : ''} · ${
                  selectedFurniture
                    ? FURNITURE_SPECS[selectedFurniture.kind].label
                    : selectedFree
                      ? 'Panneau libre'
                      : 'aucun sélectionné'
                }`
          }
          open={openSection === 'placed'}
          onToggle={() => toggleSection('placed')}
        >
          {total === 0 ? (
            <div className="rounded-xl border border-dashed border-dark-700/60 px-3 py-3 text-center text-[10px] leading-relaxed text-dark-400">
              Aucun élément pour l’instant. Ajoutez un meuble ou un panneau libre ci-dessus.
            </div>
          ) : (
            <div className="custom-scrollbar max-h-52 space-y-1 overflow-y-auto pr-0.5">
              {freePanels.map((fp) => {
                const active = selectionList.some(
                  (s) => s.type === 'freePanel' && s.id === fp.id
                );
                return (
                  <div
                    key={fp.id}
                    className={`flex items-center gap-1 rounded-lg border pr-1 transition-colors ${
                      active
                        ? 'border-gold-400/40 bg-gold-400/[0.08]'
                        : 'border-dark-800 bg-dark-950/50 hover:border-dark-700'
                    } ${fp.hidden ? 'opacity-55' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectElement({ type: 'freePanel', id: fp.id })}
                      className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left"
                    >
                      <PanelsTopLeft className="h-3 w-3 flex-shrink-0 text-gold-400" />
                      <span className="truncate text-[10px] font-semibold text-dark-200">
                        {fp.label || 'Panneau libre'}
                      </span>
                      <span className="ml-auto flex-shrink-0 font-mono text-[10px] text-dark-400">
                        {fmtNumber(fp.x, 2)} · {fmtNumber(fp.z, 2)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={
                        fp.hidden
                          ? 'Afficher le panneau libre dans la vue 3D'
                          : 'Masquer le panneau libre dans la vue 3D'
                      }
                      aria-pressed={!!fp.hidden}
                      title={fp.hidden ? 'Afficher dans la vue 3D' : 'Masquer dans la vue 3D'}
                      onClick={() => toggleFreeFlag(fp.id, 'hidden')}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                    >
                      {fp.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      aria-label={
                        fp.locked
                          ? 'Déverrouiller le panneau libre'
                          : 'Verrouiller le panneau libre'
                      }
                      aria-pressed={!!fp.locked}
                      title={fp.locked ? 'Déverrouiller' : 'Verrouiller le déplacement'}
                      onClick={() => toggleFreeFlag(fp.id, 'locked')}
                      className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-dark-800 hover:text-dark-100 ${
                        fp.locked ? 'text-gold-400' : 'text-dark-400'
                      }`}
                    >
                      {fp.locked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      aria-label="Supprimer le panneau libre"
                      onClick={() => removeElement('freePanel', fp.id)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
              {furniture.map((item) => {
                const spec = FURNITURE_SPECS[item.kind];
                const Icon = KIND_ICONS[item.kind];
                const active = selectionList.some(
                  (s) => s.type === 'furniture' && s.id === item.id
                );
                return (
                  <div
                    key={item.id}
                    className={`flex items-center gap-1 rounded-lg border pr-1 transition-colors ${
                      active
                        ? 'border-gold-400/40 bg-gold-400/[0.08]'
                        : 'border-dark-800 bg-dark-950/50 hover:border-dark-700'
                    } ${item.hidden ? 'opacity-55' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectElement({ type: 'furniture', id: item.id })}
                      className="flex min-w-0 flex-1 items-center gap-2 px-2.5 py-1.5 text-left"
                    >
                      <Icon className="h-3 w-3 flex-shrink-0 text-gold-400" />
                      <span className="truncate text-[10px] font-semibold text-dark-200">
                        {item.kind === 'table'
                          ? item.tableShape === 'round'
                            ? 'Table ronde'
                            : item.tableShape === 'oval'
                              ? 'Table ovale'
                              : 'Table & chaises'
                          : spec.label}
                        {item.kind === 'table' && (item.chairs ?? 0) > 0
                          ? ` · ${item.chairs} ch.`
                          : ''}
                      </span>
                      <span className="ml-auto flex-shrink-0 font-mono text-[10px] text-dark-400">
                        {fmtNumber(item.x, 2)} · {fmtNumber(item.z, 2)}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label={
                        item.hidden
                          ? `Afficher ${spec.label} dans la vue 3D`
                          : `Masquer ${spec.label} dans la vue 3D`
                      }
                      aria-pressed={!!item.hidden}
                      title={item.hidden ? 'Afficher dans la vue 3D' : 'Masquer dans la vue 3D'}
                      onClick={() => toggleFurnitureFlag(item.id, 'hidden')}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                    >
                      {item.hidden ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      aria-label={
                        item.locked
                          ? `Déverrouiller ${spec.label}`
                          : `Verrouiller ${spec.label}`
                      }
                      aria-pressed={!!item.locked}
                      title={item.locked ? 'Déverrouiller' : 'Verrouiller le déplacement'}
                      onClick={() => toggleFurnitureFlag(item.id, 'locked')}
                      className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-dark-800 hover:text-dark-100 ${
                        item.locked ? 'text-gold-400' : 'text-dark-400'
                      }`}
                    >
                      {item.locked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer ${spec.label}`}
                      onClick={() => removeElement('furniture', item.id)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </Collapsible>

        {/* Barre de l'élément sélectionné */}
        {selectedFurniture && limits && (
          <div
            aria-label="Réglages de l’élément"
            className="flex items-center justify-between gap-2 rounded-xl border border-gold-400/30 bg-gold-400/[0.05] px-3 py-2"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-gold-400/30 bg-gold-400/10 text-gold-400">
                {(() => {
                  const Icon = KIND_ICONS[selectedFurniture.kind];
                  return <Icon className="h-3.5 w-3.5" />;
                })()}
              </span>
              <div className="min-w-0">
                <span className="block truncate text-xs font-bold text-dark-50">
                  {FURNITURE_SPECS[selectedFurniture.kind].label}
                  {multiFurnitureSameKind ? ` × ${multiSelectionCount}` : ''}
                </span>
                <span className="block truncate font-mono text-[10px] text-dark-400">
                  {multiFurnitureSameKind
                    ? 'Réglages groupés'
                    : `${fmtNumber(selectedFurniture.x, 2)} · ${fmtNumber(selectedFurniture.z, 2)} m`}
                </span>
              </div>
            </div>
            {!multiFurnitureSameKind && (
              <div className="flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="Pivoter −15°"
                  aria-label="Pivoter de −15 degrés"
                  onClick={() => rotateSelected(-15)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Pivoter +15°"
                  aria-label="Pivoter de +15 degrés"
                  onClick={() => rotateSelected(15)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <RotateCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Dupliquer"
                  aria-label="Dupliquer l’élément"
                  onClick={duplicateSelected}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Supprimer"
                  aria-label="Supprimer l’élément"
                  onClick={() => removeElement('furniture', selectedFurniture.id)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Réglages spécifiques au type (options & marquage) */}
        {selectedFurniture && limits && hasFurnitureOptions && (
          <Collapsible
            title="Options & marquage"
            summary={optionsSummary}
            open={openSection === 'opts'}
            onToggle={() => toggleSection('opts')}
          >
            {selectedFurniture.kind === 'carpet' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Forme du tapis</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'rect', label: 'Rectangulaire' },
                      { id: 'round', label: 'Rond' }
                    ]}
                    value={selectedFurniture.carpetShape ?? 'rect'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { carpetShape: id as CarpetShape })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Le tapis rond garde son diamètre sur le plus petit côté et s’affiche avec ses
                  cercles en bordure. Le tapis rectangulaire démarre au seuil de l’entrée.
                </p>
              </div>
            )}

            {(selectedFurniture.kind === 'sign' || selectedFurniture.kind === 'neon') && (
              <div className="space-y-2.5">
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">
                    {selectedFurniture.kind === 'neon' ? 'Texte du néon' : 'Texte lumineux 3D'}
                  </span>
                  <input
                    type="text"
                    aria-label={
                      selectedFurniture.kind === 'neon'
                        ? 'Texte du néon'
                        : 'Texte du lettrage lumineux'
                    }
                    value={
                      selectedFurniture.brandText ??
                      (selectedFurniture.kind === 'neon' ? 'OUVERT' : 'MARQUE')
                    }
                    maxLength={24}
                    onChange={(e) =>
                      updateFurniture(selectedFurniture.id, { brandText: e.target.value })
                    }
                    placeholder="Aucun texte"
                    className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/60"
                  />
                  <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                    {selectedFurniture.kind === 'neon'
                      ? 'Lettres néon lumineuses sur socle et mâts fins, dans la couleur du néon.'
                      : 'Lettres 3D extrudées. Vider le champ retire le texte.'}
                  </p>
                </div>
                {selectedFurniture.kind === 'sign' && (
                <>
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">Support</span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'on', label: 'Avec mâts' },
                        { id: 'off', label: 'Sans support' }
                      ]}
                      value={selectedFurniture.support === false ? 'off' : 'on'}
                      onChange={(id) =>
                        updateFurniture(selectedFurniture.id, { support: id === 'on' })
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                    Sans support : uniquement les lettres 3D posées au sol, aucun mât ni socle.
                  </p>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">Verso</span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'both', label: 'Recto-verso' },
                        { id: 'front', label: 'Recto seul' }
                      ]}
                      value={selectedFurniture.verso === false ? 'front' : 'both'}
                      onChange={(id) =>
                        updateFurniture(selectedFurniture.id, { verso: id === 'both' })
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                    Recto-verso : le texte reste lisible des deux côtés. Recto seul : pas de
                    lettrage retourné, mais le volume extrudé reste visible de dos, comme un logo
                    3D réel que l’on voit depuis l’arrière.
                  </p>
                </div>
                </>
                )}
              </div>
            )}

            {selectedFurniture.kind === 'arche' && (
              <div className="space-y-2.5">
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">
                    Type d’arche
                  </span>
                  <select
                    aria-label="Type d’arche"
                    value={selectedFurniture.archeStyle ?? 'orientale'}
                    onChange={(e) =>
                      updateFurniture(selectedFurniture.id, {
                        archeStyle: e.target.value as ArcheStyle
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] font-semibold text-dark-50 outline-none transition-colors focus:border-gold-400/60"
                  >
                    <option value="orientale">Brisée orientale</option>
                    <option value="romane">Romane (arche ronde)</option>
                    <option value="gothique">Gothique (ogive)</option>
                    <option value="portique">Portique droit</option>
                    <option value="svg">SVG importé (Illustrator)</option>
                  </select>
                  {(selectedFurniture.archeStyle ?? 'orientale') === 'svg' && (
                    <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-dark-800 bg-dark-900/50 p-1.5">
                      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dark-700/70 bg-dark-950">
                        {selectedFurniture.archeSvgAssetId &&
                        assetData[selectedFurniture.archeSvgAssetId]?.includes('svg') ? (
                          <img
                            src={assetData[selectedFurniture.archeSvgAssetId]}
                            alt=""
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <ImageIcon className="h-4 w-4 text-dark-500" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span className="block truncate text-[10px] font-semibold text-dark-200">
                          {selectedFurniture.archeSvgAssetId
                            ? project.assets.find(
                                (a) => a.id === selectedFurniture.archeSvgAssetId
                              )?.name ?? 'SVG importé'
                            : 'Aucun SVG choisi'}
                        </span>
                        <span className="block text-[10px] text-dark-400">
                          Forme découpée et extrudée, les vides transparents restent ajourés
                        </span>
                      </div>
                      {selectedFurniture.archeSvgAssetId && (
                        <button
                          type="button"
                          onClick={() =>
                            updateFurniture(selectedFurniture.id, {
                              archeSvgAssetId: null
                            })
                          }
                          className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                        >
                          Retirer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openPicker('archeSvg')}
                        className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                      >
                        {selectedFurniture.archeSvgAssetId ? 'Changer' : 'Choisir'}
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">
                    Sur le sommet de l’arche
                  </span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'none', label: 'Aucun' },
                        { id: 'text', label: 'Texte' },
                        { id: 'logo', label: 'Logo' }
                      ]}
                      value={selectedFurniture.archeTop ?? 'text'}
                      onChange={(id) => {
                        const mode = id as ArcheTop;
                        updateFurniture(selectedFurniture.id, { archeTop: mode });
                        if (
                          mode === 'logo' &&
                          !selectedFurniture.decorAssetId
                        ) {
                          openPicker('decor');
                        }
                      }}
                    />
                  </div>
                </div>
                {(selectedFurniture.archeTop ?? 'text') === 'text' && (
                  <div>
                    <span className="text-[10px] font-semibold text-dark-400">
                      Texte du sommet
                    </span>
                    <input
                      type="text"
                      aria-label="Texte du sommet de l’arche"
                      value={selectedFurniture.brandText ?? 'MARQUE'}
                      maxLength={24}
                      onChange={(e) =>
                        updateFurniture(selectedFurniture.id, { brandText: e.target.value })
                      }
                      placeholder="Aucun texte"
                      className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-dark-50 outline-none transition-colors placeholder:text-dark-500 focus:border-gold-400/60"
                    />
                    <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                      Lettres 3D extrudées. Vider le champ retire le texte.
                    </p>
                  </div>
                )}
                {(selectedFurniture.archeTop ?? 'text') !== 'none' && (
                  <div>
                    <span className="text-[10px] font-semibold text-dark-400">Verso</span>
                    <div className="mt-1">
                      <Segmented
                        options={[
                          { id: 'both', label: 'Recto-verso' },
                          { id: 'front', label: 'Recto seul' }
                        ]}
                        value={selectedFurniture.verso === false ? 'front' : 'both'}
                        onChange={(id) =>
                          updateFurniture(selectedFurniture.id, { verso: id === 'both' })
                        }
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedFurniture.kind === 'flowerpot' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Forme du pot</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'round', label: 'Rond' },
                      { id: 'square', label: 'Carré' },
                      { id: 'long', label: 'Jardinière' }
                    ]}
                    value={selectedFurniture.decorStyle ?? 'round'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { decorStyle: id as DecorStyle })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Rond : pot terracotta et buisson fleuri. Carré : bac et arbuste.
                  Jardinière : bac allongé et rangée de plantations.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'kakemono' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Type de kakémono</span>
                <div className="mt-1">
                  <Segmented
                    options={KAKEMONO_STYLES.map((s) => ({ id: s.id, label: s.label }))}
                    value={selectedFurniture.decorStyle ?? 'round'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { decorStyle: id as DecorStyle })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Sur pied : pieds croisés et mâts latéraux. Roll-up : base enrouleur et
                  cassette. En X : croix arrière et œillets. Mural : toile fine sans pied.
                </p>
                <span className="mt-2.5 block text-[10px] font-semibold text-dark-400">
                  Impression du verso
                </span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'simple', label: 'Verso simple' },
                      { id: 'double', label: 'Double face lisible' }
                    ]}
                    value={selectedFurniture.kakemonoDouble ? 'double' : 'simple'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, {
                        kakemonoDouble: id === 'double'
                      })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Le verso simple reprend le visuel inversé. Le double face retourne le visuel
                  pour qu’il se lise dans le bon sens de l’autre côté du kakémono.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'lamp' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Type de lumière</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'floor', label: 'Lampadaire' },
                      { id: 'spot', label: 'Projecteur' }
                    ]}
                    value={selectedFurniture.decorStyle ?? 'floor'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { decorStyle: id as DecorStyle })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Lampadaire : mât et abat-jour diffusant. Projecteur : trépied et tête orientée
                  vers le sol.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'garland' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">
                  Type de guirlande
                </span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'lights', label: 'Lumineuse' },
                      { id: 'flags', label: 'Fanions' },
                      { id: 'foliage', label: 'Végétale' }
                    ]}
                    value={selectedFurniture.decorStyle ?? 'lights'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { decorStyle: id as DecorStyle })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Portée = largeur tendue, Flèche = creux de la chaînette, Hauteur = hauteur
                  d’accroche des deux extrémités.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'star' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Support</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'on', label: 'Avec socle' },
                      { id: 'off', label: 'Sans support' }
                    ]}
                    value={selectedFurniture.support === false ? 'off' : 'on'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { support: id === 'on' })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Sans support : le logo ou texte 3D est posé directement au sol, sans socle ni
                  mât.
                </p>
              </div>
            )}

            {(selectedFurniture.kind === 'kakemono' ||
              selectedFurniture.kind === 'banner' ||
              selectedFurniture.kind === 'barrier' ||
              selectedFurniture.kind === 'star' ||
              selectedFurniture.kind === 'carpet' ||
              (selectedFurniture.kind === 'arche' &&
                (selectedFurniture.archeTop ?? 'text') === 'logo') ||
              selectedFurniture.kind === 'backdrop' ||
              selectedFurniture.kind === 'projectionScreen' ||
              selectedFurniture.kind === 'photobooth' ||
              selectedFurniture.kind === 'arcade' ||
              selectedFurniture.kind === 'frames') && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">
                  {selectedFurniture.kind === 'star'
                    ? 'Logo ou visuel lumineux (SVG, PNG, JPG)'
                    : selectedFurniture.kind === 'arche'
                      ? 'Logo du sommet de l’arche (SVG, PNG, JPG)'
                      : selectedFurniture.kind === 'carpet'
                        ? 'Visuel imprimé sur le tapis (SVG, PNG, JPG)'
                        : 'Visuel ou logo imprimé'}
                </span>
                <div className="mt-1.5 flex items-center gap-2.5">
                  <div
                    className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dark-700/70"
                    style={CHECKER_STYLE}
                  >
                    {selectedFurniture.decorAssetId &&
                    assetData[selectedFurniture.decorAssetId] ? (
                      <img
                        src={assetData[selectedFurniture.decorAssetId]}
                        alt="Visuel de la toile"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <ImageIcon className="h-5 w-5 text-dark-500" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-dark-100">
                      {selectedFurniture.decorAssetId
                        ? project.assets.find((a) => a.id === selectedFurniture.decorAssetId)
                            ?.name ?? 'Visuel'
                        : 'Aucun visuel'}
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => openPicker('decor')}
                        className="rounded-lg border border-dark-700/70 px-2.5 py-1 text-[10px] font-semibold text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                      >
                        {selectedFurniture.decorAssetId ? 'Changer' : 'Choisir'}
                      </button>
                      {selectedFurniture.decorAssetId && (
                        <button
                          type="button"
                          onClick={() =>
                            updateFurniture(selectedFurniture.id, { decorAssetId: null })
                          }
                          className="rounded-lg border border-dark-700/70 px-2.5 py-1 text-[10px] font-semibold text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                        >
                          Retirer
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  {selectedFurniture.kind === 'star'
                    ? 'Un SVG est découpé et extrudé en volume lumineux, teinté par la couleur du lumineux ci-dessus ; ses vides transparents restent ajourés (motif visible à travers). Un PNG ou JPG s’affiche sur une plaque lumineuse.'
                    : selectedFurniture.kind === 'arche'
                      ? 'Le logo est affiché sur une plaque au sommet, sur les deux faces (ou recto seul selon l’option Verso). Un SVG est préférable pour un rendu net.'
                      : selectedFurniture.kind === 'carpet'
                        ? 'Le visuel est imprimé à plat au centre du tapis rectangulaire, dans sa bordure, sans déformation. Un tapis rond reste uni.'
                        : 'Le visuel est imprimé sur les deux faces, ajusté sans déformation. Un PNG/SVG transparent laisse apparaître le fond de la toile.'}
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'paillote' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">
                  Forme de la paillote
                </span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'round', label: 'Circulaire' },
                      { id: 'square', label: 'Carrée' },
                      { id: 'rect', label: 'Rectangulaire' }
                    ]}
                    value={selectedFurniture.pailloteShape ?? 'round'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, {
                        pailloteShape: id as PailloteShape
                      })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Circulaire : toiture conique. Carrée : toit pyramide à 4 pentes.
                  Rectangulaire : toit en croupe allongé avec poteaux intermédiaires.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'table' && (
              <div className="space-y-2.5">
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">Forme du plateau</span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'rect', label: 'Rectangulaire' },
                        { id: 'round', label: 'Ronde' },
                        { id: 'oval', label: 'Ovale' }
                      ]}
                      value={selectedFurniture.tableShape ?? 'rect'}
                      onChange={(id) =>
                        updateFurniture(selectedFurniture.id, { tableShape: id as TableShape })
                      }
                    />
                  </div>
                </div>
                <Stepper
                  label="Chaises autour"
                  value={Math.max(0, Math.min(12, selectedFurniture.chairs ?? 0))}
                  min={0}
                  max={12}
                  onChange={(v) => updateFurniture(selectedFurniture.id, { chairs: v })}
                />
              </div>
            )}

            {['table', 'counter', 'barCounter', 'cornerCounter'].includes(selectedFurniture.kind) && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">
                  {selectedFurniture.kind === 'table' ? 'Assises autour de la table' : 'Tabourets le long du comptoir'}
                </span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(selectedFurniture.kind === 'table' ? [4, 6, 8] : [2, 4, 6]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => {
                        const extra =
                          selectedFurniture.kind === 'table'
                            ? chairsAroundTable(selectedFurniture, n)
                            : stoolsAlongCounter(selectedFurniture, n);
                        mutateProject((prev) => ({
                          ...prev,
                          furniture: [...(prev.furniture ?? []), ...extra]
                        }));
                      }}
                      className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      + {n} {selectedFurniture.kind === 'table' ? 'assises' : 'tabourets'}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {selectedFurniture.kind === 'shelf' && (
              <Stepper
                label="Niveaux"
                value={Math.max(2, Math.min(6, selectedFurniture.levels ?? 4))}
                min={2}
                max={6}
                onChange={(v) => updateFurniture(selectedFurniture.id, { levels: v })}
              />
            )}

            {selectedFurniture.kind === 'figure' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Silhouette</span>
                <div className="mt-1">
                  <div className="grid grid-cols-3 gap-1">
                    {(Object.entries(FIGURE_VARIANTS) as Array<
                      [FigureVariant, { label: string }]
                    >).map(([id, v]) => {
                      const active = (selectedFurniture.variant ?? 'woman') === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            const preset = figureVariantPreset(id);
                            updateFurniture(selectedFurniture.id, {
                              variant: id,
                              height: preset.height,
                              width: preset.width,
                              depth: preset.depth
                            });
                          }}
                          className={`min-h-[28px] rounded-lg border px-1.5 py-1 text-[10px] font-semibold leading-tight transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/15 text-gold-300'
                              : 'border-dark-800 bg-dark-950/60 text-dark-300 hover:border-dark-600 hover:text-dark-100'
                          }`}
                        >
                          {v.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Silhouettes aux proportions réelles : enfant 1,15 m, ado 1,55 m, fille et
                  garçon ~1,1 m, serveur et hôtesse avec plateau ou tablette, agent en gilet,
                  photographe, personne âgée à la canne, fauteuil roulant, poussette, couple ou
                  groupe de trois, groupes de quatre à six et fauteuil roulant avec accompagnant.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'figure' && (
              <div className="space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">Pose</span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'stand', label: 'Debout' },
                        { id: 'sit', label: 'Assis' }
                      ]}
                      value={selectedFurniture.figurePose ?? 'stand'}
                      onChange={(id) =>
                        updateFurniture(selectedFurniture.id, {
                          figurePose: id as 'stand' | 'sit'
                        })
                      }
                    />
                  </div>
                </div>
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">Orientation</span>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      aria-pressed={!selectedFurniture.lookAt}
                      onClick={() => updateFurniture(selectedFurniture.id, { lookAt: null })}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                        !selectedFurniture.lookAt
                          ? 'border-gold-400/60 bg-gold-400/15 text-gold-300'
                          : 'border-dark-800 text-dark-300 hover:border-dark-600'
                      }`}
                    >
                      Libre
                    </button>
                    <button
                      type="button"
                      aria-pressed={!!selectedFurniture.lookAt}
                      onClick={() =>
                        updateFurniture(selectedFurniture.id, { lookAt: { x: 0, z: 0 } })
                      }
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold ${
                        selectedFurniture.lookAt
                          ? 'border-gold-400/60 bg-gold-400/15 text-gold-300'
                          : 'border-dark-800 text-dark-300 hover:border-dark-600'
                      }`}
                    >
                      Vers le centre
                    </button>
                  </div>
                </div>
              </div>
            )}

            {selectedFurniture.kind === 'stage' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Forme de l’estrade</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'rect', label: 'Rectangulaire' },
                      { id: 'round', label: 'Ronde' }
                    ]}
                    value={selectedFurniture.stageShape ?? 'rect'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, {
                        stageShape: id as 'rect' | 'round'
                      })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  L’estrade ronde garde un plateau circulaire centré sur son emprise, avec sa
                  marche à l’avant.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'counter' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Forme du comptoir</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'rect', label: 'Droit' },
                      { id: 'curve', label: 'Courbe' }
                    ]}
                    value={selectedFurniture.counterShape ?? 'rect'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, {
                        counterShape: id as 'rect' | 'curve'
                      })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  Le comptoir courbe dessine un arc tourné vers l’avant du stand, avec plateau
                  continu et plinthe assortie.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'grass' && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Bordure du gazon</span>
                <div className="mt-1">
                  <Segmented
                    options={[
                      { id: 'none', label: 'Sans bordure' },
                      { id: 'border', label: 'Avec bordure' }
                    ]}
                    value={selectedFurniture.grassBorder ? 'border' : 'none'}
                    onChange={(id) =>
                      updateFurniture(selectedFurniture.id, { grassBorder: id === 'border' })
                    }
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                  La bordure contrastée entoure la pelouse sur ses quatre côtés, pour marquer
                  la limite d’un espace extérieur.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'cube' && (
              <div className="space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-dark-400">
                    Marquage sur toutes les faces
                  </span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'none', label: 'Aucun' },
                        { id: 'letter', label: 'Lettre' },
                        { id: 'logo', label: 'Logo' }
                      ]}
                      value={selectedFurniture.brandMode ?? 'none'}
                      onChange={(modeId) => {
                        const mode = modeId as BrandMode;
                        updateFurniture(selectedFurniture.id, { brandMode: mode });
                        if (mode === 'logo' && !selectedFurniture.brandAssetId) {
                          openPicker('brand');
                        }
                      }}
                    />
                  </div>
                </div>
                {(selectedFurniture.brandMode ?? 'none') === 'letter' && (
                  <div>
                    <label className="text-[10px] font-semibold text-dark-400" htmlFor="brand-text">
                      Lettre ou mot (6 caractères max)
                    </label>
                    <input
                      id="brand-text"
                      type="text"
                      aria-label="Texte du marquage"
                      maxLength={6}
                      value={selectedFurniture.brandText ?? ''}
                      onChange={(e) =>
                        updateFurniture(selectedFurniture.id, {
                          brandText: e.target.value.toUpperCase().slice(0, 6)
                        })
                      }
                      placeholder="M"
                      className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-center text-sm font-black uppercase tracking-[0.18em] text-dark-50 outline-none transition-colors focus:border-gold-400/60"
                    />
                  </div>
                )}
                {(selectedFurniture.brandMode ?? 'none') === 'logo' && (
                  <div className="flex items-center gap-2 rounded-xl border border-dark-800 bg-dark-900/50 p-1.5">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dark-700/70 bg-dark-950">
                      {selectedFurniture.brandAssetId &&
                      assetData[selectedFurniture.brandAssetId] ? (
                        <img
                          src={assetData[selectedFurniture.brandAssetId]}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-dark-500" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold text-dark-200">
                        Logo du cube
                      </span>
                      <span className="block text-[10px] text-dark-400">
                        {selectedFurniture.brandAssetId ? 'Logo appliqué' : 'Aucun logo choisi'}
                      </span>
                    </div>
                    {selectedFurniture.brandAssetId && (
                      <button
                        type="button"
                        onClick={() =>
                          updateFurniture(selectedFurniture.id, { brandAssetId: null })
                        }
                        className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                      >
                        Retirer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openPicker('brand')}
                      className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                    >
                      Choisir
                    </button>
                  </div>
                )}
                <p className="text-[10px] leading-relaxed text-dark-400">
                  Le même marquage est dupliqué sur les 6 faces du cube, dessus et dessous compris,
                  sans déformation.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'pillar' && pillarFaces && activePillarFace && (
              <div className="space-y-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold text-dark-400">
                      Marquage par face
                    </span>
                    <span className="text-[10px] text-dark-500">4 faces latérales</span>
                  </div>
                  <div className="mt-1.5 grid grid-cols-4 gap-1">
                    {PILLAR_FACE_LABELS.map((faceLabel, idx) => {
                      const active = pillarFace === idx;
                      const marked = pillarFaces[idx].mode !== 'none';
                      return (
                        <button
                          key={faceLabel}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setPillarFace(idx)}
                          className={`relative rounded-lg border px-1 py-1.5 text-[10px] font-bold transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                              : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                          }`}
                        >
                          {faceLabel}
                          {marked && (
                            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-gold-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="text-[10px] font-semibold text-dark-400">
                    Face {activePillarLabel.toLowerCase()}
                  </span>
                  <div className="mt-1">
                    <Segmented
                      options={[
                        { id: 'none', label: 'Aucun' },
                        { id: 'letter', label: 'Lettre' },
                        { id: 'logo', label: 'Logo' }
                      ]}
                      value={activePillarFace.mode}
                      onChange={(modeId) => {
                        const mode = modeId as BrandMode;
                        updatePillarFace(pillarFace, { mode });
                        if (mode === 'logo' && !activePillarFace.assetId) {
                          openPicker('brand');
                        }
                      }}
                    />
                  </div>
                </div>

                {activePillarFace.mode === 'letter' && (
                  <div>
                    <label
                      className="text-[10px] font-semibold text-dark-400"
                      htmlFor={`pillar-face-text-${pillarFace}`}
                    >
                      Lettre ou mot (6 caractères max)
                    </label>
                    <input
                      id={`pillar-face-text-${pillarFace}`}
                      type="text"
                      aria-label={`Texte du marquage · face ${activePillarLabel.toLowerCase()}`}
                      maxLength={6}
                      value={activePillarFace.text}
                      onChange={(e) =>
                        updatePillarFace(pillarFace, {
                          text: e.target.value.toUpperCase().slice(0, 6)
                        })
                      }
                      placeholder="A"
                      className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2.5 py-1.5 text-center text-sm font-black uppercase tracking-[0.18em] text-dark-50 outline-none transition-colors focus:border-gold-400/60"
                    />
                  </div>
                )}

                {activePillarFace.mode === 'logo' && (
                  <div className="flex items-center gap-2 rounded-xl border border-dark-800 bg-dark-900/50 p-1.5">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dark-700/70 bg-dark-950">
                      {activePillarFace.assetId && assetData[activePillarFace.assetId] ? (
                        <img
                          src={assetData[activePillarFace.assetId]}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-dark-500" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold text-dark-200">
                        Logo · face {activePillarLabel.toLowerCase()}
                      </span>
                      <span className="block text-[10px] text-dark-400">
                        {activePillarFace.assetId ? 'Logo appliqué' : 'Aucun logo choisi'}
                      </span>
                    </div>
                    {activePillarFace.assetId && (
                      <button
                        type="button"
                        onClick={() => updatePillarFace(pillarFace, { assetId: null })}
                        className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100"
                      >
                        Retirer
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openPicker('brand')}
                      className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                    >
                      Choisir
                    </button>
                  </div>
                )}

                <p className="text-[10px] leading-relaxed text-dark-400">
                  Chaque face latérale se règle séparément ; le dessus et le dessous du pilier
                  gardent la couleur principale définie.
                </p>
              </div>
            )}

            {selectedFurniture.kind === 'stanchion' && (
              <div className="space-y-1.5">
                <Stepper
                  label="Piliers"
                  value={Math.max(2, Math.min(8, selectedFurniture.posts ?? 4))}
                  min={2}
                  max={8}
                  onChange={(v) => updateFurniture(selectedFurniture.id, { posts: v })}
                />
                <p className="text-[10px] leading-relaxed text-dark-400">
                  Une corde rouge relie automatiquement chaque pilier au suivant ; la largeur
                  règle l’écartement de la file.
                </p>
              </div>
            )}
          </Collapsible>
        )}

        {selectedFurniture && limits && (
          <Collapsible
            title="Taille & position"
            summary={`${fmtNumber(selectedFurniture.width, 2)} × ${fmtNumber(selectedFurniture.height, 2)} m · X ${fmtNumber(selectedFurniture.x, 2)} · Z ${fmtNumber(selectedFurniture.z, 2)}`}
            open={openSection === 'dims'}
            onToggle={() => toggleSection('dims')}
          >
            <div className="space-y-3">
            {isLightKind(selectedFurniture.kind) && (
              <div className="space-y-2">
                <label className="block">
                  <span className="flex items-center justify-between text-[10px] font-semibold text-dark-400">
                    <span>Intensité lumineuse</span>
                    <span className="font-mono text-dark-200">
                      {normalizeLightIntensity(selectedFurniture.lightIntensity ?? 1)
                        .toFixed(2)
                        .replace('.', ',')}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={LIGHT_INTENSITY_MIN}
                    max={LIGHT_INTENSITY_MAX}
                    step={0.05}
                    value={normalizeLightIntensity(selectedFurniture.lightIntensity ?? 1)}
                    onChange={(e) =>
                      updateFurniture(selectedFurniture.id, {
                        lightIntensity: normalizeLightIntensity(e.target.value)
                      })
                    }
                    aria-label="Intensité lumineuse"
                    className="mt-1 w-full accent-gold-400"
                  />
                </label>
                <label className="flex items-center gap-2 text-[10px] text-dark-300">
                  <input
                    type="checkbox"
                    checked={selectedFurniture.lightHalo === true}
                    onChange={(e) =>
                      updateFurniture(selectedFurniture.id, { lightHalo: e.target.checked })
                    }
                    aria-label="Halo au sol"
                    className="h-3.5 w-3.5 accent-gold-400"
                  />
                  <span>Halo au sol (visible en ambiance Nuit)</span>
                </label>
              </div>
            )}

            {['decking', 'slabs', 'gravel', 'curb'].includes(selectedFurniture.kind) && (
              <div className="space-y-2">
                {selectedFurniture.kind === 'decking' && (
                  <div>
                    <span className="text-[10px] font-semibold text-dark-400">Sens des lames</span>
                    <div className="mt-1">
                      <Segmented
                        options={[
                          { id: 'z', label: 'Dans la profondeur' },
                          { id: 'x', label: 'Dans la largeur' }
                        ]}
                        value={selectedFurniture.deckDirection ?? 'z'}
                        onChange={(id) =>
                          updateFurniture(selectedFurniture.id, {
                            deckDirection: id as 'x' | 'z'
                          })
                        }
                      />
                    </div>
                  </div>
                )}
                {selectedFurniture.kind === 'slabs' && (
                  <label className="block">
                    <span className="flex items-center justify-between text-[10px] font-semibold text-dark-400">
                      <span>Décalage des rangées</span>
                      <span className="font-mono text-dark-200">
                        {Math.round((selectedFurniture.slabOffset ?? 0.5) * 100)} %
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedFurniture.slabOffset ?? 0.5}
                      onChange={(e) =>
                        updateFurniture(selectedFurniture.id, {
                          slabOffset: Number(e.target.value)
                        })
                      }
                      aria-label="Décalage des rangées de dalles"
                      className="mt-1 w-full accent-gold-400"
                    />
                  </label>
                )}
                {selectedFurniture.kind === 'gravel' && (
                  <div>
                    <span className="text-[10px] font-semibold text-dark-400">Densité du gravier</span>
                    <div className="mt-1">
                      <Segmented
                        options={[
                          { id: 'low', label: 'Faible' },
                          { id: 'medium', label: 'Moyenne' },
                          { id: 'high', label: 'Forte' }
                        ]}
                        value={selectedFurniture.gravelDensity ?? 'medium'}
                        onChange={(id) =>
                          updateFurniture(selectedFurniture.id, {
                            gravelDensity: id as 'low' | 'medium' | 'high'
                          })
                        }
                      />
                    </div>
                  </div>
                )}
                {selectedFurniture.kind === 'curb' && (
                  <label className="flex items-center gap-2 text-[10px] text-dark-300">
                    <input
                      type="checkbox"
                      checked={selectedFurniture.curbRound === true}
                      onChange={(e) =>
                        updateFurniture(selectedFurniture.id, { curbRound: e.target.checked })
                      }
                      aria-label="Extrémités arrondies"
                      className="h-3.5 w-3.5 accent-gold-400"
                    />
                    <span>Extrémités arrondies</span>
                  </label>
                )}
              </div>
            )}

            {customLayerIds(project.layerMeta).length > 0 && (
              <label className="block">
                <span className="text-[10px] font-semibold text-dark-400">Calque de l’élément</span>
                <select
                  aria-label="Calque de l’élément"
                  value={selectedFurniture.customLayer ?? ''}
                  onChange={(e) =>
                    updateFurniture(selectedFurniture.id, {
                      customLayer: e.target.value || null
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1.5 text-[10px] text-dark-50 outline-none focus:border-gold-400/60"
                >
                  <option value="">Calque par défaut</option>
                  {customLayerIds(project.layerMeta).map((id) => (
                    <option key={id} value={id}>
                      {layerDisplayName(id, project.layerMeta)}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {getSizePresets(selectedFurniture.kind).length > 0 && (
              <div>
                <span className="text-[10px] font-semibold text-dark-400">Tailles prédéfinies</span>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {getSizePresets(selectedFurniture.kind).map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        updateFurniture(selectedFurniture.id, {
                          width: p.width,
                          depth: p.depth,
                          height: p.height
                        })
                      }
                      className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(() => {
              const warning = sizeOutOfRangeWarning(
                selectedFurniture.kind,
                FURNITURE_SPECS[selectedFurniture.kind],
                selectedFurniture
              );
              return warning ? (
                <p role="alert" className="text-[10px] font-semibold leading-relaxed text-amber-300">
                  {warning}
                </p>
              ) : null;
            })()}

            {/* Dimensions */}
            {selectedFurniture.kind === 'carpet' ? (
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Largeur"
                  value={selectedFurniture.width}
                  onChange={(v) =>
                    updateFurniture(selectedFurniture.id, {
                      width: Math.max(limits.minW, Math.min(limits.maxW, v))
                    })
                  }
                  min={limits.minW}
                  max={limits.maxW}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label="Longueur"
                  value={selectedFurniture.depth}
                  onChange={(v) =>
                    updateFurniture(selectedFurniture.id, {
                      depth: Math.max(limits.minD, Math.min(limits.maxD, v))
                    })
                  }
                  min={limits.minD}
                  max={limits.maxD}
                  unit="m"
                  decimals={2}
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <NumberField
                  label={dimLabels.w}
                  value={selectedFurniture.width}
                  onChange={(v) =>
                    updateFurniture(selectedFurniture.id, {
                      width: Math.max(limits.minW, Math.min(limits.maxW, v))
                    })
                  }
                  min={limits.minW}
                  max={limits.maxW}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label={dimLabels.d}
                  value={selectedFurniture.depth}
                  onChange={(v) =>
                    updateFurniture(selectedFurniture.id, {
                      depth: Math.max(limits.minD, Math.min(limits.maxD, v))
                    })
                  }
                  min={limits.minD}
                  max={limits.maxD}
                  unit="m"
                  decimals={2}
                />
                <NumberField
                  label={dimLabels.h}
                  value={selectedFurniture.height}
                  onChange={(v) =>
                    updateFurniture(selectedFurniture.id, {
                      height: Math.max(limits.minH, Math.min(limits.maxH, v))
                    })
                  }
                  min={limits.minH}
                  max={limits.maxH}
                  unit="m"
                  decimals={2}
                />
              </div>
            )}

            {selectedFurniture.kind === 'carpet' && (
              <div className="space-y-1.5">
                <p className="text-[10px] leading-relaxed text-dark-400">
                  Le tapis démarre au seuil de l’entrée et avance de la longueur choisie. Glissez-le
                  pour le déplacer ailleurs, même dehors.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const spot = entranceCarpetPlacement(
                      project.venue,
                      selectedFurniture.depth,
                      selectedFurniture.width
                    );
                    updateFurniture(selectedFurniture.id, {
                      x: spot.x,
                      z: spot.z,
                      rotation: spot.rotation
                    });
                  }}
                  className="w-full rounded-lg border border-gold-400/35 bg-gold-400/10 px-2 py-1.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                >
                  Recentrer à l’entrée
                </button>
              </div>
            )}

            {/* Position & rotation */}
            <div className="grid grid-cols-3 gap-2">
              <NumberField
                label="X"
                value={selectedFurniture.x}
                onChange={(v) => updateFurniture(selectedFurniture.id, { x: round2(v) })}
                min={-50}
                max={50}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Z"
                value={selectedFurniture.z}
                onChange={(v) => updateFurniture(selectedFurniture.id, { z: round2(v) })}
                min={-50}
                max={50}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Rotation"
                value={normDeg((selectedFurniture.rotation * 180) / Math.PI)}
                onChange={(deg) =>
                  updateFurniture(selectedFurniture.id, {
                    rotation: (normDeg(deg) * Math.PI) / 180
                  })
                }
                min={0}
                max={360}
                unit="°"
                decimals={0}
              />
            </div>
            </div>
          </Collapsible>
        )}

        {selectedFurniture && limits && (
          <Collapsible
            title="Couleurs"
            summary={`${primaryLabel} · accent`}
            open={openSection === 'colors'}
            onToggle={() => toggleSection('colors')}
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <ColorField
                  label={primaryLabel}
                  value={selectedFurniture.color}
                  onChange={(hex) => updateFurniture(selectedFurniture.id, { color: hex })}
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  updateFurniture(selectedFurniture.id, {
                    color: selectedFurniture.accent,
                    accent: selectedFurniture.color
                  })
                }
                title="Échanger la couleur principale et la secondaire"
                aria-label="Échanger la couleur principale et la secondaire"
                className="mt-[18px] flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </button>
              <div className="min-w-0 flex-1">
                <ColorField
                  label={accentLabel}
                  value={selectedFurniture.accent}
                  onChange={(hex) => updateFurniture(selectedFurniture.id, { accent: hex })}
                />
              </div>
            </div>
            {partColorSlots(selectedFurniture.kind).length > 0 && (
              <div className="mt-2 border-t border-dark-800 pt-2">
                <span className="text-[10px] font-semibold text-dark-400">
                  Couleurs par partie
                </span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {partColorSlots(selectedFurniture.kind).map((slot) => (
                    <ColorField
                      key={slot.key}
                      label={slot.label}
                      value={selectedFurniture.partColors?.[slot.key] ?? PART_COLORS[slot.key]}
                      onChange={(hex) =>
                        updateFurniture(selectedFurniture.id, {
                          partColors: sanitizePartColors({
                            ...selectedFurniture.partColors,
                            [slot.key]: hex
                          })
                        })
                      }
                    />
                  ))}
                </div>
                {selectedFurniture.partColors && (
                  <button
                    type="button"
                    onClick={() => updateFurniture(selectedFurniture.id, { partColors: undefined })}
                    className="mt-1.5 text-[10px] font-semibold text-dark-400 hover:text-dark-100"
                  >
                    Réinitialiser les parties
                  </button>
                )}
              </div>
            )}
          </Collapsible>
        )}

        {selectedFree && (
          <>
          <div
            aria-label="Réglages du panneau libre"
            className="flex items-center justify-between gap-2 rounded-xl border border-gold-400/30 bg-gold-400/[0.05] px-3 py-2"
          >
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-gold-400/30 bg-gold-400/10 text-gold-400">
                  <PanelsTopLeft className="h-3.5 w-3.5" />
                </span>
                <span className="truncate text-xs font-bold text-dark-50">Panneau libre</span>
              </div>
              <div className="flex flex-shrink-0 items-center gap-1">
                <button
                  type="button"
                  title="Pivoter −15°"
                  aria-label="Pivoter de −15 degrés"
                  onClick={() => rotateSelected(-15)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Pivoter +15°"
                  aria-label="Pivoter de +15 degrés"
                  onClick={() => rotateSelected(15)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <RotateCw className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Dupliquer"
                  aria-label="Dupliquer le panneau libre"
                  onClick={duplicateSelected}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-200 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                >
                  <Copy className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  title="Supprimer"
                  aria-label="Supprimer le panneau libre"
                  onClick={() => removeElement('freePanel', selectedFree.id)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg border border-dark-700/70 text-dark-300 transition-colors hover:border-red-400/40 hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>

          <Collapsible
            title="Taille & position"
            summary={`${fmtNumber(selectedFree.width, 2)} × ${fmtNumber(selectedFree.height, 2)} m · X ${fmtNumber(selectedFree.x, 2)} · Z ${fmtNumber(selectedFree.z, 2)}${
              (selectedFree.elevation ?? 0) > 0
                ? ` · Élév. ${fmtNumber(selectedFree.elevation ?? 0, 2)}`
                : ''
            }`}
            open={openSection === 'dims'}
            onToggle={() => toggleSection('dims')}
          >
            <div className="grid grid-cols-2 gap-2">
              <NumberField
                label="Largeur"
                value={selectedFree.width}
                onChange={(v) =>
                  updateFree(selectedFree.id, { width: Math.max(0.2, Math.min(15, v)) })
                }
                min={0.2}
                max={15}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Hauteur"
                value={selectedFree.height}
                onChange={(v) =>
                  updateFree(selectedFree.id, { height: Math.max(0.2, Math.min(8, v)) })
                }
                min={0.2}
                max={8}
                unit="m"
                decimals={2}
              />
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <NumberField
                label="X"
                value={selectedFree.x}
                onChange={(v) => updateFree(selectedFree.id, { x: round2(v) })}
                min={-50}
                max={50}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Z"
                value={selectedFree.z}
                onChange={(v) => updateFree(selectedFree.id, { z: round2(v) })}
                min={-50}
                max={50}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Élévation"
                value={selectedFree.elevation ?? 0}
                onChange={(v) =>
                  updateFree(selectedFree.id, { elevation: Math.max(0, Math.min(8, v)) })
                }
                min={0}
                max={8}
                unit="m"
                decimals={2}
              />
              <NumberField
                label="Rotation"
                value={normDeg((selectedFree.rotation * 180) / Math.PI)}
                onChange={(deg) =>
                  updateFree(selectedFree.id, {
                    rotation: (normDeg(deg) * Math.PI) / 180
                  })
                }
                min={0}
                max={360}
                unit="°"
                decimals={0}
              />
            </div>
            <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
              L’élévation soulève le panneau du sol : bandeau suspendu, arche ou panneau libre en
              hauteur. À 0, le panneau repose au sol.
            </p>
          </Collapsible>

          <Collapsible
            title="Forme, matière & visuels"
            summary={`${PANEL_SHAPE_LABELS[selectedFree.shape ?? 'flat']} · ${PANEL_MATERIALS[selectedFree.material].label}`}
            open={openSection === 'free-look'}
            onToggle={() => toggleSection('free-look')}
          >
            <div className="space-y-3">
            {/* Forme du panneau libre */}
            <div>
              <span className="text-[10px] font-semibold text-dark-400">Forme du panneau</span>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {PANEL_SHAPE_ORDER.map((s) => {
                  const active = (selectedFree.shape ?? 'flat') === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        updateFree(selectedFree.id, {
                          shape: s as PanelShapeKind,
                          shapeCount: undefined
                        })
                      }
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      {PANEL_SHAPE_LABELS[s]}
                    </button>
                  );
                })}
              </div>
              {(selectedFree.shape ?? 'flat') !== 'flat' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <NumberField
                    label={PANEL_SHAPE_COUNT_LABELS[selectedFree.shape ?? 'flat']}
                    value={
                      selectedFree.shapeCount ??
                      PANEL_SHAPE_DEFAULT_COUNT[selectedFree.shape ?? 'flat']
                    }
                    onChange={(v) =>
                      updateFree(selectedFree.id, {
                        shapeCount: Math.max(
                          PANEL_SHAPE_COUNT_MIN,
                          Math.min(PANEL_SHAPE_COUNT_MAX, Math.round(v))
                        )
                      })
                    }
                    min={PANEL_SHAPE_COUNT_MIN}
                    max={PANEL_SHAPE_COUNT_MAX}
                    unit=""
                    decimals={0}
                  />
                  <NumberField
                    label="Force"
                    value={selectedFree.shapeStrength ?? PANEL_SHAPE_STRENGTH_DEFAULT}
                    onChange={(v) =>
                      updateFree(selectedFree.id, {
                        shapeStrength: Math.max(
                          PANEL_SHAPE_STRENGTH_MIN,
                          Math.min(PANEL_SHAPE_STRENGTH_MAX, v)
                        )
                      })
                    }
                    min={PANEL_SHAPE_STRENGTH_MIN}
                    max={PANEL_SHAPE_STRENGTH_MAX}
                    unit="×"
                    decimals={2}
                  />
                </div>
              )}
              <p className="mt-1.5 text-[10px] leading-relaxed text-dark-400">
                Droit, zigzag accordéon, courbe, vague ou plié · règle le nombre d’ondulations
                et la force du relief ; la largeur et les points d’accroche restent identiques.
              </p>
            </div>

            {/* Matériau & bord */}
            <div>
              <span className="text-[10px] font-semibold text-dark-400">Matériau</span>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {PANEL_MATERIAL_ORDER.map((m) => {
                  const active = selectedFree.material === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateFree(selectedFree.id, { material: m })}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      {PANEL_MATERIALS[m].label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="text-[10px] font-semibold text-dark-400">Bordure</span>
              <div className="mt-1.5 flex gap-1">
                {PANEL_TRIM_ORDER.map((t) => {
                  const active = selectedFree.trim === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateFree(selectedFree.id, { trim: t })}
                      className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                          : 'border-dark-700/70 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                      }`}
                    >
                      {PANEL_TRIMS[t].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visuels faces */}
            <div className="space-y-1.5">
              {(['inner', 'outer'] as const).map((face) => {
                const visual = face === 'inner' ? selectedFree.visual : selectedFree.outerVisual;
                const thumb = visual?.assetId ? assetData[visual.assetId] : null;
                return (
                  <div
                    key={face}
                    className="flex items-center gap-2 rounded-xl border border-dark-800 bg-dark-900/50 p-1.5"
                  >
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dark-700/70 bg-dark-950">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <ImageIcon className="h-3.5 w-3.5 text-dark-500" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[10px] font-semibold text-dark-200">
                        {face === 'inner' ? 'Visuel intérieur' : 'Visuel extérieur'}
                      </span>
                      <span className="block text-[10px] text-dark-400">
                        {visual ? 'Visuel appliqué' : 'Aucun visuel'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!selectedFree) return;
                        if (face === 'inner') updateFree(selectedFree.id, { visual: null });
                        else updateFree(selectedFree.id, { outerVisual: null });
                      }}
                      disabled={!visual}
                      className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-dark-500 hover:text-dark-100 disabled:opacity-30"
                    >
                      Retirer
                    </button>
                    <button
                      type="button"
                      onClick={() => openPicker(face)}
                      className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
                    >
                      Choisir
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Cadrage des visuels (recadrage, zoom, rotation, transparence) */}
            {(selectedFree.visual || selectedFree.outerVisual) && (
              <div className="space-y-2 rounded-xl border border-dark-800 bg-dark-950/40 p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-semibold text-dark-200">
                    Cadrage du visuel
                  </span>
                  <div className="flex gap-1" role="group" aria-label="Face à cadrer">
                    {(['inner', 'outer'] as const).map((face) => {
                      const available = !!(
                        face === 'inner' ? selectedFree.visual : selectedFree.outerVisual
                      );
                      const active = freeVisualFace === face;
                      return (
                        <button
                          key={face}
                          type="button"
                          disabled={!available}
                          aria-pressed={active}
                          onClick={() => setFreeVisualFace(face)}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors ${
                            active
                              ? 'border-gold-400/60 bg-gold-400/10 text-gold-400'
                              : 'border-dark-700/70 bg-dark-950/50 text-dark-300 hover:border-dark-500 hover:text-dark-100'
                          } disabled:opacity-30`}
                        >
                          {face === 'inner' ? 'Intérieur' : 'Extérieur'}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {(() => {
                  const face =
                    freeVisualFace === 'inner'
                      ? selectedFree.visual
                        ? 'inner'
                        : 'outer'
                      : selectedFree.outerVisual
                        ? 'outer'
                        : 'inner';
                  const v = face === 'inner' ? selectedFree.visual : selectedFree.outerVisual;
                  if (!v) return null;
                  const asset = project.assets?.find((a) => a.id === v.assetId);
                  const otherFaceVisual =
                    face === 'inner' ? selectedFree.outerVisual : selectedFree.visual;
                  return (
                    <>
                      <VisualAdjust
                        visual={v}
                        showAlpha
                        hasAlpha={asset?.hasAlpha}
                        imageUrl={assetData[v.assetId]}
                        otherVisual={otherFaceVisual}
                        onCopyFraming={
                          otherFaceVisual
                            ? () => {
                                const merged = copyVisualFraming(otherFaceVisual, v) as PanelVisual;
                                if (face === 'inner') updateFree(selectedFree.id, { visual: merged });
                                else updateFree(selectedFree.id, { outerVisual: merged });
                                setVisualNotice('Cadrage repris de l’autre face.');
                              }
                            : undefined
                        }
                        onAutoCutout={
                          assetData[v.assetId]
                            ? async () => {
                                setCutoutBusy(true);
                                const cut = await cutoutFrameFromDataUrl(assetData[v.assetId]);
                                if (!cut) {
                                  setVisualNotice('Aucun contour transparent détecté.');
                                } else {
                                  const merged = { ...v, ...cut } as PanelVisual;
                                  if (face === 'inner') updateFree(selectedFree.id, { visual: merged });
                                  else updateFree(selectedFree.id, { outerVisual: merged });
                                  setVisualNotice('Visuel détouré automatiquement.');
                                }
                                setCutoutBusy(false);
                              }
                            : undefined
                        }
                        autoCutoutBusy={cutoutBusy}
                        onChange={(patch) => {
                          const next = { ...v, ...patch };
                          if (face === 'inner') updateFree(selectedFree.id, { visual: next });
                          else updateFree(selectedFree.id, { outerVisual: next });
                        }}
                      />
                      {visualNotice && (
                        <p role="status" className="mt-1.5 text-[10px] text-gold-400/90">
                          {visualNotice}
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            )}
            </div>
          </Collapsible>
          </>
        )}

        {/* Calques */}
        <Collapsible
          title="Calques"
          summary={
            LAYERS.some((l) => !getLayerState(layers, l.id).visible)
              ? `${LAYERS.filter((l) => !getLayerState(layers, l.id).visible).length} masqué(s) · ${LAYERS.filter((l) => getLayerState(layers, l.id).locked).length} verrouillé(s)`
              : '5 calques visibles et déverrouillés'
          }
          open={openSection === 'layers'}
          onToggle={() => toggleSection('layers')}
        >
          <p className="mb-1 text-[10px] leading-relaxed text-dark-400">
            Un œil fermé retire toute la famille de la vue 3D et du plan 2D ; un cadenas fermé
            empêche de la déplacer ou de la supprimer.
          </p>
          <div className="mb-1.5 flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => mutateProject((prev) => ({ ...prev, layers: showAllLayers(prev.layers) }))}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Tout afficher
            </button>
            <button
              type="button"
              onClick={() => mutateProject((prev) => ({ ...prev, layers: lockAllLayers(prev.layers) }))}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Tout verrouiller
            </button>
            <button
              type="button"
              onClick={() => mutateProject((prev) => ({ ...prev, layers: unlockAllLayers(prev.layers) }))}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Tout déverrouiller
            </button>
            <button
              type="button"
              onClick={() => {
                const name = window.prompt('Nom du nouveau calque', 'Calque libre');
                if (!name || !name.trim()) return;
                mutateProject((prev) => {
                  const res = createCustomLayerMeta(prev.layerMeta, name);
                  return {
                    ...prev,
                    layerMeta: res.meta,
                    layers: { ...(prev.layers ?? {}), [res.id]: { visible: true, locked: false } }
                  };
                });
              }}
              className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20"
            >
              + Calque libre
            </button>
          </div>
          <label className="mb-1.5 flex items-center gap-2 text-[10px] text-dark-300">
            <input
              type="checkbox"
              checked={project.hideFiguresOnExport === true}
              onChange={(e) =>
                mutateProject((prev) => ({ ...prev, hideFiguresOnExport: e.target.checked }))
              }
              className="h-3.5 w-3.5 accent-gold-400"
            />
            <span>Masquer les figurants à l’export d’image</span>
          </label>
          <div className="space-y-1">
            {orderedLayerIds(project.layerMeta).map((layerId) => {
              const layer = LAYERS.find((l) => l.id === layerId) ?? {
                id: layerId,
                label: layerDisplayName(layerId, project.layerMeta),
                hint: 'Calque libre'
              };
              const st = getLayerState(layers, layerId);
              const count = layerStats[layerId] ?? 0;
              return (
                <div
                  key={layer.id}
                  title={layer.hint}
                  className={`flex items-center gap-1 rounded-lg border border-dark-800 pr-1 transition-colors ${
                    st.visible ? 'bg-dark-950/50' : 'bg-dark-950/30 opacity-70'
                  }`}
                >
                  <div className="min-w-0 flex-1 px-2.5 py-1.5">
                    <span className="block truncate text-[10px] font-semibold text-dark-200">
                      {layerDisplayName(layer.id, project.layerMeta)}
                    </span>
                    <span className="block font-mono text-[10px] text-dark-400">
                      {count} élément{count > 1 ? 's' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label={`Renommer le calque ${layerDisplayName(layer.id, project.layerMeta)}`}
                    title="Renommer le calque"
                    onClick={() => {
                      const name = window.prompt('Nom du calque', layerDisplayName(layer.id, project.layerMeta));
                      if (name === null) return;
                      mutateProject((prev) => ({
                        ...prev,
                        layerMeta: renameLayerMeta(prev.layerMeta, layer.id, name)
                      }));
                    }}
                    className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-[11px] text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                  >
                    ✎
                  </button>
                  <button
                    type="button"
                    aria-label={`Monter le calque ${layerDisplayName(layer.id, project.layerMeta)}`}
                    title="Monter le calque"
                    onClick={() =>
                      mutateProject((prev) => ({
                        ...prev,
                        layerMeta: moveLayerMeta(prev.layerMeta, layer.id, -1)
                      }))
                    }
                    className="flex h-6 w-5 flex-shrink-0 items-center justify-center rounded-md text-[10px] text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label={`Descendre le calque ${layerDisplayName(layer.id, project.layerMeta)}`}
                    title="Descendre le calque"
                    onClick={() =>
                      mutateProject((prev) => ({
                        ...prev,
                        layerMeta: moveLayerMeta(prev.layerMeta, layer.id, 1)
                      }))
                    }
                    className="flex h-6 w-5 flex-shrink-0 items-center justify-center rounded-md text-[10px] text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    aria-label={
                      st.visible
                        ? `Masquer le calque ${layerDisplayName(layer.id, project.layerMeta)}`
                        : `Afficher le calque ${layerDisplayName(layer.id, project.layerMeta)}`
                    }
                    aria-pressed={!st.visible}
                    title={st.visible ? 'Masquer ce calque' : 'Afficher ce calque'}
                    onClick={() => toggleLayer(layer.id, 'visible')}
                    className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                  >
                    {st.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                  </button>
                  <button
                    type="button"
                    aria-label={
                      st.locked
                        ? `Déverrouiller le calque ${layer.label}`
                        : `Verrouiller le calque ${layer.label}`
                    }
                    aria-pressed={st.locked}
                    title={st.locked ? 'Déverrouiller ce calque' : 'Verrouiller ce calque'}
                    onClick={() => toggleLayer(layer.id, 'locked')}
                    className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-dark-800 hover:text-dark-100 ${
                      st.locked ? 'text-gold-400' : 'text-dark-400'
                    }`}
                  >
                    {st.locked ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
                  </button>
                </div>
              );
            })}
          </div>
        </Collapsible>

        {/* Charte de marque */}
        <Collapsible
          title="Charte de marque"
          summary={
            brand.applyToNew
              ? `${brand.colors[0]} · ${brand.colors[1]} · nouveaux teintés`
              : `${brand.colors[0]} · ${brand.colors[1]}`
          }
          open={openSection === 'brand'}
          onToggle={() => toggleSection('brand')}
        >
          <p className="text-[10px] leading-relaxed text-dark-400">
            Palette de la marque : la principale et la secondaire remplacent la couleur et
            l’accent des meubles. Le fond et l’accent complètent la palette.
          </p>
          <div className="mt-1.5 flex items-center justify-end">
            <button
              type="button"
              onClick={() => {
                const [a, b] = brand.colors;
                updateBrand({ colors: [b, a, brand.colors[2], brand.colors[3]] });
              }}
              title="Échanger principale et secondaire"
              aria-label="Échanger la couleur principale et la secondaire de la charte"
              className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-dark-700/70 px-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/50 hover:text-gold-400"
            >
              <ArrowLeftRight className="h-3 w-3" />
              Échanger principale / secondaire
            </button>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {BRAND_SLOT_LABELS.map((slot, i) => (
              <ColorField
                key={slot}
                label={slot}
                value={brand.colors[i]}
                onChange={(hex) => setBrandColor(i, hex)}
              />
            ))}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] font-semibold text-dark-400">Police des titres</span>
              <input
                type="text"
                value={brand.fonts?.heading ?? ''}
                onChange={(e) =>
                  updateBrand({
                    fonts: {
                      heading: e.target.value.slice(0, 60),
                      body: brand.fonts?.body ?? 'Inter, sans-serif'
                    }
                  })
                }
                aria-label="Police des titres de la charte"
                className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1.5 text-[10px] text-dark-50 outline-none focus:border-gold-400/60"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold text-dark-400">Police des textes</span>
              <input
                type="text"
                value={brand.fonts?.body ?? ''}
                onChange={(e) =>
                  updateBrand({
                    fonts: {
                      heading: brand.fonts?.heading ?? 'Inter, sans-serif',
                      body: e.target.value.slice(0, 60)
                    }
                  })
                }
                aria-label="Police des textes de la charte"
                className="mt-1 w-full rounded-lg border border-dark-700/70 bg-dark-950/70 px-2 py-1.5 text-[10px] text-dark-50 outline-none focus:border-gold-400/60"
              />
            </label>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input
              ref={brandLogoRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleBrandLogo}
              aria-label="Logo de la marque"
            />
            <button
              type="button"
              onClick={() => brandLogoRef.current?.click()}
              className="rounded-lg border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              {brand.logoDataUrl ? 'Remplacer le logo' : 'Choisir un logo'}
            </button>
            {brand.logoDataUrl && (
              <>
                <img
                  src={brand.logoDataUrl}
                  alt="Logo de la marque"
                  className="h-7 w-12 rounded border border-dark-700/70 bg-dark-950 object-contain"
                />
                <button
                  type="button"
                  onClick={() => updateBrand({ logoDataUrl: null })}
                  className="text-[10px] font-semibold text-dark-400 hover:text-red-300"
                >
                  Retirer
                </button>
              </>
            )}
          </div>
          <ul className="mt-2 space-y-1">
            {brandContrastChecks(brand).map((c) => (
              <li
                key={c.label}
                className="flex items-center justify-between gap-2 rounded-lg border border-dark-800 bg-dark-950/40 px-2 py-1 text-[10px]"
              >
                <span className="flex items-center gap-1.5 text-dark-300">
                  <span
                    className="inline-block h-3 w-3 rounded-sm border border-dark-600"
                    style={{ background: c.foreground }}
                    aria-hidden="true"
                  />
                  <span
                    className="inline-block h-3 w-3 rounded-sm border border-dark-600"
                    style={{ background: c.background }}
                    aria-hidden="true"
                  />
                  {c.label}
                </span>
                <span
                  className={`font-mono font-bold ${c.aa ? 'text-gold-400' : 'text-red-300'}`}
                  title={c.aaa ? 'Niveau AAA' : c.aa ? 'Niveau AA' : 'Contraste insuffisant (AA)'}
                >
                  {c.ratio.toFixed(2).replace('.', ',')} · {c.aaa ? 'AAA' : c.aa ? 'AA' : 'à revoir'}
                </span>
              </li>
            ))}
          </ul>
          <label className="mt-1 flex items-center gap-2 text-[10px] text-dark-300">
            <input
              type="checkbox"
              checked={brand.applyToNew}
              onChange={(e) => updateBrand({ applyToNew: e.target.checked })}
              className="h-3.5 w-3.5 accent-gold-400"
            />
            <span>Teinter automatiquement les nouveaux éléments</span>
          </label>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={applyBrandToSelection}
              disabled={selectedFurnitureItems.length === 0 && selectedFreeItems.length === 0}
              className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2.5 py-1.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-35"
            >
              Appliquer à la sélection
            </button>
            <button
              type="button"
              onClick={applyBrandToAll}
              disabled={furniture.length === 0}
              className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-35"
            >
              Appliquer à tout l’espace
            </button>
          </div>
          <p className="mt-1 font-mono text-[10px] text-dark-400">
            {brandedCount} / {furniture.length} meuble{furniture.length > 1 ? 's' : ''} aux
            couleurs de la charte
          </p>
        </Collapsible>

        {/* Réutiliser : copier/coller entre projets + modèles */}
        <Collapsible
          title="Réutiliser"
          summary={
            clipboard
              ? `Presse-papiers : ${clipboard.items.length} élément${clipboard.items.length > 1 ? 's' : ''}`
              : templates.length > 0
                ? `${templates.length} modèle${templates.length > 1 ? 's' : ''}`
                : 'Copier, coller, modèles d’aménagement'
          }
          open={openSection === 'reuse'}
          onToggle={() => toggleSection('reuse')}
        >
          <div>
            <span className="text-[10px] font-semibold text-dark-400">
              Copier / coller entre projets
            </span>
            <p className="mt-1 text-[10px] leading-relaxed text-dark-400">
              Copiez la sélection ici, ouvrez un autre projet et collez-la : elle arrive centrée
              dans l’espace, bornée à la pièce.
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={copySelection}
                disabled={selectionList.length === 0}
                className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-35"
              >
                Copier la sélection
                {selectionList.length > 0 ? ` (${selectionList.length})` : ''}
              </button>
              <button
                type="button"
                onClick={copyWholeScene}
                disabled={total === 0}
                className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-35"
              >
                Copier toute la scène ({total})
              </button>
              <button
                type="button"
                onClick={pasteClipboardIntoProject}
                disabled={!clipboard}
                className="rounded-lg border border-gold-400/40 bg-gold-400/10 px-2.5 py-1.5 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-35"
              >
                Coller
                {clipboard ? ` (${clipboard.items.length})` : ''}
              </button>
              {clipboard && (
                <button
                  type="button"
                  onClick={forgetClipboard}
                  className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-400 transition-colors hover:border-red-400/40 hover:text-red-300"
                >
                  Vider
                </button>
              )}
            </div>
            {clipboard && (
              <p className="mt-1 truncate text-[10px] text-dark-400">
                {clipboardSummary(clipboard)}
              </p>
            )}
          </div>

          <div className="mt-2 border-t border-dark-800 pt-2">
            <span className="text-[10px] font-semibold text-dark-400">
              Modèles d’aménagement
            </span>
            <p className="mt-1 text-[10px] leading-relaxed text-dark-400">
              Enregistrez la sélection (meubles, panneaux, zones) pour la replacer d’un clic dans
              n’importe quel projet.
            </p>
            <div className="mt-1.5 flex gap-1.5">
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value.slice(0, 40))}
                placeholder="Ex. Coin bar, Accueil 3 × 3…"
                aria-label="Nom du modèle"
                className="min-w-0 flex-1 rounded-xl border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[11px] font-semibold text-dark-50 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
              />
              <button
                type="button"
                onClick={saveSelectionAsTemplate}
                disabled={selectionList.length === 0}
                className="flex-shrink-0 rounded-xl border border-gold-400/40 bg-gold-400/10 px-2.5 py-2 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-35"
              >
                <BookmarkPlus className="mr-1 inline h-3 w-3" aria-hidden="true" />
                Enregistrer
              </button>
              <button
                type="button"
                onClick={() => tplFileRef.current?.click()}
                title="Importer un modèle depuis un fichier JSON"
                className="flex-shrink-0 rounded-xl border border-dark-700/70 px-2.5 py-2 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
              >
                Importer
              </button>
            </div>
            <input
              ref={tplFileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleTemplateImport}
              aria-label="Importer un modèle depuis un fichier"
            />
            {templates.length > 0 ? (
              <ul className="mt-1.5 space-y-1">
                {templates.map((tpl) => (
                  <li
                    key={tpl.id}
                    className="flex items-center gap-1 rounded-lg border border-dark-800 bg-dark-950/50 pr-1"
                  >
                    <img
                      src={templatePreviewDataUrl(tpl, 64)}
                      alt=""
                      className="ml-1.5 h-10 w-10 flex-shrink-0 rounded-lg border border-dark-800 bg-dark-950"
                    />
                    <div className="min-w-0 flex-1 px-1.5 py-1.5">
                      <span className="block truncate text-[10px] font-semibold text-dark-200">
                        {tpl.name}
                      </span>
                      <span className="block font-mono text-[10px] text-dark-400">
                        {tpl.entries.length} élément{tpl.entries.length > 1 ? 's' : ''} ·{' '}
                        {fmtNumber(tpl.width, 1)} × {fmtNumber(tpl.depth, 1)} m
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label={`Insérer le modèle ${tpl.name}`}
                      title="Insérer au centre de l’espace"
                      onClick={() => insertTemplate(tpl)}
                      className="flex-shrink-0 rounded-md border border-gold-400/40 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/15"
                    >
                      Insérer
                    </button>
                    <button
                      type="button"
                      aria-label={`Renommer le modèle ${tpl.name}`}
                      title="Renommer"
                      onClick={() => handleTemplateRename(tpl)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-[11px] text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      aria-label={`Exporter le modèle ${tpl.name}`}
                      title="Exporter en fichier JSON"
                      onClick={() => handleTemplateExport(tpl)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-[11px] text-dark-400 transition-colors hover:bg-dark-800 hover:text-dark-100"
                    >
                      ⇩
                    </button>
                    <button
                      type="button"
                      aria-label={`Supprimer le modèle ${tpl.name}`}
                      onClick={() => deleteSavedTemplate(tpl.id)}
                      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 rounded-xl border border-dashed border-dark-700/60 px-3 py-2 text-center text-[10px] leading-relaxed text-dark-400">
                Aucun modèle pour l’instant : sélectionnez des éléments puis enregistrez-les.
              </p>
            )}
          </div>
          {reuseNotice && (
            <p
              className="mt-1.5 rounded-lg border border-gold-400/25 bg-gold-400/[0.06] px-2.5 py-1.5 text-[10px] leading-snug text-gold-400/90"
              role="status"
            >
              {reuseNotice}
            </p>
          )}
        </Collapsible>

        {/* Versions nommées */}
        <Collapsible
          title="Versions"
          summary={
            versions.length > 0
              ? `${versions.length} version${versions.length > 1 ? 's' : ''} enregistrée${versions.length > 1 ? 's' : ''}`
              : 'Historique de versions nommées'
          }
          open={openSection === 'versions'}
          onToggle={() => toggleSection('versions')}
        >
          <p className="text-[10px] leading-relaxed text-dark-400">
            Enregistrez une version nommée (avec aperçu) avant une modification importante, puis
            restaurez-la d’un clic. 12 versions maximum par projet.
          </p>
          <div className="mt-1 flex gap-1.5">
            <input
              type="text"
              value={versionName}
              onChange={(e) => setVersionName(e.target.value.slice(0, 40))}
              placeholder="Ex. Avant ajout scène…"
              aria-label="Nom de la version"
              className="min-w-0 flex-1 rounded-xl border border-dark-700/70 bg-dark-950/70 px-2.5 py-2 text-[11px] font-semibold text-dark-50 outline-none placeholder:font-normal placeholder:text-dark-500 focus:border-gold-400/60"
            />
            <button
              type="button"
              onClick={saveNamedVersion}
              disabled={versionBusy}
              className="flex-shrink-0 rounded-xl border border-gold-400/40 bg-gold-400/10 px-2.5 py-2 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/20 disabled:opacity-50"
            >
              <History className="mr-1 inline h-3 w-3" aria-hidden="true" />
              {versionBusy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={exportMockz}
              className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Exporter le projet (.mockz)
            </button>
            <input
              ref={mockzFileRef}
              type="file"
              accept=".mockz,.json,application/json"
              className="hidden"
              onChange={importMockz}
              aria-label="Importer un fichier projet .mockz"
            />
            <button
              type="button"
              onClick={() => mockzFileRef.current?.click()}
              className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Importer un .mockz
            </button>
          </div>
          {versions.length > 0 ? (
            <ul className="mt-2 space-y-1.5">
              {versions.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center gap-2 rounded-xl border border-dark-800 bg-dark-950/50 p-1.5"
                >
                  <span
                    className="h-12 w-[104px] flex-shrink-0 overflow-hidden rounded-lg border border-dark-700/70 bg-dark-950"
                    style={CHECKER_STYLE}
                  >
                    {v.preview ? (
                      <img src={v.preview} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-dark-500">
                        <History className="h-4 w-4" aria-hidden="true" />
                      </span>
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <span className="block truncate text-[10px] font-semibold text-dark-200">
                      {v.name}
                      {v.auto && (
                        <span className="ml-1 rounded border border-dark-700 px-1 text-[9px] font-bold uppercase tracking-wide text-dark-400">
                          auto
                        </span>
                      )}
                    </span>
                    <span className="block font-mono text-[10px] text-dark-400">
                      {formatVersionDate(v.createdAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => compareVersion(v)}
                    aria-label={`Comparer la version ${v.name} au projet actuel`}
                    title="Comparer au projet actuel (écart avant / après)"
                    className="flex-shrink-0 rounded-md border border-dark-700/70 px-2 py-1 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
                  >
                    Comparer
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleVersionLock(v)}
                    aria-label={v.locked ? `Déverrouiller la version ${v.name}` : `Verrouiller la version ${v.name}`}
                    title={v.locked ? 'Déverrouiller la version' : 'Verrouiller la version'}
                    aria-pressed={!!v.locked}
                    className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors hover:bg-dark-800 ${
                      v.locked ? 'text-gold-400' : 'text-dark-400 hover:text-dark-100'
                    }`}
                  >
                    <Lock className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestoreTarget(v)}
                    aria-label={`Restaurer la version ${v.name}`}
                    className="flex-shrink-0 rounded-md border border-gold-400/40 px-2 py-1 text-[10px] font-bold text-gold-400 transition-colors hover:bg-gold-400/15"
                  >
                    Restaurer
                  </button>
                  <button
                    type="button"
                    onClick={() => removeNamedVersion(v.id)}
                    disabled={!!v.locked}
                    aria-label={`Supprimer la version ${v.name}`}
                    title={v.locked ? 'Version verrouillée : déverrouillez-la pour la supprimer' : 'Supprimer la version'}
                    className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md text-dark-400 transition-colors hover:bg-red-500/10 hover:text-red-300 disabled:opacity-30"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 rounded-xl border border-dashed border-dark-700/60 px-3 py-2 text-center text-[10px] leading-relaxed text-dark-400">
              Aucune version enregistrée pour ce projet.
            </p>
          )}
          {versionNotice && (
            <p
              className="mt-1.5 rounded-lg border border-gold-400/25 bg-gold-400/[0.06] px-2.5 py-1.5 text-[10px] leading-snug text-gold-400/90"
              role="status"
            >
              {versionNotice}
            </p>
          )}
        </Collapsible>

        {/* Réglages : espace occupé et purges */}
        <Collapsible
          title="Réglages"
          summary={`${formatStorageSize(storageUsage.bytes)} occupés · ${storageUsage.keys} clé${storageUsage.keys > 1 ? 's' : ''}`}
          open={openSection === 'settings'}
          onToggle={() => toggleSection('settings')}
        >
          <p className="text-[10px] leading-relaxed text-dark-400">
            Espace occupé par les données Mockz de ce navigateur :{' '}
            <b className="text-dark-100">{formatStorageSize(storageUsage.bytes)}</b> (
            {storageUsage.keys} entrée{storageUsage.keys > 1 ? 's' : ''}). Les projets, versions,
            modèles et le presse-papiers sont stockés localement.
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                const live = listSpaceProjects().map((s) => s.id);
                const res = purgeOrphanVersions(live);
                setVersions(listVersions(project.id));
                setStorageTick((t) => t + 1);
                setSettingsNotice(
                  res.removedKeys > 0
                    ? `Versions orphelines purgées : ${res.removedKeys} projet(s), ${res.removedVersions} version(s).`
                    : 'Aucune version orpheline à purger.'
                );
              }}
              className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Purger les versions orphelines
            </button>
            <button
              type="button"
              onClick={() => {
                const did = purgeOrphanClipboard();
                if (did) setClipboard(null);
                setStorageTick((t) => t + 1);
                setSettingsNotice(
                  did
                    ? 'Presse-papiers orphelin purgé.'
                    : 'Presse-papiers valide ou vide : rien à purger.'
                );
              }}
              className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400"
            >
              Purger le presse-papiers orphelin
            </button>
            {(() => {
              const unused = unusedTemplateIds(templates);
              return (
                <button
                  type="button"
                  disabled={unused.length === 0}
                  onClick={() => {
                    unused.forEach((id) => removeTemplate(id));
                    setTemplates(loadTemplates());
                    setStorageTick((t) => t + 1);
                    setSettingsNotice(
                      `${unused.length} modèle${unused.length > 1 ? 's' : ''} inutilisé${unused.length > 1 ? 's' : ''} purgé${unused.length > 1 ? 's' : ''}.`
                    );
                  }}
                  className="rounded-lg border border-dark-700/70 px-2.5 py-1.5 text-[10px] font-semibold text-dark-300 transition-colors hover:border-gold-400/40 hover:text-gold-400 disabled:opacity-35"
                >
                  Purger les modèles inutilisés ({unused.length})
                </button>
              );
            })()}
          </div>
          {settingsNotice && (
            <p role="status" className="mt-1.5 text-[10px] font-semibold text-gold-300">
              {settingsNotice}
            </p>
          )}
        </Collapsible>

        {!selectedFurniture && !selectedFree && total > 0 && (
          <p className="px-1 text-[10px] leading-relaxed text-dark-400">
            Sélectionnez un élément dans la liste ou dans la vue 3D pour régler sa taille, sa
            rotation et ses couleurs.
          </p>
        )}
      </div>

      <ConfirmDialog
        open={!!restoreTarget}
        title={restoreTarget ? `Restaurer « ${restoreTarget.name} » ?` : 'Restaurer la version ?'}
        description="L’espace actuel sera remplacé par cette version (mobilier, panneaux, zones, ambiance, parcours). Les visuels restent dans la bibliothèque et ⌘Z permet d’annuler."
        confirmLabel="Restaurer cette version"
        cancelLabel="Garder l’espace actuel"
        onConfirm={restoreNamedVersion}
        onClose={() => setRestoreTarget(null)}
      />
      <AssetPickerModal
        open={
          !!pickerTarget &&
          (pickerTarget === 'brand' || pickerTarget === 'decor' || pickerTarget === 'archeSvg'
            ? !!selectedFurniture
            : !!selectedFree)
        }
        assets={project.assets}
        assetData={assetData}
        onPick={applyPickedAsset}
        onClose={() => setPickerTarget(null)}
        onImport={handlePickerImport}
      />
      {planOpen && (
        <Plan2DModal
          project={project}
          mutateProject={mutateProject}
          onClose={() => setPlanOpen(false)}
          activeSpaceId={activeSpaceId}
          onActiveSpaceChange={onActiveSpaceChange}
        />
      )}
      {importing && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-dark-700 bg-dark-900/95 px-4 py-2 text-xs font-semibold text-gold-400 shadow-2xl">
          Import du visuel…
        </div>
      )}
    </div>
  );
};

export default ElementsPanel;
