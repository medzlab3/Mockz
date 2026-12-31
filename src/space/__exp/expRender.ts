// ─────────────────────────────────────────────────────────────
//  EXPÉRIENCE TEMPORAIRE — rendu des cartes de contrôle d'une scène
//  (à supprimer après l'essai : aucun branchement produit)
// ─────────────────────────────────────────────────────────────
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoomModel } from '../scene/SceneBuilder';
import { AMBIENCE } from '../scene/ambience';
import { ensureImagesLoaded } from '../scene/textures';
import { resolveVenue, sanitizeVenue } from '../geometry/room';
import { getViewPreset, ViewKind } from '../geometry/views';
import { autoFillRun, fitRunsToVenue, makePanelVisual } from '../geometry/panels';
import { DEMO_VENUE, buildDemoVisuals } from '../demo';
import { createFurnitureItem } from '../furniture';
import type { FurnitureItem, Panel, PanelRun, WallId } from '../types';

const UPLOAD_BASE = 'http://127.0.0.1:8765/save';

async function uploadBlob(name: string, blob: Blob): Promise<void> {
  const buf = await blob.arrayBuffer();
  const res = await fetch(`${UPLOAD_BASE}?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: buf
  });
  if (!res.ok) throw new Error(`upload ${name}: ${res.status}`);
}

function canvasBlob(renderer: THREE.WebGLRenderer): Promise<Blob> {
  return new Promise((resolve, reject) => {
    renderer.domElement.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png');
  });
}

// ── Scène : démo Mockz + aménagement ─────────────────────────
export function buildScene(furniture: FurnitureItem[], runs: PanelRun[], venue: any, assetData: Record<string, string>) {
  return { furniture, runs, venue, assetData };
}

export function makeDemoScene(): { venue: any; runs: PanelRun[]; furniture: FurnitureItem[]; assetData: Record<string, string> } {
  const files = buildDemoVisuals();
  const assetData: Record<string, string> = {};
  const ids = files.map((f, i) => {
    const id = `exp-demo-${i}`;
    assetData[id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f.svg);
    return id;
  });

  const venue = sanitizeVenue({
    ...DEMO_VENUE,
    area: 54,
    aspect: 1.5,
    wallHeight: 3.4,
    floor: 'oak',
    walls: 'white',
    doors: DEMO_VENUE.doors.map((d) => ({ ...d }))
  });
  const rv = resolveVenue(venue);
  const walls: WallId[] = ['n', 's', 'w', 'e'];
  let k = 0;
  const rawRuns = walls.map((w) => {
    const auto = autoFillRun(rv, w, {
      targetWidth: 1.3,
      height: 2.6,
      margin: 0.1,
      pillar: true,
      pillarWidth: 0.08,
      gap: 0.015
    });
    return {
      ...auto,
      panels: auto.panels.map((p, idx) => {
        const innerId = ids[k % ids.length];
        k++;
        const withInner: Panel = { ...p, visual: makePanelVisual(innerId) };
        if ((w === 'w' || w === 'e' || w === 'n') && idx % 2 === 0) {
          const outerId = ids[(k + 1) % ids.length];
          return { ...withInner, outerVisual: makePanelVisual(outerId) };
        }
        return withInner;
      })
    };
  });
  const runs = fitRunsToVenue(rawRuns, rv);

  const P = (kind: any, id: string, x: number, z: number, rotation: number, patch: Record<string, unknown> = {}): FurnitureItem =>
    ({ ...createFurnitureItem(kind, id, x, z, rotation), ...patch }) as FurnitureItem;

  const furniture: FurnitureItem[] = [
    // Tapis d'entrée
    P('carpet', 'f-carpet', 0.1, -0.35, 0, { width: 2.2, depth: 1.7, height: 0.012 }),
    // Bar à gauche (faces +x)
    P('barCounter', 'f-bar', -3.55, -0.7, Math.PI / 2, { width: 2.5, depth: 0.62, height: 1.05 }),
    P('stool', 'f-stool1', -2.95, -1.75, Math.PI / 2),
    P('stool', 'f-stool2', -2.95, -0.85, Math.PI / 2),
    P('stool', 'f-stool3', -2.95, 0.05, Math.PI / 2),
    // Tables hautes à droite
    P('highTable', 'f-htable1', 2.1, -1.35, 0.2),
    P('stool', 'f-stool4', 1.55, -1.75, 0),
    P('stool', 'f-stool5', 2.65, -0.95, 0),
    // Coin salon à droite
    P('sofa', 'f-sofa', 3.98, 0.55, -Math.PI / 2, { width: 2.1 }),
    P('lowTable', 'f-lowtable', 3.15, 0.55, 0),
    // Végétal aux angles
    P('bananaTree', 'f-plant1', -3.95, -2.55, 0.4),
    P('ficus', 'f-plant2', 3.95, -2.55, -0.3),
    P('oliveTree', 'f-plant3', 4.0, 2.45, 0.2),
    // Figurants (tous à distance de la caméra, aucun dans l'axe)
    P('figure', 'p-host', 3.15, 2.4, -2.4, { variant: 'host' }),
    P('figure', 'p-waiter', -2.35, -0.75, -Math.PI / 2, { variant: 'waiter' }),
    P('figure', 'p-man', 1.4, -2.15, 0.2, { variant: 'man' }),
    P('figure', 'p-woman', 2.95, 1.55, -2.2, { variant: 'woman' }),
    P('figure', 'p-guest', -0.95, -0.55, 0.5, { variant: 'man', color: '#3b3f8c' })
  ];

  return { venue, runs, furniture, assetData };
}

function makeLights(scene: THREE.Scene) {
  const hemi = new THREE.HemisphereLight(0xfff6e8, 0x6b5a44, AMBIENCE.studio.hemi);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff1dc, AMBIENCE.studio.key);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 3;
  scene.add(key);
  scene.add(key.target);
  const fill = new THREE.DirectionalLight(0xdfe8ff, AMBIENCE.studio.fill);
  scene.add(fill);
  return { hemi, key, fill };
}

export interface RenderMapsOptions {
  view?: ViewKind;
  width?: number;
  height?: number;
  fov?: number;
  prefix?: string;
  ambience?: 'studio' | 'gallery' | 'night' | 'day';
  camera?: { position: [number, number, number]; target: [number, number, number] };
  /** Ne pas refaire le beauty (déjà rendu) */
  skipBeauty?: boolean;
}

export async function renderMaps(opts: RenderMapsOptions = {}) {
  const view = opts.view ?? 'entrance';
  const width = opts.width ?? 1536;
  const height = opts.height ?? 1024;
  const fov = opts.fov ?? 52;
  const prefix = opts.prefix ?? view;
  const amb = AMBIENCE[opts.ambience ?? 'studio'];

  const { venue, runs, furniture, assetData } = makeDemoScene();
  await ensureImagesLoaded(assetData);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = amb.exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = amb.env;
  pmrem.dispose();

  const { hemi, key, fill } = makeLights(scene);
  hemi.intensity = amb.hemi;
  key.intensity = amb.key;
  fill.intensity = amb.fill;
  scene.background = new THREE.Color(amb.background);

  const model = new RoomModel();
  scene.add(model.root);
  model.build(venue, {
    runs,
    selectedPanelId: null,
    selectedEntityId: null,
    selectedEntityIds: [],
    assetData,
    showPanelNumbers: false,
    furniture,
    freePanels: [],
    annexes: [],
    activeSpaceId: null,
    zones: [],
    safety: []
  });
  model.setEditorOverlaysVisible(false);

  const rv = resolveVenue(venue);

  // Plafond d'essai (hors Mockz) : ferme la pièce pour un rendu intérieur crédible.
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(rv.width + 0.4, rv.depth + 0.4),
    new THREE.MeshStandardMaterial({ color: 0xf1eee8, roughness: 0.95, metalness: 0, side: THREE.DoubleSide })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, rv.wallHeight, 0);
  ceiling.receiveShadow = true;
  ceiling.userData.__ceiling = true;
  scene.add(ceiling);
  const maxDim = model.maxDim;
  key.position.set(maxDim * 0.95 + 2.5, maxDim * 2.1 + 5.5, maxDim * 1.1 + 2.6);
  key.target.position.set(0, 0, 0);
  const shadowExtent = Math.max(4, maxDim * 1.2);
  const sc = key.shadow.camera as THREE.OrthographicCamera;
  sc.left = -shadowExtent;
  sc.right = shadowExtent;
  sc.top = shadowExtent;
  sc.bottom = -shadowExtent;
  sc.near = 0.1;
  sc.far = maxDim * 7 + 10;
  sc.updateProjectionMatrix();
  fill.position.set(-maxDim * 0.85, maxDim * 0.95, -maxDim * 0.9);

  const aspect = width / height;
  const camera = new THREE.PerspectiveCamera(fov, aspect, 0.08, Math.max(300, maxDim * 14));
  const preset = opts.camera ?? getViewPreset(rv, view, aspect, fov);
  camera.position.set(...preset.position);
  camera.lookAt(...preset.target);
  camera.updateMatrixWorld(true);
  model.root.updateMatrixWorld(true);

  const meta: any = {
    view,
    fov,
    width,
    height,
    aspect,
    camera: { position: preset.position, target: preset.target },
    room: { shape: rv.shape, width: rv.width, depth: rv.depth, wallHeight: rv.wallHeight, area: rv.area ?? venue.area, floor: venue.floor, walls: venue.walls },
    runs: runs.map((r) => ({ wall: r.wall, panels: r.panels.length, height: r.height, material: r.panels[0]?.material, pillar: r.pillar })),
    furniture: furniture.map((f) => ({ id: f.id, kind: f.kind, x: f.x, z: f.z, rotation: f.rotation, width: f.width, depth: f.depth, height: f.height, color: f.color, variant: (f as any).variant ?? undefined, brandText: (f as any).brandText ?? undefined })),
    ambience: opts.ambience ?? 'studio',
    panelPlan: runs.map((r) => ({ wall: r.wall, n: r.panels.length })),
    dims: Object.fromEntries(furniture.map((f) => [f.id, { w: f.width, d: f.depth, h: f.height }]))
  };

  // ── 1. Beauty ───────────────────────────────────────────────
  model.updateTextPairVisibility(camera);
  renderer.render(scene, camera);
  if (!opts.skipBeauty) await uploadBlob(`${prefix}-beauty.png`, await canvasBlob(renderer));

  // ── 2. Profondeur linéaire normalisée (blanc = proche) ──────
  {
    const corners: THREE.Vector3[] = [];
    for (const sx of [-1, 1])
      for (const sy of [0, 1])
        for (const sz of [-1, 1])
          corners.push(new THREE.Vector3((sx * rv.width) / 2, sy * rv.wallHeight, (sz * rv.depth) / 2));
    let far = 0;
    let near = Infinity;
    for (const c of corners) {
      const d = c.distanceTo(camera.position);
      far = Math.max(far, d);
      near = Math.min(near, d);
    }
    far = Math.max(far * 1.05, 4);
    near = Math.max(0.4, near * 0.7);
    const depthMat = new THREE.ShaderMaterial({
      uniforms: { uNear: { value: near }, uFar: { value: far } },
      vertexShader:
        'varying float vD; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader:
        'uniform float uNear; uniform float uFar; varying float vD; void main() { float d = clamp((vD - uNear) / (uFar - uNear), 0.0, 1.0); gl_FragColor = vec4(vec3(1.0 - d), 1.0); }'
    });
    scene.background = new THREE.Color(0x000000);
    scene.overrideMaterial = depthMat;
    renderer.render(scene, camera);
    await uploadBlob(`${prefix}-depth.png`, await canvasBlob(renderer));
    scene.overrideMaterial = null;
    depthMat.dispose();
    scene.background = new THREE.Color(amb.background);
  }

  // ── 3. Normales ─────────────────────────────────────────────
  {
    const normalMat = new THREE.MeshNormalMaterial();
    scene.background = new THREE.Color(0x8080ff);
    scene.overrideMaterial = normalMat;
    renderer.render(scene, camera);
    await uploadBlob(`${prefix}-normal.png`, await canvasBlob(renderer));
    scene.overrideMaterial = null;
    normalMat.dispose();
    scene.background = new THREE.Color(amb.background);
  }

  // ── 4. Clay (maquette blanche éclairée) ─────────────────────
  {
    const clayMat = new THREE.MeshStandardMaterial({ color: 0xdad6cd, roughness: 0.88, metalness: 0.0 });
    scene.overrideMaterial = clayMat;
    renderer.render(scene, camera);
    await uploadBlob(`${prefix}-clay.png`, await canvasBlob(renderer));
    scene.overrideMaterial = null;
    clayMat.dispose();
  }

  // ── 5. Calque « graphics » alpha (visuels de panneaux) ──────
  {
    const graphicMeshes = new Set<THREE.Object3D>();
    model.root.traverse((o) => {
      const m = o as THREE.Mesh;
      const anyM = m as any;
      if (anyM.isMesh && anyM.userData?.face && anyM.material?.map) graphicMeshes.add(m);
    });
    const savedVis: Array<{ o: THREE.Object3D; v: boolean }> = [];
    model.root.traverse((o) => {
      savedVis.push({ o, v: o.visible });
    });
    // Cacher tout sauf la chaîne d'ancêtres des meshes graphiques
    const keep = new Set<THREE.Object3D>();
    graphicMeshes.forEach((m) => {
      let cur: THREE.Object3D | null = m;
      while (cur) {
        keep.add(cur);
        cur = cur.parent;
      }
    });
    savedVis.forEach(({ o }) => {
      if (!keep.has(o)) o.visible = false;
    });
    ceiling.visible = false;
    const prevBg = scene.background;
    scene.background = null;
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    await uploadBlob(`${prefix}-graphics.png`, await canvasBlob(renderer));
    renderer.setClearColor(0x000000, 1);
    scene.background = prevBg;
    savedVis.forEach(({ o, v }) => {
      o.visible = v;
    });
    ceiling.visible = true;
    meta.graphicsCount = graphicMeshes.size;
  }

  // ── 6. Brief JSON ───────────────────────────────────────────
  const brief = {
    version: 1,
    source: 'Mockz Espace — démo + aménagement (expérience)',
    view: meta.view,
    camera: { eye: meta.camera.position, target: meta.camera.target, verticalFov: meta.fov, aspect: '3:2' },
    room: meta.room,
    panels: meta.runs,
    furniture: meta.furniture,
    people: furniture.filter((f) => f.kind === 'figure').length,
    lighting: { ambience: meta.ambience, emissive: furniture.filter((f) => f.kind === 'sign' || f.kind === 'neon').map((f) => f.kind) },
    style: {
      mode: 'fidele',
      render: 'photographie interieure ultra realiste',
      venue: 'hall d exposition professionnel, stand de marque',
      crowd: 'moderee',
      light: 'eclairage de hall + eclairage d appoint chaud du stand',
      lens: '24 mm, profondeur de champ naturelle'
    }
  };
  await uploadBlob(`${prefix}-brief.json`, new Blob([JSON.stringify(brief, null, 2)], { type: 'application/json' }));

  renderer.dispose();
  envTex.dispose();
  return meta;
}

// Exposé pour l'appel depuis la page (import dynamique Vite)
(window as any).__mockzExp = { renderMaps, makeDemoScene };
