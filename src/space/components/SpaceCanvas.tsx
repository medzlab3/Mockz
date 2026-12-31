import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import * as THREE from 'three';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createDaySkyTexture, createNightSkyTexture } from '../scene/skies';
import {
  Ambience,
  AnnexSpace,
  DroneFlightSettings,
  FreePanelItem,
  FurnitureItem,
  ImmersionFlightSettings,
  PanelRun,
  SceneEntity,
  SpaceCommentPin,
  Stand,
  Tour,
  VenueSpec,
  SpaceZone,
  SafetyMarker
} from '../types';
import { resolveVenue, ResolvedVenue } from '../geometry/room';
import { getSceneBounds } from '../geometry/annexes';
import { clampPlacement } from '../geometry/placement';
import { snapPlacementWithGuide } from '../snap';
import { LIB_DRAG_MIME } from '../libraryPrefs';
import { getViewPreset, StudioView, ViewKind } from '../geometry/views';
import { createSceneDronePlan, DronePlan, getDronePoseAt } from '../geometry/drone';
import {
  createImmersionPlan,
  getImmersionPoseAt,
  ImmersionPlan
} from '../geometry/immersion';
import { resolveFocusSpace, focusSpaceSphere } from '../geometry/spaceFocus';
import { evaluateTourPoseAt, prepareTourPlayerData } from '../geometry/tourMath';
import {
  VideoFormat,
  VideoOrientation,
  VideoResolution,
  adaptFovForAspect,
  pickVideoMime,
  videoBitrate,
  videoDimensions
} from '../video/exportSettings';
import { RoomModel } from '../scene/SceneBuilder';
import { SVG_EXTRUSION_READY_EVENT } from '../scene/svgOpenwork';
import { TourController, TourLiveState } from '../scene/TourController';
import { ensureImagesLoaded } from '../scene/textures';
import { AMBIENCE, STUDIO_FOV } from '../scene/ambience';

// ─────────────────────────────────────────────────────────────
//  Canvas 3D de la pièce — vues animées, coupe automatique,
//  sélection des panneaux, dépôt d'images, ambiance lumineuse.
// ─────────────────────────────────────────────────────────────

export interface SpaceCanvasHandle {
  setView: (kind: ViewKind, animate?: boolean) => void;
  /**
   * Rendu de la vue courante. Sans largeur/hauteur : taille du canvas affiché.
   * Avec width/height : rendu haute définition hors écran (suréchantillonné
   * jusqu'à 2×), cadrage adapté au format, sans aucune aide d'édition.
   */
  exportImage: (
    format?: 'png' | 'jpeg',
    opts?: { width?: number; height?: number }
  ) => string | null;
  /** Pose courante de la caméra (pour enregistrer une vue). */
  getCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
  } | null;
  /** Point du sol (y = 0) sous un pixel client — utilisé pour le glisser-déposer depuis la bibliothèque. */
  getFloorPoint: (clientX: number, clientY: number) => { x: number; z: number } | null;
  /** Vol animé vers une pose caméra (vue enregistrée). */
  applyCameraPose: (
    position: [number, number, number],
    target: [number, number, number],
    animate?: boolean
  ) => void;
  /** Cadre la sélection sur les éléments sélectionnés (touche F). */
  focusSelection: (animate?: boolean) => void;
  /** Démarre le lecteur POV du parcours (false si aucun point). */
  startTour: () => boolean;
  stopTour: () => void;
  tourControl: (action: 'toggle' | 'next' | 'prev' | 'exit' | 'replay') => void;
  /** Pose d'un preset de vue pour l'export vidéo (aspect de sortie optionnel). */
  getViewPose: (
    kind: ViewKind,
    aspectOverride?: number
  ) => { position: [number, number, number]; target: [number, number, number] } | null;
  /** Enregistre une vidéo (MP4 ou WebM) parcourant les poses fournies. */
  exportVideo: (opts: {
    poses: Array<{
      position: [number, number, number];
      target: [number, number, number];
      drone?: boolean;
      immersion?: boolean;
      tour?: boolean;
      /** Vue déjà cadrée pour le format de sortie. */
      fit?: boolean;
      duration?: number;
    }>;
    secondsPerView?: number;
    onProgress?: (progress: number) => void;
    format?: VideoFormat;
    orientation?: VideoOrientation;
    resolution?: VideoResolution;
  }) => Promise<Blob>;
}

interface SpaceCanvasProps {
  venue: VenueSpec;
  runs: PanelRun[];
  stands: Stand[];
  tour: Tour;
  ambience: Ambience;
  assetData: Record<string, string>;
  /** Numéros 1, 2, 3… sur les panneaux (éditeur : oui ; client : non). */
  showPanelNumbers?: boolean;
  /** Mode « ajouter un commentaire » : un clic sur un panneau renvoie son ancre. */
  commentMode?: boolean;
  onPickPanelAnchor?: (hit: PanelAnchorHit | null) => void;
  commentsPins?: SpaceCommentPin[];
  selectedPanelId?: string | null;
  onSelectPanel?: (id: string | null) => void;
  onDropFilesOnPanel?: (
    panelId: string | null,
    files: File[],
    face: 'inner' | 'outer'
  ) => void;
  onUserOrbit?: () => void;
  onTourState?: (state: TourLiveState | null) => void;
  /** Mobilier / paillote / figuration posés dans la pièce. */
  furniture?: FurnitureItem[];
  /** Panneaux libres (stands). */
  freePanels?: FreePanelItem[];
  annexes?: AnnexSpace[];
  /** Espace actif à mettre en surbrillance (annexe). */
  activeSpaceId?: string | null;
  /** Réglages du vol drone (élévation, distance, durée). */
  droneSettings?: DroneFlightSettings;
  /** Réglages du vol immersion (hauteur, marge, regard, durée, sens). */
  immersionSettings?: ImmersionFlightSettings;
  /** Entité sélectionnée (panneau mural, mobilier, panneau libre). */
  selectedEntityId?: string | null;
  /** Sélection multiple de mobilier / panneaux libres. */
  selectedEntityIds?: string[];
  /** L'orbite et le zoom suivent l'élément sélectionné. */
  followSelection?: boolean;
  /** Sélection générique dans la scène (prioritaire sur onSelectPanel). */
  onSelectEntity?: (entity: SceneEntity | null, additive?: boolean) => void;
  /** Glisser-déposer d'un élément au sol (éditeur uniquement). */
  onMoveEntity?: (entityType: 'furniture' | 'freePanel', id: string, x: number, z: number) => void;
  /** Déplacement groupé de plusieurs éléments au sol. */
  onMoveEntities?: (
    moves: Array<{ type: 'furniture' | 'freePanel'; id: string; x: number; z: number }>
  ) => void;
  /** Début d'un glissement (pour n'empiler qu'une seule entrée d'historique). */
  onEntityDragStart?: () => void;
  /** Aimantation du glissé : grille 25 cm, murs et centre de l'espace. */
  snapEnabled?: boolean;
  /** Sélection par rectangle (Maj/Ctrl + glisser) : entités touchées. */
  onSelectEntities?: (
    entities: Array<{ type: 'furniture' | 'freePanel'; id: string }>,
    additive?: boolean,
    subtract?: boolean
  ) => void;
  /** Dépôt d'un élément de la bibliothèque sur la scène (kind, position client). */
  onDropLibrary?: (kind: string, clientX: number, clientY: number) => void;
  /** Mode économie : résolution réduite et ombres simplifiées. */
  economy?: boolean;
  /** Zones nommées (marquage au sol) et repères de sécurité (enseignes Sortie). */
  zones?: SpaceZone[];
  safety?: SafetyMarker[];
}

export interface PanelAnchorHit {
  panelId: string;
  face: 'inner' | 'outer';
  u: number;
  v: number;
  world: [number, number, number];
}

interface CameraTween {
  start: number;
  duration: number;
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toTarget: THREE.Vector3;
}

interface DronePlayback {
  kind: 'drone' | 'immersion';
  plan: DronePlan | ImmersionPlan;
  startAt: number;
  pending: boolean;
}

function playbackPoseAt(fb: DronePlayback, timeSeconds: number) {
  return fb.kind === 'drone'
    ? getDronePoseAt(fb.plan as DronePlan, timeSeconds)
    : getImmersionPoseAt(fb.plan as ImmersionPlan, timeSeconds);
}

function playbackDuration(fb: DronePlayback): number {
  return fb.kind === 'drone'
    ? (fb.plan as DronePlan).totalSeconds
    : (fb.plan as ImmersionPlan).totalSeconds;
}

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const FOV = STUDIO_FOV;

