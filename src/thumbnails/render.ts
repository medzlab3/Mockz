import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BookSettings, FORMAT_DIMENSIONS, PageSlot } from '../types';
import { SpaceProject } from '../space/types';
import { RoomModel } from '../space/scene/SceneBuilder';
import { ensureImagesLoaded } from '../space/scene/textures';
import { resolveAmbience } from '../space/scene/ambience';
import { getStoredAsset } from '../space/state/assetsStore';
import { referencedAssetIds } from '../space/cloud/snapshot';
import { Book3DModel } from '../components/Book3D';
import { readPrintProject } from '../print/state/printProjects';
import {
  THUMB_ASPECT,
  THUMB_FOV,
  THUMB_HEIGHT,
  THUMB_WIDTH,
  computeSpacePreviewPose
} from './spacePose';

// ─────────────────────────────────────────────────────────────
//  Rendu hors écran des miniatures réelles : la scène 3D du
//  projet (Espace) ou le livret fermé (Print), une seule image
//  « webp » mise en cache. Un seul contexte WebGL, une file
//  d'attente : le tableau de bord reste fluide même avec
//  plusieurs projets.
// ─────────────────────────────────────────────────────────────

interface SharedGL {
  renderer: THREE.WebGLRenderer;
  env: THREE.Texture;
}

let glPromise: Promise<SharedGL> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function createGL(): SharedGL {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_WIDTH;
  canvas.height = THUMB_HEIGHT;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(1);
  renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const env = pmrem.fromScene(envScene, 0.04).texture;
  pmrem.dispose();

  return { renderer, env };
}

function getGL(): Promise<SharedGL> {
  if (!glPromise) {
    glPromise = Promise.resolve()
      .then(createGL)
      .catch((err) => {
        glPromise = null;
        throw err;
      });
  }
  return glPromise;
}

/** Sérialise les rendus : un seul contexte, pas de pic mémoire. */
function enqueue<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function drawFrame(gl: SharedGL, scene: THREE.Scene, camera: THREE.Camera, exposure: number): string {
  const renderer = gl.renderer;
  renderer.toneMappingExposure = exposure;
  renderer.setSize(THUMB_WIDTH, THUMB_HEIGHT, false);
  renderer.render(scene, camera);
  const canvas = renderer.domElement;
  const webp = canvas.toDataURL('image/webp', 0.82);
  if (webp.startsWith('data:image/webp')) return webp;
  return canvas.toDataURL('image/jpeg', 0.86);
}

async function loadProjectAssets(project: SpaceProject): Promise<Record<string, string>> {
  const ids = referencedAssetIds(project);
  const assetData: Record<string, string> = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const stored = await getStoredAsset(id);
        if (stored?.dataUrl) assetData[id] = stored.dataUrl;
      } catch {
        /* visuel absent de cet appareil : le panneau reste uni */
      }
    })
  );
  return assetData;
}

/** Miniature réelle d'un projet Espace : pièce, panneaux, mobilier, annexes. */
export function renderSpaceThumbnail(project: SpaceProject): Promise<string> {
  return enqueue(async () => {
    const gl = await getGL();
    const assetData = await loadProjectAssets(project);
    await ensureImagesLoaded(assetData);

    const cfg = resolveAmbience(project.ambience);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(cfg.background);
    scene.environment = gl.env;
    scene.environmentIntensity = cfg.env;

    const hemi = new THREE.HemisphereLight(0xfff6e8, 0x6b5a44, cfg.hemi);
    const key = new THREE.DirectionalLight(0xfff1dc, cfg.key);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 3;
    const fill = new THREE.DirectionalLight(0xdfe8ff, cfg.fill);
    scene.add(hemi, key, key.target, fill);

    const model = new RoomModel();
    scene.add(model.root);
    model.build(project.venue, {
      runs: project.runs,
      assetData,
      showPanelNumbers: false,
      furniture: project.furniture,
      freePanels: project.freePanels,
      annexes: project.annexes ?? []
    });

    const maxDim = model.maxDim;
    key.position.set(maxDim * 0.95 + 2.5, maxDim * 2.1 + 5.5, maxDim * 1.1 + 2.6);
    key.target.position.set(0, 0, 0);
    const extent = Math.max(4, maxDim * 1.2);
    const shadowCam = key.shadow.camera as THREE.OrthographicCamera;
    shadowCam.left = -extent;
    shadowCam.right = extent;
    shadowCam.top = extent;
    shadowCam.bottom = -extent;
    shadowCam.near = 0.1;
    shadowCam.far = maxDim * 7 + 10;
    shadowCam.updateProjectionMatrix();
    fill.position.set(-maxDim * 0.85, maxDim * 0.95, -maxDim * 0.9);

    const camera = new THREE.PerspectiveCamera(
      THUMB_FOV,
      THUMB_ASPECT,
      Math.max(0.05, Math.min(0.6, maxDim * 0.0015)),
      Math.max(300, maxDim * 14)
    );
    const pose = computeSpacePreviewPose(project, THUMB_ASPECT, THUMB_FOV);
    camera.position.set(...pose.position);
    camera.lookAt(new THREE.Vector3(...pose.target));
    camera.updateMatrixWorld();
    model.updateTextPairVisibility(camera);

    try {
      return drawFrame(gl, scene, camera, cfg.exposure);
    } finally {
      scene.remove(model.root);
      model.dispose();
      key.shadow.map?.dispose();
      hemi.dispose();
      key.dispose();
      fill.dispose();
      scene.environment = null;
    }
  });
}

