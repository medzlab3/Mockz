import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Ambience, VenueSpec } from '../types';
import { resolveVenue } from '../geometry/room';
import { getViewPreset, StudioView, ViewKind } from '../geometry/views';
import { RoomModel } from '../scene/SceneBuilder';

// ─────────────────────────────────────────────────────────────
//  Canvas 3D de la pièce — montage/démontage propre, vues animées,
//  coupe automatique des murs, ambiance lumineuse.
// ─────────────────────────────────────────────────────────────

export interface SpaceCanvasHandle {
  setView: (kind: ViewKind, animate?: boolean) => void;
  exportImage: (format?: 'png' | 'jpeg') => string | null;
}

interface SpaceCanvasProps {
  venue: VenueSpec;
  ambience: Ambience;
  onUserOrbit?: () => void;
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
  studio: { background: 0x12100b, exposure: 0.98, hemi: 0.38, key: 2.0, fill: 0.6, env: 0.4 },
  gallery: { background: 0x0d0c0a, exposure: 0.92, hemi: 0.26, key: 1.45, fill: 0.45, env: 0.28 },
  night: { background: 0x050403, exposure: 0.82, hemi: 0.15, key: 1.0, fill: 0.25, env: 0.18 }
};

const FOV = 45;

export const SpaceCanvas = forwardRef<SpaceCanvasHandle, SpaceCanvasProps>(
  ({ venue, ambience, onUserOrbit }, ref) => {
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
    const activeViewRef = useRef<StudioView>('perspective');
    const venueRef = useRef(venue);
    venueRef.current = venue;
    const onUserOrbitRef = useRef(onUserOrbit);
    onUserOrbitRef.current = onUserOrbit;

    // ── Changement de vue (preset) ───────────────────────────
    const applyView = useCallback((kind: ViewKind, animate = true) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const container = containerRef.current;
      if (!camera || !controls || !container) return;

      const aspect =
        (container.clientWidth || 1) / Math.max(1, container.clientHeight || 1);
      const view = getViewPreset(
        resolveVenue(venueRef.current),
        kind,
        aspect,
        FOV
      );
      activeViewRef.current = kind;

      if (!animate) {
        tweenRef.current = null;
        controls.enabled = true;
        camera.position.set(...view.position);
        controls.target.set(...view.target);
        controls.update();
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

    useImperativeHandle(
      ref,
      () => ({
        setView: (kind, animate = true) => applyView(kind, animate),
        exportImage: (format = 'png') => {
          const renderer = rendererRef.current;
          const scene = sceneRef.current;
          const camera = cameraRef.current;
          if (!renderer || !scene || !camera) return null;
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL(`image/${format}`, 0.95);
        }
      }),
      [applyView]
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

      // Environnement studio pour des reflets crédibles (verre, métal…)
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
        activeViewRef.current = 'free';
        onUserOrbitRef.current?.();
      };
      controls.addEventListener('start', handleControlStart);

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
        if (activeViewRef.current !== 'free') {
          applyViewRef.current(activeViewRef.current, false);
        }
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(container);

      let raf = 0;
      let last = performance.now();
      const animate = (now: number) => {
        const delta = Math.min((now - last) / 1000, 0.08);
        last = now;

        const tw = tweenRef.current;
        if (tw) {
          const t = Math.min(1, (now - tw.start) / tw.duration);
          const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
          controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
          if (t >= 1) {
            tweenRef.current = null;
            controls.enabled = true;
          }
        }

        controls.update();
        model.update(delta, camera.position);
        renderer.render(scene, camera);
        raf = requestAnimationFrame(animate);
      };
      raf = requestAnimationFrame(animate);

      return () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        controls.removeEventListener('start', handleControlStart);
        controls.dispose();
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
      };
    }, []);

    // ── Reconstruction de la pièce à chaque changement de Venue ─
    useEffect(() => {
      const model = modelRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const keyLight = keyRef.current;
      const fillLight = fillRef.current;
      if (!model || !camera || !controls || !keyLight || !fillLight) return;

      model.build(venue);
      const maxDim = model.maxDim;

      keyLight.position.set(maxDim * 0.55, maxDim * 1.25 + 2.2, maxDim * 0.75);
      keyLight.target.position.set(0, 0, 0);
      const shadowExtent = Math.max(4, maxDim * 1.15);
      const shadowCam = keyLight.shadow.camera as THREE.OrthographicCamera;
      shadowCam.left = -shadowExtent;
      shadowCam.right = shadowExtent;
      shadowCam.top = shadowExtent;
      shadowCam.bottom = -shadowExtent;
      shadowCam.near = 0.1;
      shadowCam.far = maxDim * 6 + 8;
      shadowCam.updateProjectionMatrix();

      fillLight.position.set(-maxDim * 0.85, maxDim * 0.95, -maxDim * 0.9);
      controls.maxDistance = Math.max(16, maxDim * 4.5);

      if (activeViewRef.current !== 'free') {
        applyView(activeViewRef.current, false);
      }
    }, [venue, applyView]);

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

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none outline-none"
          aria-label="Aperçu 3D de l'espace"
        />
      </div>
    );
  }
);

SpaceCanvas.displayName = 'SpaceCanvas';
