import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Ambience, PanelRun, SpaceCommentPin, Stand, Tour, VenueSpec } from '../types';
import { resolveVenue } from '../geometry/room';
import { getViewPreset, StudioView, ViewKind } from '../geometry/views';
import { prepareTourPlayerData } from '../geometry/tourMath';
import { RoomModel } from '../scene/SceneBuilder';
import { TourController, TourLiveState } from '../scene/TourController';
import { ensureImagesLoaded } from '../scene/textures';

// ─────────────────────────────────────────────────────────────
//  Canvas 3D de la pièce — vues animées, coupe automatique,
//  sélection des panneaux, dépôt d'images, ambiance lumineuse.
// ─────────────────────────────────────────────────────────────

export interface SpaceCanvasHandle {
  setView: (kind: ViewKind, animate?: boolean) => void;
  exportImage: (format?: 'png' | 'jpeg') => string | null;
  /** Pose courante de la caméra (pour enregistrer une vue). */
  getCameraPose: () => {
    position: [number, number, number];
    target: [number, number, number];
  } | null;
  /** Vol animé vers une pose caméra (vue enregistrée). */
  applyCameraPose: (
    position: [number, number, number],
    target: [number, number, number],
    animate?: boolean
  ) => void;
  /** Démarre le lecteur POV du parcours (false si aucun point). */
  startTour: () => boolean;
  stopTour: () => void;
  tourControl: (action: 'toggle' | 'next' | 'prev' | 'exit' | 'replay') => void;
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

interface AmbienceConfig {
  background: number;
  exposure: number;
  hemi: number;
  key: number;
  fill: number;
  env: number;
}

const AMBIENCE: Record<Ambience, AmbienceConfig> = {
  studio: { background: 0x12100b, exposure: 0.93, hemi: 0.34, key: 1.7, fill: 0.55, env: 0.35 },
  gallery: { background: 0x0d0c0a, exposure: 0.88, hemi: 0.24, key: 1.25, fill: 0.4, env: 0.25 },
  night: { background: 0x050403, exposure: 0.78, hemi: 0.14, key: 0.85, fill: 0.22, env: 0.16 }
};

const FOV = 45;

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
      onTourState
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
    const hemiRef = useRef<THREE.HemisphereLight | null>(null);
    const keyRef = useRef<THREE.DirectionalLight | null>(null);
    const fillRef = useRef<THREE.DirectionalLight | null>(null);
    const tweenRef = useRef<CameraTween | null>(null);
    const applyingViewRef = useRef(false);
    const activeViewRef = useRef<StudioView>('perspective');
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

    // ── Changement de vue (preset) ───────────────────────────
    const applyView = useCallback((kind: ViewKind, animate = true) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const container = containerRef.current;
      if (!camera || !controls || !container) return;

      const aspect = (container.clientWidth || 1) / Math.max(1, container.clientHeight || 1);
      const view = getViewPreset(resolveVenue(venueRef.current), kind, aspect, FOV);
      activeViewRef.current = kind;

      if (!animate) {
        tweenRef.current = null;
        controls.enabled = true;
        applyingViewRef.current = true;
        camera.position.set(...view.position);
        controls.target.set(...view.target);
        controls.update();
        applyingViewRef.current = false;
        return;
      }

      tweenRef.current = {
        start: performance.now(),
        duration: 520,
        fromPos: camera.position.clone(),
        toPos: new THREE.Vector3(...view.position),
        fromTarget: controls.target.clone(),
        toTarget: new THREE.Vector3(...view.target)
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
        spec.speed
      );
      if (!data) return false;
      tweenRef.current = null;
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

    useImperativeHandle(
      ref,
      () => ({
        setView: (kind, animate = true) => applyView(kind, animate),
        exportImage: (format = 'png') => {
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const camera = cameraRef.current;
          const model = modelRef.current;
          if (!renderer || !scene || !camera) return null;
          // Les numéros de panneaux sont une aide d'édition : jamais dans l'export
          model?.setPanelNumbersVisible(false);
          renderer.render(scene, camera);
          const url = renderer.domElement.toDataURL(`image/${format}`, 0.95);
          model?.setPanelNumbersVisible(true);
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
        startTour,
        stopTour,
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
      [applyView, applyPose, startTour, stopTour]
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
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
      controls.enablePan = false;
      controls.minDistance = 0.8;
      controls.maxDistance = 60;
      controls.minPolarAngle = 0.02;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.target.set(0, 1, 0);
      controlsRef.current = controls;

      const handleControlStart = () => {
        if (tweenRef.current) {
          tweenRef.current = null;
          controls.enabled = true;
        }
      };
      const handleControlChange = () => {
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
        const cb = onSelectRef.current;
        if (!cb) return;
        const hit = pickPanelAtRef.current(e.clientX, e.clientY);
        cb(hit ? hit.id : null);
      };
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointerup', handlePointerUp);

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
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        if (activeViewRef.current !== 'free' && !tourRef.current?.isActive()) {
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
        const tourCtl = tourRef.current;
        if (tourCtl && tourCtl.isActive()) {
          // POV : la caméra suit le parcours, OrbitControls est suspendu
          tourCtl.update(dt);
        } else {
          const tw = tweenRef.current;
          let justFinished = false;
          if (tw) {
            const t = Math.min(1, (now - tw.start) / tw.duration);
            const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
            controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
            if (t >= 1) justFinished = true;
          }
          if (justFinished) applyingViewRef.current = true;
          controls.update();
          if (justFinished) {
            tweenRef.current = null;
            controls.enabled = true;
            applyingViewRef.current = false;
          }
        }

        renderer.render(scene, camera);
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
        controls.dispose();
        tourRef.current?.dispose();
        tourRef.current = null;
        model.dispose();
        if (scene.environment === envTex) scene.environment = null;
        envTex.dispose();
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
        assetData,
        showPanelNumbers
      });
      model.setCommentPins(commentPinsRef.current);

      if (venueChanged) {
        prevVenueRef.current = venue;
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

        if (activeViewRef.current !== 'free') {
          applyView(activeViewRef.current, false);
        }
      }
    }, [venue, runs, selectedPanelId, assetTick, assetData, applyView, showPanelNumbers]);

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
      scene.background = new THREE.Color(cfg.background);
      scene.environmentIntensity = cfg.env;
      renderer.toneMappingExposure = cfg.exposure;
      hemi.intensity = cfg.hemi;
      keyLight.intensity = cfg.key;
      fillLight.intensity = cfg.fill;
    }, [ambience]);

    // ── Glisser-déposer d'images sur les panneaux ────────────
    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
      if (!onDropRef.current) return;
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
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
      if (!onDropRef.current) return;
      e.preventDefault();
      setDragOver(false);
      if (tourRef.current?.isActive()) return;
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length === 0) return;
      const hit = pickPanelAt(e.clientX, e.clientY);
      onDropRef.current(hit ? hit.id : null, files, hit ? hit.face : 'inner');
    };

    return (
      <div
        ref={containerRef}
        className="relative h-full w-full overflow-hidden"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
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