/** Miniature réelle d'un projet Print : le livret fermé, couverture 1 en tête. */
export function renderPrintThumbnail(projectId: string): Promise<string> {
  return enqueue(async () => {
    const data = readPrintProject(projectId);
    if (!data) throw new Error('Projet Print introuvable');
    const gl = await getGL();

    // Couverture seule : on ne charge que les deux premières faces.
    const settings: BookSettings = {
      ...data.settings,
      currentSpread: 0,
      openAngle: 0,
      autoRotate: false
    };
    const pages: PageSlot[] = data.pages.slice(0, 2);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141009);

    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    const key = new THREE.DirectionalLight(0xfffaed, 2.2);
    key.position.set(6, 10, 8);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.00002;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 2.5;
    const d = 6;
    const shadowCam = key.shadow.camera as THREE.OrthographicCamera;
    shadowCam.left = -d;
    shadowCam.right = d;
    shadowCam.top = d;
    shadowCam.bottom = -d;
    shadowCam.updateProjectionMatrix();
    const fill = new THREE.DirectionalLight(0xfff8eb, 1.0);
    fill.position.set(-8, 6, -5);
    const rim = new THREE.DirectionalLight(0xffffff, 0.8);
    rim.position.set(0, -6, -8);
    scene.add(ambient, key, fill, rim);

    const book = new Book3DModel(settings, pages);
    scene.add(book.root);
    await book.rebuildFull(settings, pages);

    // Cadre le livre d'après le format (le plan d'ombre est ignoré) :
    // les huit coins de la boîte du livre doivent tenir dans le champ,
    // le livre fermé occupe ainsi presque toute la hauteur de la carte.
    const dims = FORMAT_DIMENSIONS[settings.format] || FORMAT_DIMENSIONS.a5;
    const halfW = dims.width / 2;
    const halfH = dims.height / 2;
    const halfT = Math.max(0.02, Math.min(0.12, (settings.pageCount / 2) * 0.004));
    const fov = 32;
    const tanV = Math.tan((fov * Math.PI) / 360);
    const tanH = tanV * THUMB_ASPECT;
    const azimuth = (-30 * Math.PI) / 180;
    const elevation = (17 * Math.PI) / 180;
    const dir: [number, number, number] = [
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation)
    ];
    const right: [number, number, number] = [dir[2], 0, -dir[0]];
    const rightLen = Math.hypot(right[0], right[2]) || 1;
    right[0] /= rightLen;
    right[2] /= rightLen;
    const up: [number, number, number] = [
      right[2] * dir[1],
      right[2] * -dir[0] - right[0] * -dir[2],
      -right[0] * dir[1]
    ];
    let dist = 1.2;
    for (const x of [-halfW, halfW]) {
      for (const y of [-halfH, halfH]) {
        for (const z of [-halfT, halfT]) {
          const toward = x * dir[0] + y * dir[1] + z * dir[2];
          const horiz = Math.abs(x * right[0] + y * right[1] + z * right[2]);
          const vert = Math.abs(x * up[0] + y * up[1] + z * up[2]);
          dist = Math.max(dist, horiz / tanH + toward, vert / tanV + toward);
        }
      }
    }
    dist *= 1.06;
    const camera = new THREE.PerspectiveCamera(fov, THUMB_ASPECT, 0.1, 200);
    camera.position.set(dir[0] * dist, dir[1] * dist, dir[2] * dist);
    camera.lookAt(0, 0, 0);

    try {
      return drawFrame(gl, scene, camera, 1.05);
    } finally {
      scene.remove(book.root);
      book.dispose();
      key.shadow.map?.dispose();
      ambient.dispose();
      key.dispose();
      fill.dispose();
      rim.dispose();
    }
  });
}