export const SpaceCanvas = forwardRef<SpaceCanvasHandle, SpaceCanvasProps>(
  (
    {
      venue,
      runs,
      stands,
      tour,
      ambience,
      assetData,
      showPanelNumbers = true,
      commentMode = false,
      onPickPanelAnchor,
      commentsPins,
      selectedPanelId,
      onSelectPanel,
      onDropFilesOnPanel,
      onUserOrbit,
      onTourState,
      furniture = [],
      freePanels = [],
      annexes = [],
      zones = [],
      safety = [],
      activeSpaceId = null,
      droneSettings,
      immersionSettings,
      selectedEntityId,
      selectedEntityIds,
      followSelection = true,
      onSelectEntity,
      onMoveEntity,
      onMoveEntities,
      onEntityDragStart,
      snapEnabled = true,
      onSelectEntities,
      onDropLibrary,
      economy = false
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const modelRef = useRef<RoomModel | null>(null);
    const envRef = useRef<THREE.Texture | null>(null);
    const skyRef = useRef<{ kind: 'day' | 'night'; tex: THREE.Texture; env: THREE.Texture } | null>(null);
    const ambienceRef = useRef(ambience);
    ambienceRef.current = ambience;
    const hemiRef = useRef<THREE.HemisphereLight | null>(null);
    const keyRef = useRef<THREE.DirectionalLight | null>(null);
    const fillRef = useRef<THREE.DirectionalLight | null>(null);
    const tweenRef = useRef<CameraTween | null>(null);
    /** Rendu à la demande : la scène n'est redessinée que si elle a changé. */
    const dirtyRef = useRef(true);
    const applyingViewRef = useRef(false);
    const activeViewRef = useRef<StudioView>('perspective');
    const droneRef = useRef<DronePlayback | null>(null);
    const venueRef = useRef(venue);
    venueRef.current = venue;
    const onUserOrbitRef = useRef(onUserOrbit);
    onUserOrbitRef.current = onUserOrbit;
    const onSelectRef = useRef(onSelectPanel);
    onSelectRef.current = onSelectPanel;
    const commentModeRef = useRef(commentMode);
    commentModeRef.current = commentMode;
    const onPickAnchorRef = useRef(onPickPanelAnchor);
    onPickAnchorRef.current = onPickPanelAnchor;
    const commentPinsRef = useRef<SpaceCommentPin[]>(commentsPins ?? []);
    commentPinsRef.current = commentsPins ?? [];
    const onDropRef = useRef(onDropFilesOnPanel);
    onDropRef.current = onDropFilesOnPanel;
    const prevVenueRef = useRef<VenueSpec | null>(null);
    const tourRef = useRef<TourController | null>(null);
    const tourSpecRef = useRef(tour);
    tourSpecRef.current = tour;
    const runsRef = useRef(runs);
    runsRef.current = runs;
    const standsRef = useRef(stands);
    standsRef.current = stands;
    const furnitureRef = useRef(furniture);
    furnitureRef.current = furniture;
    const freePanelsRef = useRef(freePanels);
    freePanelsRef.current = freePanels;
    /** Objets présents au montage précédent : les nouveaux reçoivent leur pose. */
    const prevFurnitureIdsRef = useRef<Set<string> | null>(null);
    const prevFreePanelIdsRef = useRef<Set<string> | null>(null);
    const annexesRef = useRef(annexes);
    annexesRef.current = annexes;
    const annexKey = JSON.stringify(
      (annexes ?? []).map((a) => ({
        id: a.id,
        shape: a.shape,
        area: a.area,
        aspect: a.aspect,
        wallHeight: a.wallHeight,
        x: a.x,
        z: a.z,
        floor: a.floor,
        walls: a.walls,
        polygonSides: a.polygonSides,
        polygonPoints: a.polygonPoints,
        doors: a.doors ?? []
      }))
    );
    const prevAnnexKeyRef = useRef<string>('');
    const onSelectEntityRef = useRef(onSelectEntity);
    onSelectEntityRef.current = onSelectEntity;
    const onMoveEntityRef = useRef(onMoveEntity);
    onMoveEntityRef.current = onMoveEntity;
    const onMoveEntitiesRef = useRef(onMoveEntities);
    onMoveEntitiesRef.current = onMoveEntities;
    const selectedIdsRef = useRef<string[]>([]);
    selectedIdsRef.current =
      selectedEntityIds && selectedEntityIds.length > 0
        ? selectedEntityIds
        : selectedEntityId
          ? [selectedEntityId]
          : [];
    const selectedEntityKey = selectedIdsRef.current.join('|');
    const selectedPanelIdRef = useRef(selectedPanelId ?? null);
    selectedPanelIdRef.current = selectedPanelId ?? null;
    const selectedPanelKey = selectedPanelId ?? '';
    const activeSpaceIdRef = useRef<string | null>(activeSpaceId ?? null);
    activeSpaceIdRef.current = activeSpaceId ?? null;
    const spaceKey = activeSpaceId ?? '';
    const droneSettingsRef = useRef<DroneFlightSettings | undefined>(droneSettings);
    droneSettingsRef.current = droneSettings;
    const immersionSettingsRef = useRef<ImmersionFlightSettings | undefined>(immersionSettings);
    immersionSettingsRef.current = immersionSettings;
    const flightSettingsKey = JSON.stringify([droneSettings ?? null, immersionSettings ?? null]);
    const followSelectionRef = useRef(followSelection);
    followSelectionRef.current = followSelection;
    const onEntityDragStartRef = useRef(onEntityDragStart);
    onEntityDragStartRef.current = onEntityDragStart;
    const snapEnabledRef = useRef(snapEnabled);
    snapEnabledRef.current = snapEnabled;
    const onSelectEntitiesRef = useRef(onSelectEntities);
    onSelectEntitiesRef.current = onSelectEntities;
    const onDropLibraryRef = useRef(onDropLibrary);
    onDropLibraryRef.current = onDropLibrary;

    // Mode économie : applique résolution et type d'ombres au moteur existant.
    useEffect(() => {
      const r = rendererRef.current;
      if (!r) return;
      r.setPixelRatio(economy ? 1 : Math.min(window.devicePixelRatio, 2));
      r.shadowMap.type = economy ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
      r.shadowMap.needsUpdate = true;
    }, [economy]);
    const recordingRef = useRef(false);
    const onTourStateRef = useRef(onTourState);
    onTourStateRef.current = onTourState;
    const [assetTick, setAssetTick] = useState(0);
    const [dragOver, setDragOver] = useState(false);

    // Précharge les images des assets (puis rebuild via assetTick)
    const assetKeys = Object.keys(assetData).sort().join('|');
    useEffect(() => {
      if (!assetKeys) return;
      let cancelled = false;
      ensureImagesLoaded(assetData).then(() => {
        if (!cancelled) setAssetTick((t) => t + 1);
      });
      return () => {
        cancelled = true;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [assetKeys]);

    // SVG complexes (motifs, masques) : la vectorisation raster est asynchrone,
    // une reconstruction est déclenchée dès qu'un résultat arrive en cache.
    useEffect(() => {
      const onReady = (): void => setAssetTick((t) => t + 1);
      window.addEventListener(SVG_EXTRUSION_READY_EVENT, onReady);
      return () => window.removeEventListener(SVG_EXTRUSION_READY_EVENT, onReady);
    }, []);

    // ── Changement de vue (preset) ───────────────────────────
    const applyView = useCallback((kind: ViewKind, animate = true) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const container = containerRef.current;
      if (!camera || !controls || !container) return;
      dirtyRef.current = true;

      if (kind === 'drone' || kind === 'immersion') {
        const spaceId = activeSpaceIdRef.current;
        const plan =
          kind === 'drone'
            ? createSceneDronePlan(
                venueRef.current,
                annexesRef.current ?? [],
                spaceId,
                droneSettingsRef.current
              )
            : createImmersionPlan(
                venueRef.current,
                annexesRef.current ?? [],
                spaceId,
                furnitureRef.current,
                freePanelsRef.current,
                immersionSettingsRef.current
              );
        const startPose =
          kind === 'drone'
            ? getDronePoseAt(plan as DronePlan, 0)
            : getImmersionPoseAt(plan as ImmersionPlan, 0);
        activeViewRef.current = kind;
        tweenRef.current = null;
        controls.enabled = false;
        if (!animate) {
          const from = new THREE.Vector3(...startPose.position);
          const toTarget = new THREE.Vector3(...startPose.target);
          camera.position.copy(from);
          controls.target.copy(toTarget);
          camera.lookAt(toTarget);
          droneRef.current = { kind, plan, startAt: performance.now(), pending: false };
          return;
        }
        droneRef.current = { kind, plan, startAt: 0, pending: true };
        tweenRef.current = {
          start: performance.now(),
          duration: 520,
          fromPos: camera.position.clone(),
          toPos: new THREE.Vector3(...startPose.position),
          fromTarget: controls.target.clone(),
          toTarget: new THREE.Vector3(...startPose.target)
        };
        return;
      }

      droneRef.current = null;
      const aspect = (container.clientWidth || 1) / Math.max(1, container.clientHeight || 1);
      const base = resolveVenue(venueRef.current);
      let viewRv: ResolvedVenue = base;
      let shiftX = 0;
      let shiftZ = 0;
      const annexList = annexesRef.current ?? [];
      if (annexList.length > 0 && (kind === 'top' || kind === 'perspective')) {
        const b = getSceneBounds(venueRef.current, annexList);
        shiftX = (b.minX + b.maxX) / 2;
        shiftZ = (b.minZ + b.maxZ) / 2;
        const width = b.maxX - b.minX;
        const depth = b.maxZ - b.minZ;
        viewRv = {
          ...base,
          shape: 'rect',
          width,
          depth,
          radius: Math.max(width, depth) / 2,
          area: Math.max(0.1, width * depth),
          aspect: width / Math.max(0.1, depth),
          perimeter: 2 * (width + depth)
        };
      }
      const view = getViewPreset(viewRv, kind, aspect, FOV);
      const position: [number, number, number] = [
        view.position[0] + shiftX,
        view.position[1],
        view.position[2] + shiftZ
      ];
      const target: [number, number, number] = [
        view.target[0] + shiftX,
        view.target[1],
        view.target[2] + shiftZ
      ];
      activeViewRef.current = kind;

      if (!animate) {
        tweenRef.current = null;
        controls.enabled = true;
        applyingViewRef.current = true;
        camera.position.set(...position);
        controls.target.set(...target);
        controls.update();
        applyingViewRef.current = false;
        return;
      }

      tweenRef.current = {
        start: performance.now(),
        duration: 520,
        fromPos: camera.position.clone(),
        toPos: new THREE.Vector3(...position),
        fromTarget: controls.target.clone(),
        toTarget: new THREE.Vector3(...target)
      };
      controls.enabled = false;
    }, []);

    const applyViewRef = useRef(applyView);
    applyViewRef.current = applyView;

    // ── Pose libre (vues enregistrées) ───────────────────────
    const applyPose = useCallback(
      (
        position: [number, number, number],
        target: [number, number, number],
        animate = true
      ) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        droneRef.current = null;
        activeViewRef.current = 'free';
        if (!animate) {
          tweenRef.current = null;
          controls.enabled = true;
          applyingViewRef.current = true;
          camera.position.set(...position);
          controls.target.set(...target);
          controls.update();
          applyingViewRef.current = false;
          return;
        }
        tweenRef.current = {
          start: performance.now(),
          duration: 520,
          fromPos: camera.position.clone(),
          toPos: new THREE.Vector3(...position),
          fromTarget: controls.target.clone(),
          toTarget: new THREE.Vector3(...target)
        };
        controls.enabled = false;
      },
      []
    );
    const applyPoseRef = useRef(applyPose);
    applyPoseRef.current = applyPose;
    void applyPoseRef;

    // ── Parcours POV : lecteur ───────────────────────────────
    const startTour = useCallback((): boolean => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return false;
      if (tourRef.current) return true;
      const rv = resolveVenue(venueRef.current);
      const spec = tourSpecRef.current;
      const data = prepareTourPlayerData(
        spec.waypoints,
        rv,
        runsRef.current,
        standsRef.current,
        spec.eyeHeight,
        spec.speed,
        spec.fov,
        spec.lookAhead
      );
      if (!data) return false;
      tweenRef.current = null;
      droneRef.current = null;
      const controller = new TourController(camera, controls, data, (state) =>
        onTourStateRef.current?.(state)
      );
      tourRef.current = controller;
      controller.start();
      return true;
    }, []);

    const stopTour = useCallback(() => {
      const controller = tourRef.current;
      if (!controller) return;
      tourRef.current = null;
      controller.exit();
      controller.dispose();
      activeViewRef.current = 'free';
    }, []);

    // ── Picking d'un panneau sous le pointeur ────────────────
    const pickPanelAt = useCallback(
      (
        clientX: number,
        clientY: number
      ): { id: string; face: 'inner' | 'outer'; u: number; v: number } | null => {
        const container = containerRef.current;
        const camera = cameraRef.current;
        const model = modelRef.current;
        if (!container || !camera || !model) return null;
        const rect = container.getBoundingClientRect();
        if (!rect.width || !rect.height) return null;
        const ndc = new THREE.Vector2(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1
        );
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(model.root.children, true);
        for (const hit of hits) {
          let obj: THREE.Object3D | null = hit.object;
          let faceHint: 'inner' | 'outer' | undefined;
          let panelId: string | null = null;
          while (obj) {
            const entity = obj.userData?.entity as { type?: string; id?: string } | undefined;
            if (!panelId && entity?.type === 'panel' && entity.id) panelId = entity.id;
            if (!faceHint && (obj.userData?.face === 'outer' || obj.userData?.face === 'inner')) {
              faceHint = obj.userData.face;
            }
            obj = obj.parent;
          }
          if (panelId) {
            const anchor = model.computePanelAnchor(panelId, hit.point, faceHint);
            return {
              id: panelId,
              face: anchor?.face ?? faceHint ?? 'inner',
              u: anchor?.u ?? 0.5,
              v: anchor?.v ?? 0.5
            };
          }
        }
        return null;
      },
      []
    );
    const pickPanelAtRef = useRef(pickPanelAt);
    pickPanelAtRef.current = pickPanelAt;

    /** Entité sous le pointeur (panneau mural, mobilier, panneau libre). */
    const pickEntityAt = useCallback((clientX: number, clientY: number): SceneEntity | null => {
      const container = containerRef.current;
      const camera = cameraRef.current;
      const model = modelRef.current;
      if (!container || !camera || !model) return null;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      model.root.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(model.root.children, true);
      for (const hit of hits) {
        if (hit.object instanceof THREE.LineSegments || hit.object instanceof THREE.Points) continue;
        let obj: THREE.Object3D | null = hit.object;
        while (obj) {
          const entity = obj.userData?.entity as
            | { type?: string; id?: string }
            | undefined;
          if (
            entity?.id &&
            (entity.type === 'panel' ||
              entity.type === 'annex' ||
              entity.type === 'furniture' ||
              entity.type === 'freePanel')
          ) {
            return { type: entity.type, id: entity.id } as SceneEntity;
          }
          obj = obj.parent;
        }
      }
      return null;
    }, []);
    const pickEntityAtRef = useRef(pickEntityAt);
    pickEntityAtRef.current = pickEntityAt;

    /** Intersection du rayon pointeur avec le sol (y = 0). */
    const floorPointAt = useCallback((clientX: number, clientY: number) => {
      const container = containerRef.current;
      const camera = cameraRef.current;
      if (!container || !camera) return null;
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(ndc, camera);
      const point = new THREE.Vector3();
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      if (!raycaster.ray.intersectPlane(plane, point)) return null;
      return { x: point.x, z: point.z };
    }, []);
    const floorPointAtRef = useRef(floorPointAt);
    floorPointAtRef.current = floorPointAt;

    /** Enregistrement WebM d'un parcours de poses caméra (vues). */
    const exportVideo = useCallback(
      async (opts: {
        poses: Array<{
          position: [number, number, number];
          target: [number, number, number];
          /** Plan drone continu : ignore position/target et suit le vol cinématique. */
          drone?: boolean;
          /** Plan immersion continu : vol bas entre les éléments de l'espace sélectionné. */
          immersion?: boolean;
          /** Parcours POV : suit le chemin, les pauses et les regards du parcours. */
          tour?: boolean;
          /** Vue déjà cadrée pour l'aspect de sortie (presets). */
          fit?: boolean;
          duration?: number;
        }>;
        secondsPerView?: number;
        onProgress?: (progress: number) => void;
        format?: VideoFormat;
        orientation?: VideoOrientation;
        resolution?: VideoResolution;
      }): Promise<Blob> => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        const model = modelRef.current;
        const canvas = canvasRef.current;
        const { poses, secondsPerView = 3, onProgress } = opts;
        const format: VideoFormat = opts.format ?? 'mp4';
        const orientation: VideoOrientation = opts.orientation ?? 'landscape';
        const resolution: VideoResolution = opts.resolution ?? '1080';
        const dims = videoDimensions({ orientation, resolution });
        const outW = dims.width;
        const outH = dims.height;
        const mimeType = pickVideoMime(format, resolution);
        if (!renderer || !scene || !camera || !controls || !model || !canvas) {
          throw new Error('Vue 3D indisponible.');
        }
        if (
          !mimeType ||
          typeof MediaRecorder === 'undefined' ||
          typeof (canvas as HTMLCanvasElement & { captureStream?: unknown }).captureStream !==
            'function'
        ) {
          throw new Error(
            format === 'mp4'
              ? "MP4 n'est pas pris en charge par ce navigateur. Choisissez WebM."
              : "L'export vidéo n'est pas pris en charge par ce navigateur."
          );
        }
        if (!poses.length) throw new Error('Sélectionnez au moins une vue.');

        if (tourRef.current?.isActive()) stopTour();
        droneRef.current = null;
        const savedPos = camera.position.clone();
        const savedTarget = controls.target.clone();
        const prevFov = camera.fov;
        const savedAspect = camera.aspect;
        const savedPixelRatio = renderer.getPixelRatio();
        const container = containerRef.current;
        const baseW = container?.clientWidth || canvas.clientWidth || 640;
        const baseH = container?.clientHeight || canvas.clientHeight || 420;
        const viewAspect = baseW / Math.max(1, baseH);
        const targetAspect = outW / Math.max(1, outH);
        const prevActiveRaw = activeViewRef.current;
        const prevActive: StudioView =
          prevActiveRaw === 'drone' || prevActiveRaw === 'immersion' ? 'free' : prevActiveRaw;
        activeViewRef.current = 'free';
        tweenRef.current = null;
        controls.enabled = false;
        model.setEditorOverlaysVisible(false);
        // Les ombres sont statiques pendant l'export : on réutilise la shadow map
        const prevShadowAuto = renderer.shadowMap.autoUpdate;
        renderer.shadowMap.autoUpdate = false;

        // Canvas 2D intermédiaire : captureStream est fiable sur un canvas 2D
        // (le canvas WebGL ne produit pas de frames exploitables partout).
        const outCanvas = document.createElement('canvas');
        outCanvas.width = outW;
        outCanvas.height = outH;
        outCanvas.style.cssText =
          'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1;';
        document.body.appendChild(outCanvas);
        const ctx2d = outCanvas.getContext('2d');
        if (!ctx2d) {
          document.body.removeChild(outCanvas);
          model.setEditorOverlaysVisible(true);
          controls.enabled = true;
          renderer.shadowMap.autoUpdate = prevShadowAuto;
          throw new Error('Impossible de préparer le canvas vidéo.');
        }

        // WebM : flux à la demande (requestFrame) pour capturer chaque frame rendue.
        // MP4 : capture automatique à 30 i/s (MediaRecorder MP4 n'accepte pas requestFrame).
        let stream: MediaStream;
        let videoTrack:
          | (MediaStreamTrack & { requestFrame?: () => void })
          | undefined;
        if (format === 'mp4') {
          stream = outCanvas.captureStream(30);
          videoTrack = stream.getVideoTracks()[0] as typeof videoTrack;
        } else {
          stream = outCanvas.captureStream(30);
          videoTrack = stream.getVideoTracks()[0] as typeof videoTrack;
          if (videoTrack && typeof videoTrack.requestFrame === 'function') {
            stream.getTracks().forEach((t) => t.stop());
            stream = outCanvas.captureStream(0);
            videoTrack = stream.getVideoTracks()[0] as typeof videoTrack;
          }
        }
        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream, {
            mimeType,
            videoBitsPerSecond: videoBitrate(format, resolution)
          });
        } catch {
          model.setEditorOverlaysVisible(true);
          controls.enabled = true;
          stream.getTracks().forEach((t) => t.stop());
          document.body.removeChild(outCanvas);
          renderer.shadowMap.autoUpdate = prevShadowAuto;
          throw new Error('Enregistrement vidéo impossible sur ce navigateur.');
        }
        const chunks: BlobPart[] = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };
        const stopped = new Promise<void>((resolve) => {
          recorder.onstop = () => resolve();
        });

        const durMs = Math.max(1.2, secondsPerView) * 1000;
        const transMs = 650;
        const ease = (t: number) =>
          t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        interface ExportSeg {
          startPos: THREE.Vector3;
          startTarget: THREE.Vector3;
          endPos: THREE.Vector3;
          endTarget: THREE.Vector3;
          durationMs: number;
          /** Champ de vision à appliquer pendant ce plan (parcours POV). */
          fov?: number;
          poseAt: (u: number, outPos: THREE.Vector3, outTarget: THREE.Vector3) => void;
        }
        const tourSpec = tourSpecRef.current;
        const tourPlan = poses.some((p) => p.tour)
          ? prepareTourPlayerData(
              tourSpec.waypoints,
              resolveVenue(venueRef.current),
              runsRef.current,
              standsRef.current,
              tourSpec.eyeHeight,
              tourSpec.speed,
              tourSpec.fov,
              tourSpec.lookAhead
            )
          : null;
        const dronePlan = poses.some((p) => p.drone)
          ? createSceneDronePlan(
              venueRef.current,
              annexesRef.current ?? [],
              activeSpaceIdRef.current,
              droneSettingsRef.current
            )
          : null;
        const immersionPlan = poses.some((p) => p.immersion)
          ? createImmersionPlan(
              venueRef.current,
              annexesRef.current ?? [],
              activeSpaceIdRef.current,
              furnitureRef.current,
              freePanelsRef.current,
              immersionSettingsRef.current
            )
          : null;
        const segs: ExportSeg[] = poses.map((pose) => {
          if (pose.tour) {
            if (!tourPlan) {
              throw new Error('Parcours POV indisponible : ajoutez des points de passage.');
            }
            const durationSec = Math.max(2, pose.duration ?? Math.max(2, tourPlan.total));
            const first = evaluateTourPoseAt(tourPlan, 0);
            const last = evaluateTourPoseAt(tourPlan, durationSec);
            return {
              startPos: new THREE.Vector3(...first.position),
              startTarget: new THREE.Vector3(...first.target),
              endPos: new THREE.Vector3(...last.position),
              endTarget: new THREE.Vector3(...last.target),
              durationMs: durationSec * 1000,
              fov: adaptFovForAspect(tourPlan.fov ?? 62, viewAspect, targetAspect),
              poseAt: (u, outPos, outTarget) => {
                const p = evaluateTourPoseAt(tourPlan, u * durationSec);
                outPos.set(p.position[0], p.position[1], p.position[2]);
                outTarget.set(p.target[0], p.target[1], p.target[2]);
              }
            };
          }
          if (pose.drone && dronePlan) {
            const durationSec = Math.max(2, pose.duration ?? dronePlan.totalSeconds);
            const first = getDronePoseAt(dronePlan, 0);
            const last = getDronePoseAt(dronePlan, durationSec);
            const startPos = new THREE.Vector3(...first.position);
            const startTarget = new THREE.Vector3(...first.target);
            return {
              startPos,
              startTarget,
              endPos: new THREE.Vector3(...last.position),
              endTarget: new THREE.Vector3(...last.target),
              durationMs: durationSec * 1000,
              fov: adaptFovForAspect(prevFov, viewAspect, targetAspect),
              poseAt: (u, outPos, outTarget) => {
                const p = getDronePoseAt(dronePlan, u * durationSec);
                outPos.set(p.position[0], p.position[1], p.position[2]);
                outTarget.set(p.target[0], p.target[1], p.target[2]);
              }
            };
          }
          if (pose.immersion && immersionPlan) {
            const durationSec = Math.max(2, pose.duration ?? immersionPlan.totalSeconds);
            const first = getImmersionPoseAt(immersionPlan, 0);
            const last = getImmersionPoseAt(immersionPlan, durationSec);
            const startPos = new THREE.Vector3(...first.position);
            const startTarget = new THREE.Vector3(...first.target);
            return {
              startPos,
              startTarget,
              endPos: new THREE.Vector3(...last.position),
              endTarget: new THREE.Vector3(...last.target),
              durationMs: durationSec * 1000,
              fov: adaptFovForAspect(prevFov, viewAspect, targetAspect),
              poseAt: (u, outPos, outTarget) => {
                const p = getImmersionPoseAt(immersionPlan, u * durationSec);
                outPos.set(p.position[0], p.position[1], p.position[2]);
                outTarget.set(p.target[0], p.target[1], p.target[2]);
              }
            };
          }
          const target = new THREE.Vector3(...pose.target);
          const start = new THREE.Vector3(...pose.position);
          const off = start.clone().sub(target);
          const radius = Math.max(0.5, off.length());
          const theta = Math.atan2(off.x, off.z);
          const phi = Math.acos(THREE.MathUtils.clamp(off.y / radius, -1, 1));
          const orbitDelta = Math.abs(Math.sin(phi)) < 0.25 ? 0.06 : 0.22;
          const nextPhi = Math.max(0.12, Math.min(1.5, phi));
          const nextR = radius * 0.92;
          const nextTheta = theta + orbitDelta;
          const end = new THREE.Vector3(
            target.x + nextR * Math.sin(nextPhi) * Math.sin(nextTheta),
            target.y + nextR * Math.cos(nextPhi),
            target.z + nextR * Math.sin(nextPhi) * Math.cos(nextTheta)
          );
          return {
            startPos: start,
            startTarget: target,
            endPos: end,
            endTarget: target,
            durationMs: durMs,
            fov: pose.fit ? prevFov : adaptFovForAspect(prevFov, viewAspect, targetAspect),
            poseAt: (u, outPos, outTarget) => {
              outPos.lerpVectors(start, end, ease(u));
              outTarget.copy(target);
            }
          };
        });
        const totalMs =
          segs.reduce((sum, seg) => sum + seg.durationMs, 0) +
          transMs * Math.max(0, segs.length - 1);

        // ── Chemin hors temps réel : WebCodecs + muxeur MP4 ────────────
        // Chaque image est rendue à son instant exact (30 i/s), indépendamment
        // de la vitesse de la machine : plus d'images perdues ni dupliquées.
        const encodeMp4Offline = async (): Promise<Blob | null> => {
          if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
          const bitrate = videoBitrate('mp4', resolution);
          const candidates = ['avc1.640033', 'avc1.640028', 'avc1.4D4028', 'avc1.42001F'];
          let chosen: string | null = null;
          for (const c of candidates) {
            try {
              const res = await VideoEncoder.isConfigSupported({
                codec: c,
                width: outW,
                height: outH,
                bitrate,
                framerate: 30
              });
              if (res.supported) {
                chosen = c;
                break;
              }
            } catch {
              /* codec suivant */
            }
          }
          if (!chosen) return null;

          const muxer = new Muxer({
            target: new ArrayBufferTarget(),
            video: { codec: 'avc', width: outW, height: outH },
            fastStart: 'in-memory'
          });
          let encodeError: unknown = null;
          const encoder = new VideoEncoder({
            output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
            error: (e) => {
              encodeError = e;
            }
          });
          encoder.configure({ codec: chosen, width: outW, height: outH, bitrate, framerate: 30 });

          const fps = 30;
          const totalFrames = Math.max(1, Math.round((totalMs / 1000) * fps));
          const workPos = new THREE.Vector3();
          const workTarget = new THREE.Vector3();
          const prevEndPos = new THREE.Vector3();
          const prevEndTarget = new THREE.Vector3();

          const poseAt = (elapsed: number): number => {
            let cursor = 0;
            let set = false;
            let frameFov = prevFov;
            for (let i = 0; i < segs.length; i += 1) {
              const seg = segs[i];
              if (i > 0) {
                if (elapsed < cursor + transMs && !set) {
                  const k = ease(Math.min(1, Math.max(0, (elapsed - cursor) / transMs)));
                  workPos.lerpVectors(prevEndPos, seg.startPos, k);
                  const liftDist = prevEndPos.distanceTo(seg.startPos);
                  workPos.y += Math.sin(k * Math.PI) * (liftDist > 0.6 ? Math.min(3.2, liftDist * 0.22) : 0);
                  workTarget.lerpVectors(prevEndTarget, seg.startTarget, k);
                  frameFov = seg.fov ?? prevFov;
                  set = true;
                  break;
                }
                cursor += transMs;
              }
              if (elapsed < cursor + seg.durationMs && !set) {
                const u = Math.min(1, Math.max(0, (elapsed - cursor) / seg.durationMs));
                seg.poseAt(u, workPos, workTarget);
                frameFov = seg.fov ?? prevFov;
                set = true;
                break;
              }
              cursor += seg.durationMs;
              prevEndPos.copy(seg.endPos);
              prevEndTarget.copy(seg.endTarget);
              workPos.copy(seg.endPos);
              workTarget.copy(seg.endTarget);
            }
            if (!set) {
              const lastSeg = segs[segs.length - 1];
              workPos.copy(lastSeg.endPos);
              workTarget.copy(lastSeg.endTarget);
              frameFov = lastSeg.fov ?? prevFov;
            }
            return frameFov;
          };

          for (let f = 0; f < totalFrames; f += 1) {
            if (encodeError) throw encodeError;
            const elapsed = (f * 1000) / fps;
            const frameFov = poseAt(elapsed);
            camera.position.copy(workPos);
            controls.target.copy(workTarget);
            if (Math.abs(camera.fov - frameFov) > 0.01) {
              camera.fov = frameFov;
              camera.updateProjectionMatrix();
            }
            camera.lookAt(workTarget);
            model.updateTextPairVisibility(camera);
            renderer.render(scene, camera);

            const frame = new VideoFrame(canvas, {
              timestamp: Math.round((f * 1e6) / fps),
              duration: Math.round(1e6 / fps)
            });
            encoder.encode(frame, { keyFrame: f % 60 === 0 });
            frame.close();
            while (encoder.encodeQueueSize > 6) {
              await new Promise((r) => setTimeout(r, 4));
            }
            if (f % 3 === 0) {
              onProgress?.(Math.min(1, elapsed / totalMs));
              await new Promise((r) => setTimeout(r, 0));
            }
          }
          await encoder.flush();
          encoder.close();
          if (encodeError) throw encodeError;
          muxer.finalize();
          const buffer = (muxer.target as ArrayBufferTarget).buffer;
          if (!buffer || !buffer.byteLength) return null;
          onProgress?.(1);
          return new Blob([buffer], { type: 'video/mp4' });
        };
        // Rendu WebGL à la résolution et au cadrage de sortie choisis.
        renderer.setPixelRatio(1);
        renderer.setSize(outW, outH, false);
        camera.aspect = targetAspect;
        camera.updateProjectionMatrix();

        // MP4 hors temps réel : images exactes et débit maîtrisé.
        if (format === 'mp4') {
          try {
            const offline = await encodeMp4Offline();
            if (offline) {
              stream.getTracks().forEach((t) => t.stop());
              if (outCanvas.parentNode) outCanvas.parentNode.removeChild(outCanvas);
              recordingRef.current = false;
              droneRef.current = null;
              camera.position.copy(savedPos);
              controls.target.copy(savedTarget);
              renderer.setPixelRatio(savedPixelRatio);
              renderer.setSize(baseW, baseH);
              camera.aspect = savedAspect;
              camera.fov = prevFov;
              camera.updateProjectionMatrix();
              controls.enabled = true;
              controls.update();
              activeViewRef.current = prevActive;
              model.setEditorOverlaysVisible(true);
              renderer.shadowMap.autoUpdate = prevShadowAuto;
              onProgress?.(1);
              return offline;
            }
          } catch (err) {
            console.warn(
              "Encodage MP4 hors temps réel indisponible, repli sur l'enregistrement en direct.",
              err
            );
          }
        }
        const startTime = performance.now();
        let rafId = 0;
        recordingRef.current = true;
        recorder.start(250);

        const workPos = new THREE.Vector3();
        const workTarget = new THREE.Vector3();
        const prevEndPos = new THREE.Vector3();
        const prevEndTarget = new THREE.Vector3();

        await new Promise<void>((resolve) => {
          const tick = () => {
            const elapsed = performance.now() - startTime;
            let cursor = 0;
            let done = false;
            let set = false;
            let frameFov = prevFov;
            for (let i = 0; i < segs.length; i += 1) {
              const seg = segs[i];
              if (i > 0) {
                if (elapsed < cursor + transMs && !set) {
                  const k = ease(Math.min(1, Math.max(0, (elapsed - cursor) / transMs)));
                  workPos.lerpVectors(prevEndPos, seg.startPos, k);
                  const liftDist = prevEndPos.distanceTo(seg.startPos);
                  workPos.y += Math.sin(k * Math.PI) * (liftDist > 0.6 ? Math.min(3.2, liftDist * 0.22) : 0);
                  workTarget.lerpVectors(prevEndTarget, seg.startTarget, k);
                  frameFov = seg.fov ?? prevFov;
                  set = true;
                  break;
                }
                cursor += transMs;
              }
              if (elapsed < cursor + seg.durationMs && !set) {
                const u = Math.min(1, Math.max(0, (elapsed - cursor) / seg.durationMs));
                seg.poseAt(u, workPos, workTarget);
                frameFov = seg.fov ?? prevFov;
                set = true;
                break;
              }
              cursor += seg.durationMs;
              prevEndPos.copy(seg.endPos);
              prevEndTarget.copy(seg.endTarget);
              workPos.copy(seg.endPos);
              workTarget.copy(seg.endTarget);
              if (i === segs.length - 1) done = true;
            }
            if (!set) {
              const lastSeg = segs[segs.length - 1];
              workPos.copy(lastSeg.endPos);
              workTarget.copy(lastSeg.endTarget);
              frameFov = lastSeg.fov ?? prevFov;
            }
            camera.position.copy(workPos);
            controls.target.copy(workTarget);
            if (Math.abs(camera.fov - frameFov) > 0.01) {
              camera.fov = frameFov;
              camera.updateProjectionMatrix();
            }
            camera.lookAt(workTarget);
            model.updateTextPairVisibility(camera);
            // Rendu WebGL puis copie immédiate dans le canvas 2D enregistré
            renderer.render(scene, camera);
            ctx2d.drawImage(canvas, 0, 0, outW, outH);
            if (format !== 'mp4') videoTrack?.requestFrame?.();
            onProgress?.(Math.min(1, elapsed / totalMs));
            if (done || elapsed >= totalMs) {
              resolve();
              return;
            }
            rafId = requestAnimationFrame(tick);
          };
          tick();
        });

        // Laisse passer quelques frames pour capturer la fin du mouvement
        await new Promise((r) => setTimeout(r, 160));
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch {
          /* ignore */
        }
        await stopped;
        cancelAnimationFrame(rafId);
        stream.getTracks().forEach((t) => t.stop());
        if (outCanvas.parentNode) outCanvas.parentNode.removeChild(outCanvas);
        recordingRef.current = false;
        droneRef.current = null;
        camera.position.copy(savedPos);
        controls.target.copy(savedTarget);
        renderer.setPixelRatio(savedPixelRatio);
        renderer.setSize(baseW, baseH);
        camera.aspect = savedAspect;
        if (Math.abs(camera.fov - prevFov) > 0.01) {
          camera.fov = prevFov;
        }
        camera.updateProjectionMatrix();
        controls.enabled = true;
        controls.update();
        activeViewRef.current = prevActive;
        model.setEditorOverlaysVisible(true);
        renderer.shadowMap.autoUpdate = prevShadowAuto;
        onProgress?.(1);
        const blob = new Blob(chunks, {
          type: recorder.mimeType || mimeType || (format === 'mp4' ? 'video/mp4' : 'video/webm')
        });
        if (!blob.size) throw new Error("La vidéo n'a pas pu être générée.");
        return blob;
      },
      [stopTour]
    );

    const getSelectionFocusInfo = useCallback(() => {
      const ids = new Set(selectedIdsRef.current);
      const boxes: Array<{
        x: number;
        y: number;
        z: number;
        hx: number;
        hy: number;
        hz: number;
      }> = [];
      const panelInfo = selectedPanelIdRef.current
        ? modelRef.current?.getPanelFocusInfo(selectedPanelIdRef.current) ?? null
        : null;
      for (const it of furnitureRef.current) {
        if (!ids.has(it.id)) continue;
        boxes.push({
          x: it.x,
          y: Math.max(0.4, it.height * 0.5),
          z: it.z,
          hx: it.width / 2,
          hy: it.height / 2,
          hz: it.depth / 2
        });
      }
      for (const fp of freePanelsRef.current) {
        if (!ids.has(fp.id)) continue;
        const elev = Math.max(0, fp.elevation ?? 0);
        boxes.push({
          x: fp.x,
          y: elev + fp.height / 2,
          z: fp.z,
          hx: fp.width / 2,
          hy: fp.height / 2,
          hz: Math.max(0.12, fp.depth / 2)
        });
      }
      if (boxes.length === 0) {
        if (panelInfo) return panelInfo;
        const spaceId = activeSpaceIdRef.current;
        if (spaceId) {
          const space = resolveFocusSpace(
            venueRef.current,
            annexesRef.current ?? [],
            spaceId
          );
          const sphere = focusSpaceSphere(space);
          return {
            target: new THREE.Vector3(sphere.target[0], sphere.target[1], sphere.target[2]),
            radius: sphere.radius
          };
        }
        return null;
      }
      const minX = Math.min(...boxes.map((b) => b.x - b.hx));
      const maxX = Math.max(...boxes.map((b) => b.x + b.hx));
      const minY = Math.min(...boxes.map((b) => Math.max(0, b.y - b.hy)));
      const maxY = Math.max(...boxes.map((b) => b.y + b.hy));
      const minZ = Math.min(...boxes.map((b) => b.z - b.hz));
      const maxZ = Math.max(...boxes.map((b) => b.z + b.hz));
      const target = new THREE.Vector3(
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        (minZ + maxZ) / 2
      );
      const radius = Math.max(
        0.45,
        Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2
      );
      return { target, radius };
    }, []);

    const focusSelection = useCallback(
      (animate = true) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        const info = getSelectionFocusInfo();
        if (!info) return;
        const dir = camera.position.clone().sub(controls.target);
        if (dir.lengthSq() < 1e-4) dir.set(1, 0.85, 1);
        dir.normalize();
        const dist = Math.max(
          1.1,
          Math.min(controls.maxDistance, info.radius * 3.1 + 0.8)
        );
        const toPos = info.target.clone().add(dir.multiplyScalar(dist));
        droneRef.current = null;
        activeViewRef.current = 'free';
        if (!animate) {
          tweenRef.current = null;
          controls.enabled = true;
          applyingViewRef.current = true;
          camera.position.copy(toPos);
          controls.target.copy(info.target);
          controls.update();
          applyingViewRef.current = false;
          return;
        }
        tweenRef.current = {
          start: performance.now(),
          duration: 460,
          fromPos: camera.position.clone(),
          toPos,
          fromTarget: controls.target.clone(),
          toTarget: info.target
        };
        controls.enabled = false;
      },
      [getSelectionFocusInfo]
    );

    useImperativeHandle(
      ref,
      () => ({
        setView: (kind, animate = true) => applyView(kind, animate),
        getFloorPoint: (clientX, clientY) => floorPointAtRef.current(clientX, clientY),
        exportImage: (format = 'png', opts) => {
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const camera = cameraRef.current;
          const model = modelRef.current;
          if (!renderer || !scene || !camera) return null;
          const canvas = renderer.domElement;
          const container = containerRef.current;
          const baseW = container?.clientWidth || canvas.clientWidth || 640;
          const baseH = container?.clientHeight || canvas.clientHeight || 420;

          // Sans dimensions : taille affichée (comportement d'origine).
          const outW = Math.max(64, Math.round(opts?.width || canvas.width));
          const outH = Math.max(64, Math.round(opts?.height || canvas.height));

          const savedPR = renderer.getPixelRatio();
          const savedAspect = camera.aspect;
          const savedFov = camera.fov;

          // Les aides d'édition (numéros, contours, épingles) ne sont jamais
          // dans le livrable.
          model?.setEditorOverlaysVisible(false);

          // Cadrage : on garde la couverture horizontale de l'écran quand le
          // format de sortie est plus étroit (portrait, carré).
          const targetAspect = outW / outH;
          camera.aspect = targetAspect;
          if (targetAspect < savedAspect) {
            const halfH = Math.tan((savedFov * Math.PI) / 360) * savedAspect;
            const newFov = (Math.atan(halfH / targetAspect) * 360) / Math.PI;
            camera.fov = Math.min(95, newFov);
          }
          camera.updateProjectionMatrix();

          // Suréchantillonnage 2× pour un anticrénelage net jusqu'à ~2K.
          const ss = outW <= 2200 && outH <= 2200 ? 2 : 1;
          renderer.setPixelRatio(1);
          renderer.setSize(outW * ss, outH * ss, false);
          model?.updateTextPairVisibility(camera);
          renderer.render(scene, camera);

          let url: string | null = null;
          const mime = `image/${format === 'jpeg' ? 'jpeg' : 'png'}`;
          if (ss > 1) {
            const out = document.createElement('canvas');
            out.width = outW;
            out.height = outH;
            const ctx = out.getContext('2d');
            if (ctx) {
              ctx.imageSmoothingEnabled = true;
              ctx.imageSmoothingQuality = 'high';
              ctx.drawImage(canvas, 0, 0, outW, outH);
              url = out.toDataURL(mime, 0.95);
            }
          }
          if (!url) {
            // Repli : rendu à la taille exacte demandée.
            if (ss > 1) {
              renderer.setSize(outW, outH, false);
              renderer.render(scene, camera);
            }
            url = canvas.toDataURL(mime, 0.95);
          }

          // Restauration de l'affichage.
          renderer.setPixelRatio(savedPR);
          renderer.setSize(baseW, baseH);
          camera.aspect = savedAspect;
          camera.fov = savedFov;
          camera.updateProjectionMatrix();
          model?.setEditorOverlaysVisible(true);
          renderer.render(scene, camera);
          return url;
        },
        getCameraPose: () => {
          const camera = cameraRef.current;
          const controls = controlsRef.current;
          if (!camera || !controls) return null;
          return {
            position: [camera.position.x, camera.position.y, camera.position.z],
            target: [controls.target.x, controls.target.y, controls.target.z]
          };
        },
        applyCameraPose: (position, target, animate = true) =>
          applyPose(position, target, animate),
        focusSelection: (animate = true) => focusSelection(animate),
        startTour,
        stopTour,
        getViewPose: (kind, aspectOverride) => {
          const container = containerRef.current;
          const aspect =
            aspectOverride && aspectOverride > 0
              ? aspectOverride
              : (container?.clientWidth || 1) / Math.max(1, container?.clientHeight || 1);
          const view = getViewPreset(resolveVenue(venueRef.current), kind, aspect, FOV);
          return { position: view.position, target: view.target };
        },
        exportVideo,
        tourControl: (action) => {
          const controller = tourRef.current;
          if (!controller) return;
          if (action === 'toggle') controller.toggle();
          else if (action === 'next') controller.next();
          else if (action === 'prev') controller.prev();
          else if (action === 'replay') controller.replay();
          else if (action === 'exit') stopTour();
        }
      }),
      [applyView, applyPose, focusSelection, startTour, stopTour, exportVideo]
    );

    // ── Montage unique scène / renderer / lumières / controls ─
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(AMBIENCE.studio.background);
      sceneRef.current = scene;

      const width = container.clientWidth || 640;
      const height = container.clientHeight || 420;
      const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.05, 300);
      camera.position.set(6, 5, 8);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(economy ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = economy ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = AMBIENCE.studio.exposure;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      rendererRef.current = renderer;

      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new RoomEnvironment();
      const envTex = pmrem.fromScene(envScene, 0.04).texture;
      scene.environment = envTex;
      scene.environmentIntensity = AMBIENCE.studio.env;
      envRef.current = envTex;
      pmrem.dispose();

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.enablePan = true;
      controls.screenSpacePanning = true;
      controls.zoomToCursor = true;
      controls.minDistance = 0.35;
      controls.maxDistance = 60;
      controls.minPolarAngle = 0.02;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.ROTATE,
        MIDDLE: THREE.MOUSE.ROTATE,
        RIGHT: THREE.MOUSE.PAN
      };
      controls.target.set(0, 1, 0);
      controlsRef.current = controls;

      const handleControlStart = () => {
        if (tweenRef.current) {
          tweenRef.current = null;
          controls.enabled = true;
        }
      };
      const handleControlChange = () => {
        dirtyRef.current = true;
        if (tweenRef.current || applyingViewRef.current) return;
        if (activeViewRef.current === 'free') return;
        activeViewRef.current = 'free';
        onUserOrbitRef.current?.();
      };
      controls.addEventListener('start', handleControlStart);
      controls.addEventListener('change', handleControlChange);

      // Sélection des panneaux au clic (sans déclencher si glissement)
      let downPos: { x: number; y: number } | null = null;
      const handlePointerDown = (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        downPos = { x: e.clientX, y: e.clientY };
      };
      const handlePointerUp = (e: PointerEvent) => {
        if (!downPos) return;
        const dx = e.clientX - downPos.x;
        const dy = e.clientY - downPos.y;
        downPos = null;
        if (Math.hypot(dx, dy) > 6) return;
        if (tourRef.current?.isActive()) return;
        // Mode commentaire : un clic sur un panneau renvoie son ancre (u,v)
        if (commentModeRef.current) {
          const cbA = onPickAnchorRef.current;
          if (!cbA) return;
          const hit = pickPanelAtRef.current(e.clientX, e.clientY);
          if (hit) {
            const anchorWorld = modelRef.current?.getPanelAnchorWorld(hit.id, hit.face, hit.u, hit.v);
            cbA({
              panelId: hit.id,
              face: hit.face,
              u: hit.u,
              v: hit.v,
              world: anchorWorld
                ? [anchorWorld.x, anchorWorld.y, anchorWorld.z]
                : [0, 0, 0]
            });
          } else {
            cbA(null);
          }
          return;
        }
        const cbEntity = onSelectEntityRef.current;
        if (cbEntity) {
          const additive = e.shiftKey || e.ctrlKey || e.metaKey;
          cbEntity(pickEntityAtRef.current(e.clientX, e.clientY), additive);
          return;
        }
        const cb = onSelectRef.current;
        if (!cb) return;
        const hit = pickPanelAtRef.current(e.clientX, e.clientY);
        cb(hit ? hit.id : null);
      };
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointerup', handlePointerUp);

      // Glisser-déposer d'un meuble ou panneau libre sur le sol.
      // Écoute en capture sur le conteneur : OrbitControls ne reçoit pas le pointeur.
      const handleEntityDragDown = (e: PointerEvent) => {
        if (!onMoveEntityRef.current) return;
        if (commentModeRef.current || tourRef.current?.isActive()) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        // Maj / Ctrl + clic : sélection multiple, pas de glissement.
        if (e.shiftKey || e.ctrlKey || e.metaKey) return;
        const ent = pickEntityAtRef.current(e.clientX, e.clientY);
        if (!ent || (ent.type !== 'furniture' && ent.type !== 'freePanel')) return;
        const list =
          ent.type === 'furniture' ? furnitureRef.current : freePanelsRef.current;
        const item = list.find((x) => x.id === ent.id);
        if (!item) return;
        if (item.locked) return;
        const floor = floorPointAtRef.current(e.clientX, e.clientY);
        if (!floor) return;
        e.stopPropagation();
        e.preventDefault();
        onEntityDragStartRef.current?.();
        const currentIds = selectedIdsRef.current;
        const entKeySel = currentIds.includes(ent.id);
        // Groupe : saisir un membre non sélectionné déplace tout le groupe.
        const groupId = item.groupId ?? null;
        let moveIds = currentIds;
        if (!entKeySel && groupId) {
          moveIds = [
            ...furnitureRef.current
              .filter((f) => f.groupId === groupId && !f.locked)
              .map((f) => f.id),
            ...freePanelsRef.current
              .filter((f) => f.groupId === groupId && !f.locked)
              .map((f) => f.id)
          ];
        }
        const useGroup = moveIds.includes(ent.id) && moveIds.length > 1;
        if (!entKeySel) {
          onSelectEntityRef.current?.({ type: ent.type, id: ent.id });
        }
        const starts: Array<{
          type: 'furniture' | 'freePanel';
          id: string;
          x: number;
          z: number;
        }> = [];
        if (useGroup) {
          for (const id of moveIds) {
            const f = furnitureRef.current.find((x) => x.id === id);
            if (f && !f.locked) starts.push({ type: 'furniture', id: f.id, x: f.x, z: f.z });
            const fp = freePanelsRef.current.find((x) => x.id === id);
            if (fp && !fp.locked) starts.push({ type: 'freePanel', id: fp.id, x: fp.x, z: fp.z });
          }
        }
        if (!starts.some((s) => s.id === ent.id)) {
          starts.push({ type: ent.type, id: ent.id, x: item.x, z: item.z });
        }
        const offX = floor.x - item.x;
        const offZ = floor.z - item.z;
        const grabW = item.width;
        const grabD = item.depth;
        controls.enabled = false;
        tweenRef.current = null;
        // Repères visuels d'aimantation : deux traits fins au sol, projetés à l'écran.
        const guideLayer = containerRef.current;
        let guideXEl: HTMLDivElement | null = null;
        let guideZEl: HTMLDivElement | null = null;
        const drawGuide = (gx: number | null, gz: number | null, rv: ReturnType<typeof resolveVenue>) => {
          const cam = cameraRef.current;
          if (!guideLayer || !cam) return;
          const rect = guideLayer.getBoundingClientRect();
          const halfW = rv.shape === 'circle' ? rv.radius : rv.width / 2;
          const halfD = rv.shape === 'circle' ? rv.radius : rv.depth / 2;
          const project = (wx: number, wz: number) => {
            const v = new THREE.Vector3(wx, 0.02, wz).project(cam);
            return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height };
          };
          const ensure = (el: HTMLDivElement | null, visible: boolean) => {
            if (!el) {
              el = document.createElement('div');
              el.className = 'mz-snap-guide';
              guideLayer.appendChild(el);
            }
            el.style.display = visible ? 'block' : 'none';
            return el;
          };
          guideXEl = ensure(guideXEl, gx !== null);
          if (gxEl_ok(guideXEl, gx)) {
            const a = project(gx as number, -halfD);
            const b = project(gx as number, halfD);
            positionGuide(guideXEl, a, b, rect);
          }
          guideZEl = ensure(guideZEl, gz !== null);
          if (gxEl_ok(guideZEl, gz)) {
            const a = project(-halfW, gz as number);
            const b = project(halfW, gz as number);
            positionGuide(guideZEl, a, b, rect);
          }
        };
        const gxEl_ok = (el: HTMLDivElement, v: number | null) => v !== null && !!el;
        const positionGuide = (
          el: HTMLDivElement,
          a: { x: number; y: number },
          b: { x: number; y: number },
          rect: DOMRect
        ) => {
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          el.style.left = `${a.x - rect.left}px`;
          el.style.top = `${a.y - rect.top}px`;
          el.style.width = `${len}px`;
          el.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
        };
        const onMove = (ev: PointerEvent) => {
          const fp = floorPointAtRef.current(ev.clientX, ev.clientY);
          if (!fp) return;
          const rv = resolveVenue(venueRef.current);
          let tx = fp.x - offX;
          let tz = fp.z - offZ;
          if (snapEnabledRef.current) {
            const others = [
              ...furnitureRef.current
                .filter((f) => !f.hidden && f.id !== ent.id && !moveIds.includes(f.id))
                .map((f) => ({ id: f.id, x: f.x, z: f.z, width: f.width, depth: f.depth })),
              ...freePanelsRef.current
                .filter((p) => !p.hidden && p.id !== ent.id && !moveIds.includes(p.id))
                .map((p) => ({ id: p.id, x: p.x, z: p.z, width: p.width, depth: p.depth }))
            ];
            const snapped = snapPlacementWithGuide(rv, tx, tz, grabW, grabD, true, others);
            tx = snapped.x;
            tz = snapped.z;
            drawGuide(snapped.guideX, snapped.guideZ, rv);
          }
          const dx = tx - item.x;
          const dz = tz - item.z;
          const moves = starts.map((s) => {
            const bounded = clampPlacement(rv, s.x + dx, s.z + dz);
            return {
              type: s.type,
              id: s.id,
              x: Math.round(bounded.x * 100) / 100,
              z: Math.round(bounded.z * 100) / 100
            };
          });
          if (onMoveEntitiesRef.current) {
            onMoveEntitiesRef.current(moves);
          } else {
            for (const m of moves) {
              onMoveEntityRef.current?.(m.type, m.id, m.x, m.z);
            }
          }
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          controls.enabled = true;
          guideXEl?.remove();
          guideZEl?.remove();
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };
      container.addEventListener('pointerdown', handleEntityDragDown, true);

      // Sélection par rectangle : Maj/Ctrl + glisser. Un simple Maj + clic reste
      // une sélection additive. Le rectangle est dessiné dans un calque fixe.
      const handleMarqueeDown = (e: PointerEvent) => {
        if (!onSelectEntitiesRef.current) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!(e.shiftKey || e.ctrlKey || e.metaKey || e.altKey)) return;
        if (tourRef.current?.isActive() || commentModeRef.current) return;
        e.stopPropagation();
        e.preventDefault();
        const startX = e.clientX;
        const startY = e.clientY;
        let box: HTMLDivElement | null = null;
        const onMove = (ev: PointerEvent) => {
          const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6;
          if (!box && moved) {
            box = document.createElement('div');
            box.className = 'mz-marquee';
            document.body.appendChild(box);
          }
          if (box) {
            box.style.left = `${Math.min(startX, ev.clientX)}px`;
            box.style.top = `${Math.min(startY, ev.clientY)}px`;
            box.style.width = `${Math.abs(ev.clientX - startX)}px`;
            box.style.height = `${Math.abs(ev.clientY - startY)}px`;
          }
        };
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const moved = Math.hypot(ev.clientX - startX, ev.clientY - startY) > 6;
          if (box) box.remove();
          if (!moved) {
            onSelectEntityRef.current?.(pickEntityAtRef.current(ev.clientX, ev.clientY), true);
            return;
          }
          const cam = cameraRef.current;
          const cont = containerRef.current;
          if (!cam || !cont) return;
          const rect = cont.getBoundingClientRect();
          const x1 = Math.min(startX, ev.clientX);
          const x2 = Math.max(startX, ev.clientX);
          const y1 = Math.min(startY, ev.clientY);
          const y2 = Math.max(startY, ev.clientY);
          const v = new THREE.Vector3();
          const inside = (wx: number, wy: number, wz: number) => {
            v.set(wx, wy, wz).project(cam);
            if (v.z < -1 || v.z > 1) return false;
            const px = rect.left + ((v.x + 1) / 2) * rect.width;
            const py = rect.top + ((1 - v.y) / 2) * rect.height;
            return px >= x1 && px <= x2 && py >= y1 && py <= y2;
          };
          const hits: Array<{ type: 'furniture' | 'freePanel'; id: string }> = [];
          // Un élément entre dans la sélection si son centre OU un coin de son emprise est dans le rectangle.
          const footprintHit = (x: number, z: number, w: number, d: number, y: number) =>
            inside(x, y, z) ||
            inside(x - w / 2, y, z - d / 2) ||
            inside(x + w / 2, y, z - d / 2) ||
            inside(x - w / 2, y, z + d / 2) ||
            inside(x + w / 2, y, z + d / 2);
          for (const f of furnitureRef.current) {
            if (f.hidden) continue;
            if (footprintHit(f.x, f.z, f.width, f.depth, Math.max(0.2, f.height * 0.5))) {
              hits.push({ type: 'furniture', id: f.id });
            }
          }
          for (const p of freePanelsRef.current) {
            if (p.hidden) continue;
            if (footprintHit(p.x, p.z, p.width, p.depth, (p.elevation ?? 0) + p.height * 0.5)) {
              hits.push({ type: 'freePanel', id: p.id });
            }
          }
          const subtract = ev.altKey;
          onSelectEntitiesRef.current?.(hits, !subtract, subtract);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      };
      container.addEventListener('pointerdown', handleMarqueeDown, true);

      // Toute prise de contact avec la scène interrompt le vol drone et rend
      // la main à la caméra libre, sans saut de point de vue.
      const interruptDrone = () => {
        if (
          (activeViewRef.current !== 'drone' && activeViewRef.current !== 'immersion') ||
          !droneRef.current
        ) {
          return;
        }
        droneRef.current = null;
        activeViewRef.current = 'free';
        controls.enabled = true;
        controls.update();
        onUserOrbitRef.current?.();
      };
      container.addEventListener('pointerdown', interruptDrone, true);
      container.addEventListener('wheel', interruptDrone, { capture: true, passive: true });

      const hemi = new THREE.HemisphereLight(0xfff6e8, 0x6b5a44, AMBIENCE.studio.hemi);
      scene.add(hemi);
      hemiRef.current = hemi;

      const keyLight = new THREE.DirectionalLight(0xfff1dc, AMBIENCE.studio.key);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.02;
      keyLight.shadow.radius = 3;
      scene.add(keyLight);
      scene.add(keyLight.target);
      keyRef.current = keyLight;

      const fillLight = new THREE.DirectionalLight(0xdfe8ff, AMBIENCE.studio.fill);
      scene.add(fillLight);
      fillRef.current = fillLight;

      const model = new RoomModel();
      scene.add(model.root);
      modelRef.current = model;

      const handleResize = () => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        dirtyRef.current = true;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (
          activeViewRef.current !== 'free' &&
          activeViewRef.current !== 'drone' &&
          activeViewRef.current !== 'immersion' &&
          !tourRef.current?.isActive()
        ) {
          applyViewRef.current(activeViewRef.current, false);
        }
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);

      let raf = 0;
      let lastNow = performance.now();
      const animate = (now: number) => {
        const dt = Math.max(0, Math.min(0.1, (now - lastNow) / 1000));
        lastNow = now;
        if (recordingRef.current) {
          // Export vidéo : exportVideo() pilote la caméra, rend et copie chaque frame
          lastNow = now;
          raf = requestAnimationFrame(animate);
          return;
        }
        const tourCtl = tourRef.current;
        if (tourCtl && tourCtl.isActive()) {
          // POV : la caméra suit le parcours, OrbitControls est suspendu
          tourCtl.update(dt);
        } else {
          const tw = tweenRef.current;
          let justFinished = false;
          if (tw) {
            // Mouvement réduit : les vols de caméra arrivent tout de suite.
            const t = prefersReducedMotion() ? 1 : Math.min(1, (now - tw.start) / tw.duration);
            const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
            const twDist = tw.fromPos.distanceTo(tw.toPos);
            if (twDist > 0.6) {
              camera.position.y += Math.sin(e * Math.PI) * Math.min(2.8, twDist * 0.2);
            }
            controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
            if (t >= 1) justFinished = true;
          }
          if (justFinished) {
            tweenRef.current = null;
            applyingViewRef.current = false;
            const nextFlight =
              activeViewRef.current === 'drone' || activeViewRef.current === 'immersion'
                ? droneRef.current
                : null;
            if (nextFlight) {
              nextFlight.startAt = now;
              nextFlight.pending = false;
              controls.enabled = false;
            } else {
              controls.enabled = true;
            }
          }
          const activeFlight =
            activeViewRef.current === 'drone' || activeViewRef.current === 'immersion'
              ? droneRef.current
              : null;
          if (activeFlight && !activeFlight.pending) {
            const t =
              ((now - activeFlight.startAt) / 1000) % playbackDuration(activeFlight);
            const pose = playbackPoseAt(activeFlight, t);
            camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
            controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
            camera.lookAt(controls.target);
          } else if (!(justFinished && activeFlight)) {
            controls.update();
          }
        }

        // Rendu à la demande : rien à redessiner quand rien ne bouge.
        const appearActive = modelRef.current?.updateAppearance(now) ?? false;
        const animating =
          appearActive ||
          !!tweenRef.current ||
          !!tourRef.current?.isActive() ||
          activeViewRef.current === 'drone' ||
          activeViewRef.current === 'immersion';
        if (animating || dirtyRef.current) {
          dirtyRef.current = false;
          model.updateTextPairVisibility(camera);
          renderer.render(scene, camera);
        }
        raf = requestAnimationFrame(animate);
      };
      raf = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        controls.removeEventListener('start', handleControlStart);
        controls.removeEventListener('change', handleControlChange);
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointerup', handlePointerUp);
        container.removeEventListener('pointerdown', handleEntityDragDown, true);
        container.removeEventListener('pointerdown', handleMarqueeDown, true);
        container.removeEventListener('pointerdown', interruptDrone, true);
        container.removeEventListener('wheel', interruptDrone, { capture: true });
        controls.dispose();
        tourRef.current?.dispose();
        tourRef.current = null;
        model.dispose();
        if (scene.environment === envTex || scene.environment === skyRef.current?.env) scene.environment = null;
        if (scene.background === skyRef.current?.tex) scene.background = null;
        envTex.dispose();
        skyRef.current?.tex.dispose();
        skyRef.current?.env.dispose();
        skyRef.current = null;
        renderer.dispose();
        sceneRef.current = null;
        cameraRef.current = null;
        rendererRef.current = null;
        controlsRef.current = null;
        modelRef.current = null;
        envRef.current = null;
        hemiRef.current = null;
        keyRef.current = null;
        fillRef.current = null;
        tweenRef.current = null;
        prevVenueRef.current = null;
      };
    }, []);

    // ── Reconstruction de la pièce / des panneaux ────────────
    useEffect(() => {
      const model = modelRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const keyLight = keyRef.current;
      const fillLight = fillRef.current;
      if (!model || !camera || !controls || !keyLight || !fillLight) return;

      const venueChanged = prevVenueRef.current !== venue;
      model.build(venue, {
        runs,
        selectedPanelId: selectedPanelId ?? null,
        selectedEntityId: selectedEntityId ?? null,
        selectedEntityIds: selectedIdsRef.current,
        assetData,
        showPanelNumbers,
        furniture: (furniture ?? []).filter((f) => !f.hidden),
        freePanels: (freePanels ?? []).filter((f) => !f.hidden),
        annexes,
        activeSpaceId,
        zones,
        safety
      });
      model.setCommentPins(commentPinsRef.current);
      model.setAmbienceGround(ambienceRef.current);
      dirtyRef.current = true;

      // Pose des objets ajoutés : on compare les identifiants au montage précédent.
      const furnitureIds = new Set((furniture ?? []).map((f) => f.id));
      const freePanelIds = new Set((freePanels ?? []).map((f) => f.id));
      const prevFurniture = prevFurnitureIdsRef.current;
      const prevFreePanels = prevFreePanelIdsRef.current;
      prevFurnitureIdsRef.current = furnitureIds;
      prevFreePanelIdsRef.current = freePanelIds;
      if (prevFurniture && prevFreePanels && !prefersReducedMotion()) {
        const added = [
          ...(furniture ?? []).filter((f) => !prevFurniture.has(f.id)).map((f) => f.id),
          ...(freePanels ?? []).filter((f) => !prevFreePanels.has(f.id)).map((f) => f.id)
        ];
        // Un import massif (démo, restauration) reste instantané.
        if (added.length > 0 && added.length <= 24) model.playAppearance(added);
      }

      const annexChanged = prevAnnexKeyRef.current !== annexKey;
      if (venueChanged || annexChanged) {
        prevVenueRef.current = venue;
        prevAnnexKeyRef.current = annexKey;
        const maxDim = model.maxDim;

        keyLight.position.set(maxDim * 0.95 + 2.5, maxDim * 2.1 + 5.5, maxDim * 1.1 + 2.6);
        keyLight.target.position.set(0, 0, 0);
        const shadowExtent = Math.max(4, maxDim * 1.2);
        const shadowCam = keyLight.shadow.camera as THREE.OrthographicCamera;
        shadowCam.left = -shadowExtent;
        shadowCam.right = shadowExtent;
        shadowCam.top = shadowExtent;
        shadowCam.bottom = -shadowExtent;
        shadowCam.near = 0.1;
        shadowCam.far = maxDim * 7 + 10;
        shadowCam.updateProjectionMatrix();

        fillLight.position.set(-maxDim * 0.85, maxDim * 0.95, -maxDim * 0.9);
        controls.maxDistance = Math.max(16, maxDim * 4.5);

        // Grands espaces (jusqu'à ~100 m) : plans de coupe adaptés à l'échelle
        camera.near = Math.max(0.05, Math.min(0.6, maxDim * 0.0015));
        camera.far = Math.max(300, maxDim * 14);
        camera.updateProjectionMatrix();

        if (
          activeViewRef.current !== 'free' &&
          activeViewRef.current !== 'drone' &&
          activeViewRef.current !== 'immersion'
        ) {
          applyView(activeViewRef.current, false);
        }
      }
    }, [
      venue,
      runs,
      selectedPanelId,
      selectedEntityId,
      selectedEntityKey,
      assetTick,
      assetData,
      applyView,
      showPanelNumbers,
      furniture,
      freePanels,
      annexKey,
      activeSpaceId,
      zones,
      safety
    ]);

    // ── Orbite ciblée sur la sélection ───────────────────────
    // Au changement de sélection, la caméra se décale avec la cible (pan)
    // pour centrer l'élément sans changer l'angle ni la distance, puis
    // l'orbite et le zoom se font autour de lui.
    const prevFocusKeyRef = useRef<string | null>(null);
    useEffect(() => {
      const focusKey = `${selectedEntityKey}|${selectedPanelKey}|${spaceKey}`;
      const prevKey = prevFocusKeyRef.current;
      prevFocusKeyRef.current = focusKey;
      // Premier montage : on laisse la vue initiale (Perspective) tranquille.
      if (prevKey === null) return;
      if (!followSelectionRef.current) return;
      const hasEntity = selectedIdsRef.current.length > 0 || !!selectedPanelIdRef.current;
      if (!hasEntity && !activeSpaceIdRef.current) return;
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      if (!controls || !camera) return;
      const info = getSelectionFocusInfo();
      if (!info) return;
      const delta = info.target.clone().sub(controls.target);
      if (delta.lengthSq() < 1e-4) return;
      activeViewRef.current = 'free';
      onUserOrbitRef.current?.();
      tweenRef.current = {
        start: performance.now(),
        duration: 320,
        fromPos: camera.position.clone(),
        toPos: camera.position.clone().add(delta),
        fromTarget: controls.target.clone(),
        toTarget: info.target.clone()
      };
      controls.enabled = false;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedEntityKey, selectedPanelKey, spaceKey, followSelection]);

    // Réglages du vol modifiés en direct : on régénère le plan et on reprend
    // au même moment du parcours pour voir l'effet immédiatement.
    useEffect(() => {
      const active = activeViewRef.current;
      if (active !== 'drone' && active !== 'immersion') return;
      const current = droneRef.current;
      if (!current || current.pending) return;
      const now = performance.now();
      const oldDur = Math.max(0.001, playbackDuration(current));
      const elapsed = Math.max(0, (now - current.startAt) / 1000);
      const ratio = (elapsed % oldDur) / oldDur;
      const plan =
        active === 'drone'
          ? createSceneDronePlan(
              venueRef.current,
              annexesRef.current ?? [],
              activeSpaceIdRef.current,
              droneSettingsRef.current
            )
          : createImmersionPlan(
              venueRef.current,
              annexesRef.current ?? [],
              activeSpaceIdRef.current,
              furnitureRef.current,
              freePanelsRef.current,
              immersionSettingsRef.current
            );
      const next: DronePlayback = { kind: active, plan, startAt: 0, pending: false };
      const nextDur = playbackDuration(next);
      next.startAt = now - ratio * nextDur * 1000;
      droneRef.current = next;
      const pose = playbackPoseAt(next, ratio * nextDur);
      const controls = controlsRef.current;
      const camera = cameraRef.current;
      if (controls && camera) {
        camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
        controls.target.set(pose.target[0], pose.target[1], pose.target[2]);
        camera.lookAt(controls.target);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [flightSettingsKey]);

    // ── Épingles de commentaires (mise à jour sans reconstruire la scène) ──
    useEffect(() => {
      modelRef.current?.setCommentPins(commentsPins ?? []);
    }, [commentsPins]);

    // ── Ambiance lumineuse ───────────────────────────────────
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      const hemi = hemiRef.current;
      const keyLight = keyRef.current;
      const fillLight = fillRef.current;
      if (!scene || !renderer || !hemi || !keyLight || !fillLight) return;

      const cfg = AMBIENCE[ambience];
      const skyKind = ambience === 'day' || ambience === 'night' ? ambience : null;
      if (skyKind) {
        if (!skyRef.current || skyRef.current.kind !== skyKind) {
          skyRef.current?.tex.dispose();
          skyRef.current?.env.dispose();
          skyRef.current = null;
          const tex = skyKind === 'day' ? createDaySkyTexture() : createNightSkyTexture();
          const pmrem = new THREE.PMREMGenerator(renderer);
          const env = pmrem.fromEquirectangular(tex).texture;
          pmrem.dispose();
          skyRef.current = { kind: skyKind, tex, env };
        }
        scene.background = skyRef.current.tex;
        scene.environment = skyRef.current.env;
      } else {
        scene.background = new THREE.Color(cfg.background);
        scene.environment = envRef.current;
      }
      scene.environmentIntensity = cfg.env;
      renderer.toneMappingExposure = cfg.exposure;
      hemi.intensity = cfg.hemi;
      keyLight.intensity = cfg.key;
      fillLight.intensity = cfg.fill;
      hemi.color.setHex(cfg.hemiSky ?? 0xfff6e8);
      hemi.groundColor.setHex(cfg.hemiGround ?? 0x6b5a44);
      keyLight.color.setHex(cfg.keyColor ?? 0xfff1dc);
      fillLight.color.setHex(cfg.fillColor ?? 0xdfe8ff);
      modelRef.current?.setAmbienceGround(ambience);
      dirtyRef.current = true;
      const camera = cameraRef.current;
      if (camera) {
        modelRef.current?.updateTextPairVisibility(camera);
        renderer.render(scene, camera);
        dirtyRef.current = false;
      }
    }, [ambience]);

    // ── Glisser-déposer d'images sur les panneaux ────────────
    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
      const types = Array.from(e.dataTransfer?.types || []);
      if (onDropLibraryRef.current && types.includes(LIB_DRAG_MIME)) {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
        return;
      }
      if (!onDropRef.current) return;
      if (e.dataTransfer && types.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!dragOver) setDragOver(true);
      }
    };
    const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
      const related = e.relatedTarget as Node | null;
      if (!related || !e.currentTarget.contains(related)) setDragOver(false);
    };
    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
      const types = Array.from(e.dataTransfer?.types || []);
      if (onDropLibraryRef.current && types.includes(LIB_DRAG_MIME)) {
        e.preventDefault();
        setDragOver(false);
        const kind = e.dataTransfer?.getData(LIB_DRAG_MIME) || '';
        if (kind && !tourRef.current?.isActive()) {
          onDropLibraryRef.current(kind, e.clientX, e.clientY);
        }
        return;
      }
      if (!onDropRef.current) return;
      e.preventDefault();
      setDragOver(false);
      if (tourRef.current?.isActive()) return;
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length === 0) return;
      const hit = pickPanelAt(e.clientX, e.clientY);
      onDropRef.current(hit ? hit.id : null, files, hit ? hit.face : 'inner');
    };

    // Navigation clavier de la scène : flèches pour orbiter, + / − pour zoomer.
    const handleSceneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)) {
        return;
      }
      const cam = cameraRef.current;
      const ctl = controlsRef.current;
      if (!cam) return;
      const center = ctl ? ctl.target.clone() : new THREE.Vector3(0, 1, 0);
      const off = cam.position.clone().sub(center);
      const key = e.key;
      const orbit = (dx: number, dy: number) => {
        const radius = Math.max(0.2, Math.hypot(off.x, off.z));
        const angle = Math.atan2(off.x, off.z) + dx;
        const y = THREE.MathUtils.clamp(off.y + dy, 0.25, 40);
        off.set(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
        cam.position.copy(center.clone().add(off));
        ctl?.update();
        onUserOrbitRef.current?.();
      };
      const zoom = (factor: number) => {
        const dist = off.length();
        const next = THREE.MathUtils.clamp(dist * factor, 0.4, 58);
        off.setLength(next);
        cam.position.copy(center.clone().add(off));
        ctl?.update();
        onUserOrbitRef.current?.();
      };
      if (key === 'ArrowLeft') { e.preventDefault(); orbit(-0.14, 0); }
      else if (key === 'ArrowRight') { e.preventDefault(); orbit(0.14, 0); }
      else if (key === 'ArrowUp') { e.preventDefault(); orbit(0, 0.3); }
      else if (key === 'ArrowDown') { e.preventDefault(); orbit(0, -0.3); }
      else if (key === '+' || key === '=') { e.preventDefault(); zoom(0.9); }
      else if (key === '-' || key === '_') { e.preventDefault(); zoom(1.1); }
    };
    const panelCount = runs.reduce((acc, run) => acc + run.panels.length, 0);
    const selectedCount = selectedEntityIds?.length ?? (selectedEntityId ? 1 : 0);

    return (
      <div
        ref={containerRef}
        className="relative h-full w-full overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-gold-400/70"
        role="application"
        tabIndex={0}
        aria-label="Scène 3D — flèches pour orbiter, plus et moins pour zoomer"
        onKeyDown={handleSceneKeyDown}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <p className="sr-only" role="status" aria-live="polite">
          {`Scène 3D : ${panelCount} panneau${panelCount > 1 ? 'x' : ''} mural${
            panelCount > 1 ? 'x' : ''
          }, ${furniture?.length ?? 0} élément${(furniture?.length ?? 0) > 1 ? 's' : ''} de mobilier${
            selectedCount > 0
              ? `, ${selectedCount} élément${selectedCount > 1 ? 's' : ''} sélectionné${selectedCount > 1 ? 's' : ''}`
              : ''
          }.`}
        </p>
        <canvas
          ref={canvasRef}
          className={`block h-full w-full touch-none outline-none ${
            commentMode ? 'cursor-crosshair' : ''
          }`}
          aria-label="Aperçu 3D de l'espace"
        />
        {dragOver && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-dark-950/35">
            <div className="rounded-2xl border border-gold-400/60 bg-dark-900/95 px-4 py-2.5 text-xs font-bold text-gold-400 shadow-2xl">
              Déposez votre visuel sur un panneau
            </div>
          </div>
        )}
      </div>
    );
  }
);

SpaceCanvas.displayName = 'SpaceCanvas';
