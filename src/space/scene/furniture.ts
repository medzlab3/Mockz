// ─────────────────────────────────────────────────────────────
//  Construction procédurale des éléments (mobilier, paillote,
//  vélo, babyfoot, figurants). Aucun modèle externe, zéro asset.
// ─────────────────────────────────────────────────────────────

import { accentColorFor, primaryColorFor } from '../partColors';
import { isLightKind, lightHaloOpacity, lightPower, normalizeLightIntensity } from '../lightingOptions';
import * as THREE from 'three';
import { FurnitureItem, FigureVariant } from '../types';
import { getSvgExtrusion } from './svgOpenwork';
import { isRoleFigureVariant, pillarFaceBrands } from '../furniture';
import { buildCatalogFurniture, buildRoleFigure, CatalogCtx } from './catalog';
import { makeInstanced, InstanceTransform } from './instancing';
import { decodeSvgDataUrl } from '../utils/svg';
import {
  getCubeBrandTexture,
  getPanelFrontTexture,
  getLogoSignTexture
} from './textures';
import { getExtrudedTextAssets } from './extrudedText';

export interface SceneBuildHelpers {
  geo: <T extends THREE.BufferGeometry>(g: T) => T;
  mat: <T extends THREE.Material>(m: T) => T;
  assetData?: Record<string, string>;
  /** Enregistre deux faces d'un texte 3D pour n'afficher que la bonne selon la caméra. */
  registerTextPair?: (front: THREE.Object3D, back: THREE.Object3D | null) => void;
}

function safeColor(value: string, fallback = '#b08a5a'): THREE.Color {
  try {
    const c = new THREE.Color(value);
    if (Number.isFinite(c.r) && Number.isFinite(c.g) && Number.isFinite(c.b)) return c;
  } catch {
    /* ignore */
  }
  return new THREE.Color(fallback);
}

export function buildFurniture(item: FurnitureItem, helpers: SceneBuildHelpers): THREE.Group {
  const root = new THREE.Group();
  root.position.set(item.x, 0, item.z);
  root.rotation.y = item.lookAt
    ? Math.atan2(item.lookAt.x - item.x, item.lookAt.z - item.z)
    : item.rotation;
  root.userData.entity = { type: 'furniture', id: item.id };

  const content = new THREE.Group();
  root.add(content);

  const matCache = new Map<string, THREE.Material>();
  const getMat = (
    color: string,
    opts: {
      rough?: number;
      metal?: number;
      transparent?: boolean;
      opacity?: number;
      physical?: boolean;
    } = {}
  ): THREE.Material => {
    const key = `${color}|${opts.rough ?? 0.65}|${opts.metal ?? 0.08}|${opts.transparent ? 1 : 0}|${
      opts.opacity ?? 1
    }|${opts.physical ? 1 : 0}`;
    const cached = matCache.get(key);
    if (cached) return cached;
    let m: THREE.Material;
    if (opts.physical) {
      m = new THREE.MeshPhysicalMaterial({
        color: safeColor(color, '#dff2ff'),
        roughness: opts.rough ?? 0.06,
        metalness: opts.metal ?? 0,
        transparent: true,
        opacity: opts.opacity ?? 0.22,
        depthWrite: false
      });
    } else {
      m = new THREE.MeshStandardMaterial({
        color: safeColor(color),
        roughness: opts.rough ?? 0.65,
        metalness: opts.metal ?? 0.08,
        transparent: opts.transparent ?? false,
        opacity: opts.opacity ?? 1
      });
    }
    helpers.mat(m);
    matCache.set(key, m);
    return m;
  };

  const add = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    castShadow = true
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(helpers.geo(geo), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    ry = 0
  ) => add(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, 0, ry, 0);
  const cyl = (
    parent: THREE.Object3D,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    seg = 16,
    rx = 0
  ) => add(parent, new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, rx, 0, 0);
  const rod = (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    r: number,
    mat: THREE.Material,
    seg = 8
  ) => {
    const dir = b.clone().sub(a);
    const len = Math.max(0.001, dir.length());
    const mesh = new THREE.Mesh(helpers.geo(new THREE.CylinderGeometry(r, r, len, seg)), mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  /** Deux plans texte/image (recto/verso lisibles) devant un support déjà construit. */
  const addFabricImage = (
    parent: THREE.Object3D,
    assetId: string | null | undefined,
    w: number,
    h: number,
    y: number,
    baseColor: string,
    zBase = 0,
    verso = true,
    readableBack = false
  ): void => {
    if (!assetId) return;
    const tex = getPanelFrontTexture({
      assetId,
      panelWidth: w,
      panelHeight: h,
      fit: 'contain',
      alphaMode: 'substrate',
      baseColor
    });
    if (!tex) return;
    const mat = helpers.mat(
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0.02 })
    );
    const geo = helpers.geo(new THREE.PlaneGeometry(w, h));
    const front = new THREE.Mesh(geo, mat);
    front.position.set(0, y, zBase + 0.014);
    front.castShadow = true;
    front.receiveShadow = true;
    parent.add(front);
    if (!verso) return;
    // Double face lisible : la texture du verso est retournée horizontalement
    // pour que le visuel se lise dans le bon sens de l'autre côté.
    let backMat = mat;
    if (readableBack) {
      const backTex = tex.clone();
      backTex.wrapS = THREE.RepeatWrapping;
      backTex.repeat.x = -1;
      backTex.offset.x = 1;
      backTex.needsUpdate = true;
      backMat = helpers.mat(
        new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.72, metalness: 0.02 })
      );
    }
    const back = new THREE.Mesh(geo, backMat);
    back.position.set(0, y, zBase - 0.014);
    back.rotation.y = Math.PI;
    back.castShadow = true;
    back.receiveShadow = true;
    parent.add(back);
  };

  /**
   * Lettrage lumineux 3D : lettres réellement extrudées, recto et verso
   * distincts (le verso pivoté de 180° reste lisible, jamais en miroir).
   */
  const addLuminousText = (
    parent: THREE.Object3D,
    text: string | undefined,
    color: string,
    w: number,
    h: number,
    y: number,
    z = 0,
    verso = true,
    anchorBottom = false
  ): void => {
    const raw = (text ?? '').trim();
    if (!raw) return;
    const assets = getExtrudedTextAssets(raw, {
      width: w,
      height: h,
      color,
      luminous: true
    });
    if (!assets) return;
    const bb = assets.geometry.boundingBox;
    const realHeight = bb ? bb.max.y - bb.min.y : h;
    const centerY = anchorBottom ? realHeight / 2 + 0.012 : y;
    const gap = 0.008;
    const offset = gap + assets.depth / 2;
    const front = new THREE.Mesh(assets.geometry, assets.material);
    front.position.set(0, centerY, z + offset);
    front.castShadow = true;
    front.receiveShadow = true;
    parent.add(front);
    if (!verso) {
      // Recto seul : pas de lettrage retourné, mais le volume extrudé reste
      // visible de dos, comme un logo 3D réel que l'on voit depuis l'arrière.
      return;
    }
    const back = new THREE.Mesh(assets.geometry, assets.material);
    back.position.set(0, centerY, z - offset);
    back.rotation.y = Math.PI;
    back.castShadow = true;
    back.receiveShadow = true;
    parent.add(back);
    helpers.registerTextPair?.(front, back);
  };

  const main = getMat(primaryColorFor(item), {
    rough: item.kind === 'paillote' ? 0.96 : 0.62,
    metal: item.kind === 'bike' ? 0.38 : 0.08
  });
  const acc = getMat(accentColorFor(item), { rough: 0.55, metal: 0.12 });
  const dark = getMat('#1b1814', { rough: 0.72, metal: 0.18 });
  const metal = getMat('#bdb7aa', { rough: 0.32, metal: 0.78 });
  const skin = getMat('#5d3a24', { rough: 0.78, metal: 0 });
  const cream = getMat('#f2ede2', { rough: 0.7, metal: 0.02 });

  const catalogCtx = (): CatalogCtx => ({
    item,
    content,
    helpers,
    getMat,
    add,
    box,
    cyl,
    rod,
    main,
    acc,
    dark,
    metal,
    skin,
    cream
  });

  switch (item.kind) {
    case 'cube': {
      const w = Math.max(0.1, item.width);
      const h = Math.max(0.1, item.height);
      const d = Math.max(0.1, item.depth);
      const mode = item.brandMode ?? 'none';
      const makeBrandMat = (aspect: number): THREE.Material | null => {
        if (mode === 'none') return null;
        const tex = getCubeBrandTexture({
          mode: mode === 'letter' ? 'letter' : 'logo',
          text: item.brandText,
          assetId: item.brandAssetId,
          baseColor: item.color,
          color: item.accent,
          aspect
        });
        if (!tex) return null;
        return helpers.mat(
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.05 })
        );
      };
      const zMat = makeBrandMat(w / h) ?? main;
      const xMat = makeBrandMat(d / h) ?? main;
      const yMat = makeBrandMat(w / d) ?? main;
      const branded = mode !== 'none' && (zMat !== main || xMat !== main || yMat !== main);
      // Cube : le même marquage est dupliqué sur les 6 faces
      const faceMesh = new THREE.Mesh(
        helpers.geo(new THREE.BoxGeometry(w, h, d)),
        [xMat, xMat, yMat, yMat, zMat, zMat]
      );
      faceMesh.position.y = h / 2;
      faceMesh.castShadow = true;
      faceMesh.receiveShadow = true;
      content.add(faceMesh);
      if (!branded) {
        // Finitions locales : socle et couronnement couleur accent
        box(content, w * 0.92, 0.04, d * 0.92, 0, 0.02, 0, acc);
        box(content, w * 0.9, 0.018, d * 0.9, 0, h - 0.009, 0, acc);
      }
      break;
    }

    case 'pillar': {
      const w = Math.max(0.1, item.width);
      const h = Math.max(0.1, item.height);
      const d = Math.max(0.1, item.depth);
      const faces = pillarFaceBrands(item);
      const makeSideMat = (
        face: (typeof faces)[number],
        aspect: number
      ): THREE.Material | null => {
        if (face.mode === 'none') return null;
        const tex = getCubeBrandTexture({
          mode: face.mode === 'letter' ? 'letter' : 'logo',
          text: face.text,
          assetId: face.assetId,
          baseColor: item.color,
          color: item.accent,
          aspect
        });
        if (!tex) return null;
        return helpers.mat(
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.58, metalness: 0.05 })
        );
      };
      // Faces latérales seulement : Droite (+X), Gauche (−X), Avant (+Z), Arrière (−Z).
      // Le dessus (+Y) et le dessous (−Y) restent dans la couleur principale définie,
      // sans bandeau ni socle accent qui recouvrirait ces faces.
      const rightMat = makeSideMat(faces[1], d / h) ?? main;
      const leftMat = makeSideMat(faces[3], d / h) ?? main;
      const frontMat = makeSideMat(faces[0], w / h) ?? main;
      const backMat = makeSideMat(faces[2], w / h) ?? main;
      const faceMesh = new THREE.Mesh(
        helpers.geo(new THREE.BoxGeometry(w, h, d)),
        [rightMat, leftMat, main, main, frontMat, backMat]
      );
      faceMesh.position.y = h / 2;
      faceMesh.castShadow = true;
      faceMesh.receiveShadow = true;
      content.add(faceMesh);
      break;
    }

    case 'shelf': {
      const w = 1.2;
      const h = 1.8;
      const d = 0.4;
      const levels = Math.max(2, Math.min(6, Math.round(item.levels ?? 4)));
      // Montants + fond
      box(content, 0.05, h, d, -w / 2 + 0.025, h / 2, 0, main);
      box(content, 0.05, h, d, w / 2 - 0.025, h / 2, 0, main);
      box(content, w, 0.035, d, 0, h - 0.0175, 0, main);
      box(content, w, h, 0.02, 0, h / 2, -d / 2 + 0.01, acc);
      box(content, w - 0.04, 0.06, d - 0.04, 0, 0.03, 0, dark);
      // Niveaux
      for (let i = 1; i <= levels; i += 1) {
        const y = 0.09 + ((h - 0.16) * (i - 1)) / Math.max(1, levels - 1);
        box(content, w - 0.07, 0.035, d - 0.05, 0, y, 0.01, main);
      }
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'counter': {
      if (item.counterShape === 'curve') {
        const cw = Math.max(1.0, item.width);
        const ch = Math.max(0.6, item.height);
        const cd = Math.max(0.3, item.depth);
        const bodyH = ch - 0.05;
        const segments = 12;
        const arc = Math.min(Math.PI, 1.9);
        const radius = cw / arc;
        const zShift = radius * 0.62;
        for (let i = 0; i < segments; i += 1) {
          const a = -arc / 2 + (arc * (i + 0.5)) / segments;
          const x = Math.sin(a) * radius;
          const z = Math.cos(a) * radius - zShift;
          const ry = a;
          box(content, (cw / segments) * 1.08, bodyH - 0.06, cd * 0.9, x, 0.06 + (bodyH - 0.06) / 2, z, main, ry);
          box(content, (cw / segments) * 1.12, 0.05, cd * 1.02, x, ch - 0.025, z, acc, ry);
          box(content, (cw / segments) * 1.08, 0.06, cd * 0.14, x, 0.03, z, dark, ry);
        }
        break;
      }
      const w = 1.6;
      const h = 0.95;
      const d = 0.6;
      box(content, w, h - 0.04, d, 0, (h - 0.04) / 2, 0, main);
      box(content, w + 0.05, 0.045, d + 0.05, 0, h - 0.0225, 0, acc);
      box(content, w - 0.1, 0.08, d - 0.08, 0, 0.04, 0, dark);
      // Rainure décorative face avant
      box(content, w - 0.18, 0.022, 0.02, 0, h * 0.55, d / 2 + 0.005, acc);
      box(content, w - 0.18, 0.022, 0.02, 0, h * 0.36, d / 2 + 0.005, acc);
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'vitrine': {
      const w = 1.0;
      const h = 1.6;
      const d = 0.5;
      const baseH = 0.5;
      const glassMat = getMat('#dff2ff', { rough: 0.06, metal: 0, transparent: true, opacity: 0.22, physical: true });
      box(content, w - 0.1, 0.08, d - 0.1, 0, 0.04, 0, dark);
      box(content, w, baseH - 0.04, d, 0, 0.04 + (baseH - 0.04) / 2, 0, main);
      box(content, w + 0.02, 0.05, d + 0.02, 0, baseH + 0.025, 0, acc);
      // Caisson vitré
      const glassBottom = baseH + 0.05;
      const glassH = h - glassBottom - 0.05;
      add(
        content,
        new THREE.BoxGeometry(w - 0.08, glassH, d - 0.08),
        glassMat,
        0,
        glassBottom + glassH / 2,
        0,
        0,
        0,
        0,
        false
      );
      // Arêtes + étagères intérieures
      const post = 0.03;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box(
            content,
            post,
            glassH,
            post,
            sx * (w / 2 - 0.05),
            glassBottom + glassH / 2,
            sz * (d / 2 - 0.05),
            acc
          );
        }
      }
      box(content, w - 0.1, 0.025, d - 0.12, 0, glassBottom + glassH * 0.36, 0, acc);
      box(content, w - 0.1, 0.025, d - 0.12, 0, glassBottom + glassH * 0.68, 0, acc);
      box(content, w + 0.03, 0.05, d + 0.03, 0, h - 0.025, 0, acc);
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'paillote': {
      const shape = item.pailloteShape ?? 'round';
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.8, item.depth);
      const h = Math.max(1.2, item.height);
      const baseH = Math.max(0.06, Math.min(0.14, h * 0.045));
      const roofH = Math.max(0.6, Math.min(1.5, h * 0.4));
      const postH = Math.max(0.6, h - baseH - roofH);
      const roofBaseY = baseH + postH - 0.02;
      const margin = Math.max(0.12, Math.min(w, d) * 0.07);
      const postR = Math.max(0.04, Math.min(0.075, Math.min(w, d) * 0.024));

      // Socle
      box(content, w - 0.04, baseH, d - 0.04, 0, baseH / 2, 0, acc);

      // Poteaux : 4 coins + 2 poteaux intermédiaires sur les longs côtés d'un rectangle
      const postXs = [-w / 2 + margin, w / 2 - margin];
      if (shape === 'rect' && w / d > 1.35) postXs.splice(1, 0, 0);
      for (const x of postXs) {
        for (const sz of [-1, 1]) {
          cyl(content, postR * 0.8, postR, postH, x, baseH + postH / 2, sz * (d / 2 - margin), acc, 10);
        }
      }
      // Ceinture haute (poutres périphériques)
      const beamY = baseH + postH - 0.05;
      box(content, w - margin * 2, 0.08, 0.08, 0, beamY, -(d / 2 - margin), acc);
      box(content, w - margin * 2, 0.08, 0.08, 0, beamY, d / 2 - margin, acc);
      box(content, 0.08, 0.08, d - margin * 2, -(w / 2 - margin), beamY, 0, acc);
      box(content, 0.08, 0.08, d - margin * 2, w / 2 - margin, beamY, 0, acc);

      const roofMat = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: safeColor(item.color, '#c9a35a'),
          roughness: 0.97,
          metalness: 0,
          flatShading: true
        })
      );

      if (shape === 'round') {
        // Toit de paille conique facetté + frange + faîtière
        const roofR = Math.max(w, d) * 0.7;
        add(content, new THREE.ConeGeometry(roofR, roofH, 18), roofMat, 0, roofBaseY + roofH / 2, 0);
        add(
          content,
          new THREE.CylinderGeometry(roofR * 0.985, roofR * 0.985, 0.16, 28, 1, true),
          roofMat,
          0,
          roofBaseY - 0.02,
          0
        );
        add(content, new THREE.SphereGeometry(0.075, 10, 8), acc, 0, roofBaseY + roofH, 0);
      } else {
        // Toit pyramidal / en croupe : pyramide 4 pans étirée aux dimensions du kiosque
        const roofGeo = new THREE.ConeGeometry(1, roofH, 4, 1);
        roofGeo.rotateY(Math.PI / 4);
        const roofMesh = new THREE.Mesh(helpers.geo(roofGeo), roofMat);
        roofMesh.position.set(0, roofBaseY + roofH / 2, 0);
        const halfSpanX = (w / 2) * 1.13;
        const halfSpanZ = (d / 2) * 1.13;
        roofMesh.scale.set(halfSpanX / Math.SQRT1_2, 1, halfSpanZ / Math.SQRT1_2);
        roofMesh.castShadow = true;
        roofMesh.receiveShadow = true;
        content.add(roofMesh);
        // Bords de toiture (avant/arrière + côtés)
        const eave = 0.055;
        box(content, w * 1.02, eave, eave, 0, roofBaseY, -d * 0.49, acc);
        box(content, w * 1.02, eave, eave, 0, roofBaseY, d * 0.49, acc);
        box(content, eave, eave, d * 1.02, -w * 0.49, roofBaseY, 0, acc);
        box(content, eave, eave, d * 1.02, w * 0.49, roofBaseY, 0, acc);
        add(content, new THREE.SphereGeometry(0.075, 10, 8), acc, 0, roofBaseY + roofH, 0);
      }

      // Petit comptoir intérieur sur la face arrière
      const counterW = Math.min(w * 0.62, 1.8);
      const counterD = Math.min(0.45, d * 0.2);
      const counterH = Math.min(0.85, h * 0.32);
      const counterZ = -(d / 2 - margin - counterD / 2 - 0.04);
      box(content, counterW, counterH, counterD, 0, baseH + counterH / 2, counterZ, acc);
      box(
        content,
        counterW + 0.1,
        0.05,
        counterD + 0.08,
        0,
        baseH + counterH + 0.025,
        counterZ,
        main
      );
      break;
    }

    case 'bike': {
      const w = 1.75;
      const d = 0.55;
      const h = 1.05;
      const r = h * 0.31;
      const base = w * 0.63;
      const rear = new THREE.Vector3(-base / 2, r, 0);
      const front = new THREE.Vector3(base / 2, r, 0);
      // Roues
      for (const c of [rear, front]) {
        add(content, new THREE.TorusGeometry(r, r * 0.11, 10, 28), dark, c.x, c.y, 0);
        add(content, new THREE.TorusGeometry(r * 0.78, r * 0.035, 8, 24), metal, c.x, c.y, 0);
        // Rayons stylisés
        add(content, new THREE.BoxGeometry(r * 1.5, 0.012, 0.012), metal, c.x, c.y, 0, 0, 0, Math.PI / 3);
        add(content, new THREE.BoxGeometry(r * 1.5, 0.012, 0.012), metal, c.x, c.y, 0, 0, 0, -Math.PI / 3);
        add(content, new THREE.CylinderGeometry(0.035, 0.035, 0.07, 10), dark, c.x, c.y, 0, Math.PI / 2, 0, 0);
      }
      const bb = new THREE.Vector3(-base * 0.1, r * 1.02, 0);
      const seatTop = new THREE.Vector3(-base * 0.2, h * 0.86, 0);
      const headTop = new THREE.Vector3(base * 0.32, h * 0.9, 0);
      const headBottom = new THREE.Vector3(base * 0.37, r * 1.45, 0);
      rod(content, rear, bb, 0.022, main);
      rod(content, bb, seatTop, 0.022, main);
      rod(content, seatTop, headTop, 0.022, main);
      rod(content, bb, headBottom, 0.024, main);
      rod(content, headTop, headBottom, 0.024, main);
      rod(content, rear, seatTop, 0.017, main);
      rod(content, headBottom, front, 0.02, main);
      // Guidon
      const hb = new THREE.Vector3(headTop.x, h * 0.97, 0);
      rod(content, headTop, hb, 0.02, metal);
      rod(content, new THREE.Vector3(hb.x, hb.y, -d * 0.38), new THREE.Vector3(hb.x, hb.y, d * 0.38), 0.019, metal);
      rod(content, new THREE.Vector3(hb.x, hb.y, -d * 0.44), new THREE.Vector3(hb.x, hb.y, -d * 0.3), 0.028, dark);
      rod(content, new THREE.Vector3(hb.x, hb.y, d * 0.3), new THREE.Vector3(hb.x, hb.y, d * 0.44), 0.028, dark);
      // Selle + pédalier
      box(content, 0.26, 0.045, 0.13, seatTop.x - 0.02, seatTop.y + 0.04, 0, dark);
      rod(content, seatTop, new THREE.Vector3(seatTop.x - 0.02, seatTop.y + 0.04, 0), 0.016, metal);
      add(content, new THREE.CylinderGeometry(0.075, 0.075, 0.02, 16), metal, bb.x, bb.y, 0, 0, 0, Math.PI / 2);
      box(content, 0.12, 0.02, 0.06, bb.x + 0.11, bb.y, 0.09, dark);
      // Béquille
      rod(content, new THREE.Vector3(rear.x + 0.05, r * 0.9, 0), new THREE.Vector3(rear.x + 0.02, 0, 0.12), 0.015, metal);
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'swing': {
      const w = 2.2;
      const d = 1.3;
      const h = 2.2;
      const beamY = h - 0.12;
      // Poutre supérieure
      add(
        content,
        new THREE.CylinderGeometry(0.06, 0.06, w + 0.16, 12),
        main,
        0,
        beamY,
        0,
        0,
        0,
        Math.PI / 2
      );
      // Portiques en A à chaque extrémité
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - 0.14);
        for (const sz of [-1, 1]) {
          rod(
            content,
            new THREE.Vector3(x, beamY, 0),
            new THREE.Vector3(x, 0.02, sz * (d / 2)),
            0.05,
            main,
            10
          );
          add(content, new THREE.SphereGeometry(0.06, 10, 8), main, x, beamY, 0);
        }
        // Entretoise basse entre les deux pieds
        rod(
          content,
          new THREE.Vector3(x, 0.4, -d * 0.27),
          new THREE.Vector3(x, 0.4, d * 0.27),
          0.032,
          acc,
          8
        );
        // Chaperon de poutre
        add(content, new THREE.SphereGeometry(0.075, 10, 8), acc, sx * (w / 2 + 0.06), beamY, 0);
      }
      const seatY = 0.58;
      const seatW = w * 0.56;
      const seatD = 0.48;
      // Chaînes / cordes au-dessus du banc
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          rod(
            content,
            new THREE.Vector3(sx * seatW * 0.42, beamY - 0.02, 0),
            new THREE.Vector3(sx * seatW * 0.42, seatY + 0.02, sz * seatD * 0.38),
            0.016,
            metal,
            6
          );
        }
      }
      // Banc 2 places
      box(content, seatW, 0.055, seatD, 0, seatY, 0, main);
      const cw = (seatW - 0.1) / 2;
      for (const sx of [-1, 1]) {
        box(content, cw, 0.06, seatD - 0.08, sx * (cw / 2 + 0.015), seatY + 0.055, 0.01, acc);
      }
      // Dossier incliné
      const back = new THREE.Group();
      back.position.set(0, seatY + 0.02, -seatD / 2 + 0.02);
      back.rotation.x = -0.14;
      content.add(back);
      box(back, seatW, 0.44, 0.05, 0, 0.22, 0, main);
      for (const sx of [-1, 1]) {
        box(back, cw - 0.04, 0.34, 0.045, sx * (cw / 2 + 0.015), 0.22, 0.04, acc);
      }
      // Accoudoirs latéraux + séparateur central (2 places)
      for (const sx of [-1, 1]) {
        rod(
          content,
          new THREE.Vector3(sx * (seatW / 2 + 0.025), seatY + 0.3, -seatD / 2 + 0.04),
          new THREE.Vector3(sx * (seatW / 2 + 0.025), seatY + 0.3, seatD / 2 - 0.02),
          0.028,
          main,
          8
        );
        rod(
          content,
          new THREE.Vector3(sx * (seatW / 2 + 0.025), seatY, seatD / 2 - 0.03),
          new THREE.Vector3(sx * (seatW / 2 + 0.025), seatY + 0.3, seatD / 2 - 0.02),
          0.022,
          main,
          8
        );
      }
      box(content, 0.05, 0.05, seatD - 0.08, 0, seatY + 0.3, 0, main);
      box(content, 0.045, 0.3, 0.045, 0, seatY + 0.15, 0, acc);
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'carpet': {
      const w = Math.max(0.1, item.width);
      const d = Math.max(0.1, item.depth);
      const h = Math.max(0.005, item.height);
      if (item.carpetShape === 'round') {
        const r = Math.max(0.1, Math.min(w, d) / 2);
        const matMesh = add(content, new THREE.CylinderGeometry(r, r, h, 56), main, 0, h / 2, 0);
        matMesh.castShadow = false;
        matMesh.receiveShadow = true;
        const border = Math.max(0.03, Math.min(0.14, r * 0.1));
        add(
          content,
          new THREE.TorusGeometry(Math.max(0.05, r - border), 0.012, 8, 72),
          acc,
          0,
          h + 0.004,
          0,
          Math.PI / 2,
          0,
          0,
          false
        );
        add(
          content,
          new THREE.TorusGeometry(Math.max(0.04, r * 0.62), 0.008, 8, 64),
          acc,
          0,
          h + 0.003,
          0,
          Math.PI / 2,
          0,
          0,
          false
        );
        break;
      }
      const matMesh = new THREE.Mesh(
        helpers.geo(new THREE.BoxGeometry(w, h, d)),
        main
      );
      matMesh.position.y = h / 2;
      matMesh.castShadow = false;
      matMesh.receiveShadow = true;
      content.add(matMesh);
      const border = Math.max(0.025, Math.min(0.12, Math.min(w, d) * 0.08));
      const stripH = 0.004;
      const stripY = h + stripH / 2;
      const strip = (sw: number, sd: number, x: number, z: number) => {
        const mesh = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(sw, stripH, sd)), acc);
        mesh.position.set(x, stripY, z);
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        content.add(mesh);
      };
      // Cadre périphérique
      strip(w, border, 0, d / 2 - border / 2);
      strip(w, border, 0, -d / 2 + border / 2);
      strip(border, Math.max(0.02, d - border * 2), w / 2 - border / 2, 0);
      strip(border, Math.max(0.02, d - border * 2), -w / 2 + border / 2, 0);
      // Deux filets intérieurs dans la longueur
      if (d > 1.2) {
        const inner = border * 0.28;
        strip(w - border * 5, inner, 0, d / 2 - border * 2.4);
        strip(w - border * 5, inner, 0, -d / 2 + border * 2.4);
      }
      // Visuel imprimé (tapis imprimable) : image à plat dans la bordure
      if (item.decorAssetId) {
        const tex = getPanelFrontTexture({
          assetId: item.decorAssetId,
          panelWidth: Math.max(0.1, w - border * 2.4),
          panelHeight: Math.max(0.1, d - border * 2.4),
          fit: 'cover',
          alphaMode: 'substrate',
          baseColor: item.color
        });
        if (tex) {
          const visMat = helpers.mat(
            new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.02 })
          );
          const vis = new THREE.Mesh(
            helpers.geo(new THREE.PlaneGeometry(Math.max(0.1, w - border * 2.4), Math.max(0.1, d - border * 2.4))),
            visMat
          );
          vis.rotation.x = -Math.PI / 2;
          vis.position.set(0, h + 0.007, 0);
          vis.receiveShadow = true;
          content.add(vis);
        }
      }
      // Franges aux deux extrémités
      const fringeCount = Math.max(6, Math.min(26, Math.round(w / 0.09)));
      const fringeLen = Math.min(0.08, d * 0.05);
      const fw = w / (fringeCount * 2);
      for (let i = 0; i < fringeCount; i += 1) {
        const x = -w / 2 + (i + 0.5) * (w / fringeCount);
        for (const sz of [-1, 1]) {
          const mesh = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(fw, 0.003, fringeLen)), acc);
          mesh.position.set(x, 0.004, sz * (d / 2 + fringeLen / 2));
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          content.add(mesh);
        }
      }
      break;
    }

    case 'stanchion': {
      const w = Math.max(0.6, item.width);
      const h = Math.max(0.3, item.height);
      const count = Math.max(2, Math.min(8, Math.round(item.posts ?? 4)));
      const baseR = Math.max(0.1, Math.min(0.2, item.depth * 0.45));
      const halfSpan = Math.max(0.1, w / 2 - Math.min(baseR * 0.7, w * 0.2));
      const xs: number[] = [];
      for (let i = 0; i < count; i += 1) {
        const t = count === 1 ? 0.5 : i / (count - 1);
        xs.push(-halfSpan + t * halfSpan * 2);
      }
      for (const x of xs) {
        // Socle plein + embase
        cyl(content, baseR, baseR * 1.08, 0.035, x, 0.0175, 0, main, 24);
        cyl(content, baseR * 0.52, baseR * 0.7, 0.025, x, 0.045, 0, acc, 18);
        // Mât
        cyl(content, 0.024, 0.028, h - 0.14, x, (h - 0.14) / 2 + 0.05, 0, main, 16);
        // Bague décorative
        cyl(content, 0.036, 0.036, 0.045, x, h * 0.58, 0, acc, 16);
        // Pommeau
        add(content, new THREE.SphereGeometry(0.058, 14, 12), main, x, h - 0.035, 0);
        add(content, new THREE.SphereGeometry(0.02, 8, 8), acc, x, h + 0.015, 0);
      }
      // Corde rouge entre chaque paire de piliers (chaînette tombante)
      for (let i = 0; i < xs.length - 1; i += 1) {
        const a = new THREE.Vector3(xs[i], h - 0.1, 0);
        const b = new THREE.Vector3(xs[i + 1], h - 0.1, 0);
        const span = Math.abs(xs[i + 1] - xs[i]);
        const sag = Math.max(0.1, Math.min(0.28, span * 0.11));
        const mid = new THREE.Vector3((a.x + b.x) / 2, h - 0.1 - sag, 0);
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        add(content, new THREE.TubeGeometry(curve, 20, 0.024, 8, false), acc);
        // Petits crochets de fixation
        for (const p of [a, b]) {
          add(content, new THREE.SphereGeometry(0.034, 10, 8), acc, p.x, p.y, 0);
        }
      }
      break;
    }

    case 'foosball': {
      const w = 1.5;
      const d = 0.82;
      const h = 0.9;
      const legH = 0.44;
      const cabH = 0.36;
      const cabY = legH + cabH / 2;
      const topY = legH + cabH;
      // Pieds
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box(content, 0.075, legH, 0.075, sx * (w / 2 - 0.1), legH / 2, sz * (d / 2 - 0.09), dark);
        }
      }
      box(content, w, cabH, d, 0, cabY, 0, main);
      box(content, w - 0.14, 0.016, d - 0.16, 0, topY + 0.008, 0, acc);
      // Bandeaux couleur terrain sur les bords
      box(content, w - 0.03, 0.02, 0.05, 0, topY + 0.01, d / 2 - 0.025, acc);
      box(content, w - 0.03, 0.02, 0.05, 0, topY + 0.01, -d / 2 + 0.025, acc);
      // Barres + poignées + joueurs
      const rodX = [-0.45, -0.15, 0.15, 0.45];
      const playerZ = [-0.2, 0, 0.2];
      rodX.forEach((x, ri) => {
        add(content, new THREE.CylinderGeometry(0.014, 0.014, d + 0.24, 8), metal, x, topY + 0.06, 0, Math.PI / 2, 0, 0);
        // Poignée côté droit (z+)
        add(content, new THREE.CylinderGeometry(0.036, 0.036, 0.15, 10), dark, x, topY + 0.06, d / 2 + 0.16, Math.PI / 2, 0, 0);
        add(content, new THREE.CylinderGeometry(0.03, 0.03, 0.1, 10), dark, x, topY + 0.06, -(d / 2 + 0.15), Math.PI / 2, 0, 0);
        playerZ.forEach((z, pi) => {
          const pm = (ri + pi) % 2 === 0 ? cream : acc;
          box(content, 0.04, 0.11, 0.04, x, topY + 0.055, z, pm);
        });
      });
      content.scale.set(item.width / w, item.height / h, item.depth / d);
      break;
    }

    case 'figure': {
      const variant = item.variant ?? 'woman';
      if (variant === 'group4' || variant === 'group5' || variant === 'group6') {
        const n = variant === 'group4' ? 4 : variant === 'group5' ? 5 : 6;
        const roster: FigureVariant[] = ['man', 'woman', 'host', 'waiter', 'man', 'woman'];
        const spacing = item.width / (n + 0.35);
        for (let i = 0; i < n; i += 1) {
          const g = new THREE.Group();
          g.position.set(-item.width / 2 + spacing * (i + 0.62), 0, i % 2 === 0 ? -0.04 : 0.04);
          content.add(g);
          buildRoleFigure(
            {
              ...catalogCtx(),
              content: g,
              item: { ...item, variant: roster[i % roster.length], height: 1.72 + (i % 3) * 0.03 }
            },
            roster[i % roster.length]
          );
        }
        break;
      }
      if (variant === 'wheelchairCompanion') {
        const gw = new THREE.Group();
        gw.position.set(-0.36, 0, 0);
        content.add(gw);
        buildRoleFigure({ ...catalogCtx(), content: gw, item: { ...item, variant: 'wheelchair' } }, 'wheelchair');
        const ga = new THREE.Group();
        ga.position.set(0.42, 0, 0.05);
        content.add(ga);
        buildRoleFigure({ ...catalogCtx(), content: ga, item: { ...item, variant: 'host' } }, 'host');
        break;
      }
      if (item.figurePose === 'sit') {
        box(content, 0.46, 0.42, 0.44, 0, 0.21, -0.02, dark);
        content.scale.y = 0.78;
      }
      if (isRoleFigureVariant(variant)) {
        buildRoleFigure(catalogCtx(), variant);
        break;
      }
      // Hauteur du modèle canonique pour chaque silhouette (m).
      const canonH = variant === 'child' ? 1.06 : variant === 'teen' ? 1.45 : 1.75;
      // Socle
      cyl(content, 0.21, 0.24, 0.05, 0, 0.025, 0, dark, 20);
      if (variant === 'man') {
        // Boubou long
        cyl(content, 0.19, 0.27, 1.22, 0, 0.05 + 0.61, 0, main, 20);
        add(content, new THREE.TorusGeometry(0.15, 0.018, 8, 24), acc, 0, 1.29, 0, Math.PI / 2, 0, 0);
        box(content, 0.08, 1.02, 0.02, 0, 0.69, 0.225, acc);
        add(content, new THREE.SphereGeometry(0.19, 14, 10), main, 0, 1.33, 0).scale.set(1.22, 0.55, 0.86);
        // Bras
        for (const sx of [-1, 1]) {
          rod(content, new THREE.Vector3(sx * 0.21, 1.32, 0), new THREE.Vector3(sx * 0.27, 0.82, 0.04), 0.067, main, 10);
          add(content, new THREE.SphereGeometry(0.05, 10, 8), skin, sx * 0.275, 0.79, 0.045);
        }
        cyl(content, 0.055, 0.06, 0.08, 0, 1.39, 0, skin, 10);
        add(content, new THREE.SphereGeometry(0.105, 14, 12), skin, 0, 1.5, 0);
        cyl(content, 0.113, 0.122, 0.09, 0, 1.6, 0, acc, 16);
        add(content, new THREE.SphereGeometry(0.085, 10, 8), acc, 0, 1.655, 0).scale.set(1, 0.55, 1);
      } else if (variant === 'child') {
        // Enfant : proportions réelles — jambes courtes, short, tee-shirt,
        // tête nettement plus grande par rapport au corps, bras courts.
        const bottom = 0.05; // dessus du socle
        // Jambes (peau) et sandales
        for (const sx of [-1, 1]) {
          cyl(content, 0.043, 0.05, 0.26, sx * 0.072, bottom + 0.15, 0, skin, 10);
          box(content, 0.1, 0.055, 0.17, sx * 0.072, 0.03, 0.02, dark);
        }
        // Short
        cyl(content, 0.11, 0.128, 0.17, 0, bottom + 0.35, 0, acc, 16);
        // Tee-shirt
        cyl(content, 0.1, 0.138, 0.32, 0, bottom + 0.55, 0, main, 16);
        box(content, 0.1, 0.075, 0.012, 0, bottom + 0.58, 0.115, acc);
        // Bras courts + mains
        for (const sx of [-1, 1]) {
          rod(
            content,
            new THREE.Vector3(sx * 0.118, bottom + 0.67, 0),
            new THREE.Vector3(sx * 0.165, bottom + 0.44, 0.03),
            0.036,
            skin,
            10
          );
          add(content, new THREE.SphereGeometry(0.032, 10, 8), skin, sx * 0.17, bottom + 0.42, 0.035);
        }
        // Cou, tête, cheveux et couette
        cyl(content, 0.04, 0.045, 0.05, 0, bottom + 0.735, 0, skin, 10);
        add(content, new THREE.SphereGeometry(0.1, 16, 12), skin, 0, bottom + 0.845, 0);
        add(content, new THREE.SphereGeometry(0.104, 16, 10), dark, 0, bottom + 0.885, -0.012).scale.set(1, 0.72, 1);
        add(content, new THREE.SphereGeometry(0.045, 8, 8), dark, 0.088, bottom + 0.8, 0);
        add(content, new THREE.SphereGeometry(0.04, 8, 8), dark, -0.03, bottom + 0.97, -0.01);
      } else if (variant === 'teen') {
        // Ado : silhouette fine — jean, tee-shirt, casquette
        const bottom = 0.05;
        cyl(content, 0.1, 0.115, 0.74, 0, bottom + 0.37, 0, acc, 16);
        cyl(content, 0.108, 0.128, 0.42, 0, bottom + 0.93, 0, main, 16);
        for (const sx of [-1, 1]) {
          rod(
            content,
            new THREE.Vector3(sx * 0.135, bottom + 1.08, 0),
            new THREE.Vector3(sx * 0.185, bottom + 0.74, 0.035),
            0.042,
            main,
            10
          );
          add(content, new THREE.SphereGeometry(0.04, 10, 8), skin, sx * 0.19, bottom + 0.71, 0.04);
        }
        cyl(content, 0.05, 0.056, 0.07, 0, bottom + 1.16, 0, skin, 10);
        add(content, new THREE.SphereGeometry(0.098, 14, 12), skin, 0, bottom + 1.28, 0);
        // Casquette : calotte + visière
        add(content, new THREE.SphereGeometry(0.106, 16, 10), main, 0, bottom + 1.335, 0).scale.set(1, 0.55, 1);
        box(content, 0.16, 0.018, 0.12, 0, bottom + 1.31, 0.125, main);
      } else {
        // Femme : pagne long + foulard
        cyl(content, 0.16, 0.27, 0.78, 0, 0.05 + 0.39, 0, main, 20);
        add(content, new THREE.TorusGeometry(0.235, 0.019, 8, 26), acc, 0, 0.3, 0, Math.PI / 2, 0, 0);
        add(content, new THREE.TorusGeometry(0.198, 0.019, 8, 26), acc, 0, 0.56, 0, Math.PI / 2, 0, 0);
        cyl(content, 0.155, 0.17, 0.44, 0, 0.05 + 0.78 + 0.22, 0, main, 18);
        add(content, new THREE.TorusGeometry(0.168, 0.02, 8, 24), acc, 0, 0.86, 0, Math.PI / 2, 0, 0);
        // Étoffe en bandoulière
        rod(content, new THREE.Vector3(-0.14, 1.28, 0.15), new THREE.Vector3(0.16, 0.88, 0.155), 0.03, acc, 8);
        add(content, new THREE.SphereGeometry(0.17, 14, 10), main, 0, 1.3, 0).scale.set(1.3, 0.58, 0.88);
        for (const sx of [-1, 1]) {
          rod(content, new THREE.Vector3(sx * 0.2, 1.29, 0), new THREE.Vector3(sx * 0.255, 0.81, 0.05), 0.052, main, 10);
          add(content, new THREE.SphereGeometry(0.045, 10, 8), skin, sx * 0.262, 0.78, 0.055);
        }
        cyl(content, 0.054, 0.06, 0.08, 0, 1.38, 0, skin, 10);
        add(content, new THREE.SphereGeometry(0.105, 14, 12), skin, 0, 1.5, 0);
        // Foulard / pagne de tête
        cyl(content, 0.112, 0.128, 0.115, 0, 1.585, 0, acc, 16);
        add(content, new THREE.SphereGeometry(0.095, 12, 10), acc, 0, 1.645, 0).scale.set(1, 0.7, 1);
        add(content, new THREE.SphereGeometry(0.045, 8, 8), acc, 0.09, 1.64, 0.04);
      }
      content.scale.multiply(
        new THREE.Vector3(item.width / 0.55, item.height / canonH, item.depth / 0.5)
      );
      break;
    }

    case 'flowerpot': {
      const style = item.decorStyle ?? 'round';
      const w = Math.max(0.2, item.width);
      const d = Math.max(0.2, item.depth);
      const h = Math.max(0.3, item.height);
      const leafBase = item.partColors?.leaves ?? '#3f7d46';
      const leafMat = getMat(leafBase, { rough: 0.86, metal: 0 });
      const leafLight = getMat(item.partColors?.leaves ? leafBase : '#5da35a', { rough: 0.84, metal: 0 });
      const flowerMat = acc;
      const soil = dark;
      const potH =
        style === 'long'
          ? Math.min(0.46, Math.max(0.18, h * 0.42))
          : Math.min(0.55, Math.max(0.22, h * 0.38));
      const plantH = Math.max(0.14, h - potH);
      const addShrub = (x: number, z: number, scale: number) => {
        const cy = potH + plantH * 0.46;
        add(
          content,
          new THREE.SphereGeometry(Math.min(0.2, plantH * 0.42, scale), 10, 8),
          leafMat,
          x,
          cy,
          z
        ).scale.set(1, 1.1, 1);
        add(
          content,
          new THREE.SphereGeometry(Math.min(0.13, plantH * 0.3, scale), 8, 6),
          leafLight,
          x + scale * 0.45,
          cy - plantH * 0.12,
          z + scale * 0.25
        );
        add(
          content,
          new THREE.SphereGeometry(Math.min(0.075, plantH * 0.16, scale * 0.5), 8, 6),
          flowerMat,
          x - scale * 0.38,
          cy + plantH * 0.2,
          z - scale * 0.22
        );
        add(
          content,
          new THREE.SphereGeometry(Math.min(0.06, plantH * 0.13, scale * 0.42), 8, 6),
          flowerMat,
          x + scale * 0.15,
          cy + plantH * 0.34,
          z - scale * 0.3
        );
      };

      if (style === 'long') {
        box(content, w * 0.96, potH, d * 0.9, 0, potH / 2, 0, main);
        box(content, w * 0.99, 0.05, d * 0.94, 0, potH - 0.025, 0, acc);
        box(content, w * 0.9, 0.02, d * 0.82, 0, potH + 0.005, 0, soil);
        const count = Math.max(2, Math.min(10, Math.round(w / 0.3)));
        for (let i = 0; i < count; i += 1) {
          const t = count === 1 ? 0.5 : i / (count - 1);
          const x = -w * 0.36 + t * w * 0.72;
          addShrub(x, ((i % 3) - 1) * d * 0.13, Math.max(0.11, Math.min(0.18, d * 0.3)));
        }
      } else if (style === 'square') {
        const side = Math.min(w, d);
        box(content, side * 0.86, potH, side * 0.86, 0, potH / 2, 0, main);
        box(content, side * 0.94, 0.055, side * 0.94, 0, potH - 0.027, 0, acc);
        box(content, side * 0.78, 0.02, side * 0.78, 0, potH + 0.005, 0, soil);
        addShrub(0, 0, Math.min(0.2, side * 0.3, plantH * 0.45));
        addShrub(side * 0.2, -side * 0.12, Math.min(0.15, side * 0.22, plantH * 0.35));
      } else {
        const r = Math.min(w, d) * 0.5;
        cyl(content, r * 0.72, r * 0.9, potH, 0, potH / 2, 0, main, 20);
        add(content, new THREE.TorusGeometry(r * 0.88, 0.028, 8, 24), acc, 0, potH - 0.02, 0, Math.PI / 2, 0, 0);
        cyl(content, r * 0.78, r * 0.78, 0.02, 0, potH + 0.005, 0, soil, 18);
        addShrub(0, 0, Math.min(0.21, r * 0.42, plantH * 0.48));
        addShrub(r * 0.22, r * 0.12, Math.min(0.14, r * 0.28, plantH * 0.34));
      }
      break;
    }

    case 'lamp': {
      const style = item.decorStyle ?? 'floor';
      const h = Math.max(0.4, item.height);
      const w = Math.max(0.15, item.width);
      const litMat = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: safeColor(item.accent, '#ffd66b'),
          emissive: safeColor(item.accent, '#ffd66b'),
          emissiveIntensity: 1.7,
          roughness: 0.32,
          metalness: 0.05
        })
      );
      const shadeMat = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: safeColor(item.color, '#2b241d'),
          roughness: 0.82,
          metalness: 0.05,
          side: THREE.DoubleSide
        })
      );
      if (style === 'spot') {
        // Projecteur sur pied : trépied + tête orientée vers le bas
        const hubY = h * 0.52;
        for (let i = 0; i < 3; i += 1) {
          const a = (i * Math.PI * 2) / 3;
          rod(
            content,
            new THREE.Vector3(0, hubY, 0),
            new THREE.Vector3(Math.sin(a) * w * 0.55, 0.02, Math.cos(a) * w * 0.55),
            0.018,
            main,
            8
          );
        }
        cyl(content, 0.02, 0.024, h * 0.22, 0, hubY + h * 0.11, 0, main, 10);
        const headY = h * 0.86;
        const head = new THREE.Group();
        head.position.set(0, headY, 0);
        head.rotation.x = 0.85;
        content.add(head);
        add(head, new THREE.CylinderGeometry(0.075, 0.11, 0.24, 14), main, 0, 0, 0);
        add(head, new THREE.CylinderGeometry(0.085, 0.085, 0.025, 14), litMat, 0, 0.12, 0);
        const light = new THREE.PointLight(new THREE.Color(item.accent), 7, Math.max(4, h * 2.5), 2);
        light.position.set(0, headY - 0.25, 0.35);
        content.add(light);
      } else {
        // Lampadaire : socle lourd, mât, abat-jour et ampoule émissive
        cyl(content, Math.min(0.21, w * 0.42), Math.min(0.24, w * 0.5), 0.045, 0, 0.0225, 0, main, 20);
        const poleH = h * 0.72;
        cyl(content, 0.02, 0.026, poleH, 0, 0.045 + poleH / 2, 0, main, 12);
        const shadeY = 0.045 + poleH + 0.1;
        add(
          content,
          new THREE.CylinderGeometry(0.13, 0.25, 0.28, 22, 1, true),
          shadeMat,
          0,
          shadeY,
          0
        );
        add(content, new THREE.SphereGeometry(0.065, 12, 10), litMat, 0, shadeY - 0.03, 0);
        add(content, new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), main, 0, shadeY + 0.15, 0);
        const light = new THREE.PointLight(new THREE.Color(item.accent), 6, Math.max(4, h * 2.2), 2);
        light.position.set(0, shadeY + 0.02, 0);
        content.add(light);
      }
      break;
    }

    case 'garland': {
      const style = item.decorStyle ?? 'lights';
      const span = Math.max(0.4, item.width);
      const sag = Math.max(0.05, item.depth);
      const topH = Math.max(0.4, item.height);
      const a = new THREE.Vector3(-span / 2, topH, 0);
      const b = new THREE.Vector3(span / 2, topH, 0);
      const ctrlY = Math.max(0.02, topH - 2 * sag);
      const curve = new THREE.QuadraticBezierCurve3(a, new THREE.Vector3(0, ctrlY, 0), b);

      const cableMat =
        style === 'foliage' ? getMat('#3f7d46', { rough: 0.86, metal: 0 }) : main;
      add(
        content,
        new THREE.TubeGeometry(curve, 32, style === 'foliage' ? 0.026 : 0.012, 6, false),
        cableMat
      );
      for (const p of [a, b]) {
        add(content, new THREE.SphereGeometry(0.045, 10, 8), acc, p.x, p.y, p.z);
      }

      if (style === 'flags') {
        const count = Math.max(3, Math.min(18, Math.round(span / 0.36)));
        const flagShape = new THREE.Shape();
        flagShape.moveTo(-0.085, 0);
        flagShape.lineTo(0.085, 0);
        flagShape.lineTo(0, -0.2);
        flagShape.closePath();
        const flagGeo = helpers.geo(new THREE.ShapeGeometry(flagShape));
        const matA = helpers.mat(
          new THREE.MeshStandardMaterial({
            color: safeColor(item.accent, '#ffc300'),
            roughness: 0.76,
            side: THREE.DoubleSide
          })
        );
        const matB = helpers.mat(
          new THREE.MeshStandardMaterial({
            color: safeColor('#f2ede2'),
            roughness: 0.76,
            side: THREE.DoubleSide
          })
        );
        for (let i = 0; i < count; i += 1) {
          const t = (i + 0.5) / count;
          const p = curve.getPoint(t);
          const mesh = new THREE.Mesh(flagGeo, i % 2 === 0 ? matA : matB);
          mesh.position.set(p.x, p.y - 0.01, 0.01);
          mesh.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
          mesh.castShadow = true;
          content.add(mesh);
        }
      } else if (style === 'foliage') {
        const count = Math.max(6, Math.min(52, Math.round(span / 0.17)));
        const leafGeo = helpers.geo(new THREE.IcosahedronGeometry(1, 0));
        const leafA = getMat('#3f7d46', { rough: 0.88, metal: 0 });
        const leafB = getMat('#5da35a', { rough: 0.86, metal: 0 });
        for (let i = 0; i < count; i += 1) {
          const t = (i + 0.5) / count;
          const p = curve.getPoint(t);
          const side = i % 2 === 0 ? 1 : -1;
          const mesh = new THREE.Mesh(leafGeo, i % 3 === 0 ? leafB : leafA);
          mesh.position.set(
            p.x + side * 0.035,
            p.y + (i % 3 === 0 ? 0.02 : -0.045),
            side * 0.035
          );
          mesh.rotation.set(0.4 * i, 0.8 * i, 0.2 * i);
          mesh.scale.set(0.085, 0.13, 0.07);
          mesh.castShadow = true;
          content.add(mesh);
          if (i % 6 === 2) {
            add(content, new THREE.SphereGeometry(0.048, 8, 6), acc, p.x - side * 0.04, p.y + 0.035, 0.02);
          }
        }
      } else {
        // Guirlande lumineuse : douilles + ampoules émissives le long de la chaînette
        const count = Math.max(4, Math.min(26, Math.round(span / 0.3)));
        const litMat = helpers.mat(
          new THREE.MeshStandardMaterial({
            color: safeColor(item.accent, '#ffc300'),
            emissive: safeColor(item.accent, '#ffc300'),
            emissiveIntensity: 1.8,
            roughness: 0.3
          })
        );
        for (let i = 0; i < count; i += 1) {
          const t = (i + 0.5) / count;
          const p = curve.getPoint(t);
          cyl(content, 0.02, 0.026, 0.055, p.x, p.y - 0.035, 0, dark, 8);
          add(content, new THREE.SphereGeometry(0.05, 10, 8), litMat, p.x, p.y - 0.095, 0);
        }
      }
      break;
    }

    case 'kakemono': {
      const w = Math.max(0.3, item.width);
      const d = Math.max(0.2, item.depth);
      const h = Math.max(0.8, item.height);
      const style = item.decorStyle ?? 'round';
      const fabricBottom =
        style === 'wall' ? 0.16 : style === 'rollup' ? 0.16 : style === 'xstand' ? 0.18 : 0.24;
      const fabricH = Math.max(0.25, h - fabricBottom - 0.06);
      const centerY = fabricBottom + fabricH / 2;
      if (style === 'wall') {
        // Toile murale : plaque fine sans pied, œillets de fixation
        box(content, w + 0.06, fabricH + 0.08, 0.05, 0, centerY, 0, acc);
        box(content, w, fabricH, 0.03, 0, centerY, 0.03, main);
        addFabricImage(content, item.decorAssetId, w, fabricH, centerY, item.color, 0.03, true, !!item.kakemonoDouble);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            add(
              content,
              new THREE.SphereGeometry(0.028, 10, 8),
              metal,
              sx * (w / 2 - 0.06),
              centerY + sy * (fabricH / 2 - 0.05),
              -0.035
            );
          }
        }
      } else if (style === 'rollup') {
        // Roll-up : base enrouleur alu, cassette haute, toile tendue
        box(content, w + 0.08, 0.09, Math.max(0.22, d * 0.5), 0, 0.045, 0, acc);
        box(content, Math.min(w + 0.3, 1.1), 0.03, Math.max(0.26, d * 0.55), 0, 0.015, 0, dark);
        box(content, w + 0.06, 0.065, 0.07, 0, h - 0.033, 0, acc);
        cyl(content, 0.02, 0.02, fabricH, 0, centerY, 0, metal, 10);
        box(content, w, fabricH, 0.016, 0, centerY, 0, main);
        addFabricImage(content, item.decorAssetId, w, fabricH, centerY, item.color, 0, true, !!item.kakemonoDouble);
      } else if (style === 'xstand') {
        // En X : croix arrière, œillets dans les coins, bâche tendue
        const zBack = -0.05;
        rod(
          content,
          new THREE.Vector3(-w * 0.42, 0.06, zBack),
          new THREE.Vector3(w * 0.42, h - 0.08, zBack),
          0.016,
          acc,
          8
        );
        rod(
          content,
          new THREE.Vector3(w * 0.42, 0.06, zBack),
          new THREE.Vector3(-w * 0.42, h - 0.08, zBack),
          0.016,
          acc,
          8
        );
        add(content, new THREE.SphereGeometry(0.03, 8, 6), acc, 0, h * 0.5, zBack);
        box(content, w, fabricH, 0.018, 0, centerY, 0, main);
        addFabricImage(content, item.decorAssetId, w, fabricH, centerY, item.color, 0, true, !!item.kakemonoDouble);
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            add(
              content,
              new THREE.TorusGeometry(0.028, 0.008, 8, 14),
              metal,
              sx * (w / 2 - 0.05),
              centerY + sy * (fabricH / 2 - 0.05),
              0.02
            );
          }
        }
      } else {
        // Sur pied (par défaut) : pieds croisés + mâts latéraux
        box(content, Math.min(w + 0.24, 1.4), 0.05, 0.07, 0, 0.025, 0, acc);
        for (const sx of [-1, 1]) {
          box(content, 0.07, 0.05, d, sx * w * 0.3, 0.025, 0, acc);
          cyl(content, 0.022, 0.026, h, sx * (w / 2 + 0.055), h / 2, 0, acc, 10);
        }
        // Barres haute et basse
        box(content, w + 0.16, 0.045, 0.045, 0, h - 0.025, 0, acc);
        box(content, w + 0.16, 0.045, 0.045, 0, fabricBottom - 0.025, 0, acc);
        // Toile (fond couleur principale) + visuel recto/verso
        box(content, w, fabricH, 0.022, 0, centerY, 0, main);
        addFabricImage(content, item.decorAssetId, w, fabricH, centerY, item.color, 0, true, !!item.kakemonoDouble);
      }
      break;
    }

    case 'banner': {
      const w = Math.max(0.4, item.width);
      const bh = Math.max(0.25, item.height);
      const elev = Math.max(0.15, item.depth);
      const centerY = elev + bh / 2;
      // Câble supérieur tendu entre deux points (avec flèche)
      const cableY = elev + bh + 0.42;
      const span = w + 0.5;
      const a = new THREE.Vector3(-span / 2, cableY, 0);
      const b = new THREE.Vector3(span / 2, cableY, 0);
      const cable = new THREE.QuadraticBezierCurve3(
        a,
        new THREE.Vector3(0, cableY - 0.32, 0),
        b
      );
      add(content, new THREE.TubeGeometry(cable, 24, 0.012, 6, false), acc);
      for (const p of [a, b]) {
        add(content, new THREE.SphereGeometry(0.045, 10, 8), acc, p.x, p.y, p.z);
      }
      // Cordons de suspension jusqu'aux coins hauts de la bannière
      for (const sx of [-1, 1]) {
        const anchor = cable.getPoint(sx < 0 ? 0.16 : 0.84);
        rod(
          content,
          new THREE.Vector3(sx * w * 0.46, elev + bh, 0),
          new THREE.Vector3(anchor.x, anchor.y, 0),
          0.011,
          metal,
          6
        );
      }
      // Barres + toile + visuel
      box(content, w + 0.08, 0.04, 0.04, 0, elev + bh, 0, acc);
      box(content, w + 0.08, 0.04, 0.04, 0, elev, 0, acc);
      box(content, w, bh, 0.022, 0, centerY, 0, main);
      addFabricImage(content, item.decorAssetId, w, bh, centerY, item.color);
      break;
    }

    case 'table': {
      const w = Math.max(0.5, item.width);
      const d = Math.max(0.5, item.depth);
      const h = Math.max(0.4, item.height);
      const shape = item.tableShape ?? 'rect';
      const tt = 0.045;
      if (shape === 'rect') {
        box(content, w, tt, d, 0, h - tt / 2, 0, main);
        const lx = w / 2 - 0.09;
        const lz = d / 2 - 0.09;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            box(content, 0.055, h - tt, 0.055, sx * lx, (h - tt) / 2, sz * lz, acc);
          }
        }
        // Traverse
        box(content, w - 0.24, 0.045, 0.04, 0, h - tt - 0.07, d / 2 - 0.09, acc);
        box(content, w - 0.24, 0.045, 0.04, 0, h - tt - 0.07, -(d / 2 - 0.09), acc);
      } else {
        const r = w / 2;
        const topMesh = add(content, new THREE.CylinderGeometry(r, r, tt, 40), main, 0, h - tt / 2, 0);
        if (shape === 'oval') topMesh.scale.z = d / w;
        const pedR = Math.min(w, d) * 0.075;
        cyl(content, pedR * 0.85, pedR, h - tt - 0.035, 0, (h - tt - 0.035) / 2 + 0.025, 0, acc, 18);
        const base = add(content, new THREE.CylinderGeometry(Math.min(w, d) * 0.29, Math.min(w, d) * 0.31, 0.035, 28), acc, 0, 0.0175, 0);
        if (shape === 'oval') base.scale.z = d / w;
      }
      const chairs = Math.max(0, Math.min(12, Math.round(item.chairs ?? 0)));
      if (chairs > 0) {
        const rx = w / 2 + 0.3;
        const rz = d / 2 + 0.3;
        for (let i = 0; i < chairs; i += 1) {
          const a = (i / chairs) * Math.PI * 2 + Math.PI / 2;
          const px = Math.cos(a) * rx;
          const pz = Math.sin(a) * rz;
          const chair = new THREE.Group();
          chair.position.set(px, 0, pz);
          chair.rotation.y = Math.atan2(-px, -pz);
          content.add(chair);
          const seatY = 0.46;
          box(chair, 0.42, 0.045, 0.42, 0, seatY, 0, acc);
          box(chair, 0.38, 0.025, 0.38, 0, seatY + 0.035, 0.01, main);
          box(chair, 0.42, 0.44, 0.045, 0, seatY + 0.045 + 0.22, -0.19, acc);
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              box(chair, 0.035, seatY, 0.035, sx * 0.17, seatY / 2, sz * 0.17, dark);
            }
          }
        }
      }
      break;
    }

    case 'buffet': {
      const w = Math.max(1, item.width);
      const d = Math.max(0.4, item.depth);
      const h = Math.max(0.6, item.height);
      // Nappe tombante, plateau, liseré et chemin de table
      box(content, w, h - 0.03, d, 0, (h - 0.03) / 2, 0, main);
      box(content, w + 0.05, 0.04, d + 0.05, 0, h - 0.02, 0, main);
      box(content, w + 0.02, 0.07, d + 0.02, 0, 0.06, 0, acc);
      box(content, w * 0.32, 0.014, d + 0.07, 0, h + 0.007, 0, acc);
      break;
    }

    case 'barrier': {
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.2, item.depth);
      const h = Math.max(0.45, item.height);
      const bottom = 0.1;
      const bh = Math.max(0.3, h - bottom - 0.05);
      const centerY = bottom + bh / 2;
      for (const sx of [-1, 1]) {
        box(content, 0.34, 0.04, d, sx * w * 0.32, 0.02, 0, acc);
        box(content, 0.05, h, 0.05, sx * w * 0.32, h / 2, 0, acc);
      }
      box(content, w + 0.06, 0.05, 0.055, 0, h - 0.025, 0, acc);
      box(content, w + 0.06, 0.05, 0.055, 0, bottom - 0.025, 0, acc);
      box(content, w, bh, 0.022, 0, centerY, 0, main);
      addFabricImage(content, item.decorAssetId, w, bh, centerY, item.color);
      break;
    }

    case 'sign': {
      const w = Math.max(0.6, item.width);
      const h = Math.max(0.7, item.height);
      const support = item.support !== false;
      const verso = item.verso !== false;
      const letterH = support
        ? Math.max(0.28, Math.min(h * 0.46, w * 0.3, 0.78))
        : Math.max(0.28, Math.min(h * 0.92, w * 0.34, 1.6));
      const letterY = h - letterH / 2 - 0.02;
      if (support) {
        const poleH = Math.max(0.02, h - letterH - 0.04);
        for (const sx of [-1, 1]) {
          const px = sx * w * 0.34;
          cyl(content, 0.16, 0.19, 0.04, px, 0.02, 0, acc, 18);
          box(content, 0.045, poleH, 0.045, px, poleH / 2, 0, acc);
        }
        box(content, w * 0.82, 0.04, 0.045, 0, poleH, 0, acc);
        addLuminousText(content, item.brandText, item.color, w, letterH, letterY, 0, verso);
      } else {
        // Sans support : uniquement les lettres 3D extrudées, posées au sol.
        addLuminousText(content, item.brandText, item.color, w, letterH, 0, 0, verso, true);
      }
      break;
    }

    case 'arche': {
      const w = Math.max(1.4, item.width);
      const d = Math.max(0.25, item.depth);
      const h = Math.max(2, item.height);
      const style = item.archeStyle ?? 'orientale';
      const topMode = item.archeTop ?? 'text';
      const colT = Math.min(0.3, Math.max(0.14, w * 0.085));
      const innerHalf = Math.max(0.25, w / 2 - colT);
      const rim = Math.max(0.1, colT * 0.68);
      const depthArch = Math.max(0.06, d * 0.55);
      const letterH = Math.max(0.24, Math.min(h * 0.13, 0.46));
      const topBand = topMode === 'none' ? 0.04 : letterH + 0.14;
      const archMax = Math.max(h * 0.5, h - topBand);

      const addColumns = (colH: number) => {
        for (const sx of [-1, 1]) {
          const x = sx * (w / 2 - colT / 2);
          box(content, colT * 1.4, 0.16, d * 0.95, x, 0.08, 0, acc);
          box(content, colT, Math.max(0.2, colH), d * 0.72, x, Math.max(0.2, colH) / 2, 0, main);
          box(content, colT * 1.22, 0.12, d * 0.84, x, colH + 0.06, 0, acc);
        }
      };
      const addBand = (points: Array<{ x: number; y: number }>, baseY = 0) => {
        const shape = new THREE.Shape();
        points.forEach((pt, i) => {
          if (i === 0) shape.moveTo(pt.x, pt.y);
          else shape.lineTo(pt.x, pt.y);
        });
        shape.closePath();
        const geo = helpers.geo(
          new THREE.ExtrudeGeometry(shape, {
            depth: depthArch,
            bevelEnabled: false,
            curveSegments: 8
          })
        );
        geo.translate(0, baseY, -depthArch / 2);
        const mesh = new THREE.Mesh(geo, main);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        content.add(mesh);
      };
      const quad = (
        p0: { x: number; y: number },
        p1: { x: number; y: number },
        p2: { x: number; y: number },
        steps = 12
      ): Array<{ x: number; y: number }> => {
        const out: Array<{ x: number; y: number }> = [];
        for (let i = 0; i <= steps; i += 1) {
          const t = i / steps;
          const u = 1 - t;
          out.push({
            x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
            y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
          });
        }
        return out;
      };

      let built = false;

      // SVG importé : formes découpées, extrudées et colorées comme dans Illustrator.
      if (style === 'svg') {
        const dataUrl =
          item.archeSvgAssetId && helpers.assetData
            ? helpers.assetData[item.archeSvgAssetId]
            : undefined;
        const isSvgData =
          !!dataUrl && (dataUrl.startsWith('data:image/svg') || /<svg[\s>]/i.test(dataUrl));
        if (dataUrl && isSvgData) {
          const svgText = decodeSvgDataUrl(dataUrl);
          if (svgText) {
            try {
              const extrusion = getSvgExtrusion(svgText);
              if (extrusion && extrusion.layers.length > 0) {
                const layers: Array<{
                  geo: THREE.ExtrudeGeometry;
                  mat: THREE.Material;
                }> = [];
                let minX = Infinity;
                let maxX = -Infinity;
                let minY = Infinity;
                let maxY = -Infinity;
                for (const layer of extrusion.layers) {
                  const geo = new THREE.ExtrudeGeometry(layer.shapes, {
                    depth: depthArch,
                    bevelEnabled: false,
                    curveSegments: 5
                  });
                  // Redresse le repère SVG (Y vers le bas) sans inverser les faces.
                  geo.rotateX(Math.PI);
                  geo.computeBoundingBox();
                  const bb = geo.boundingBox;
                  if (!bb) continue;
                  geo.translate(0, 0, -(bb.min.z + bb.max.z) / 2);
                  minX = Math.min(minX, bb.min.x);
                  maxX = Math.max(maxX, bb.max.x);
                  minY = Math.min(minY, bb.min.y);
                  maxY = Math.max(maxY, bb.max.y);
                  const mat = helpers.mat(
                    new THREE.MeshStandardMaterial({
                      color: safeColor(layer.color ?? item.color, item.color),
                      roughness: 0.5,
                      metalness: 0.12
                    })
                  );
                  layers.push({ geo, mat });
                }
                if (layers.length > 0 && Number.isFinite(minX) && Number.isFinite(minY)) {
                  const srcW = Math.max(0.001, maxX - minX);
                  const srcH = Math.max(0.001, maxY - minY);
                  const scale = Math.min((w * 0.96) / srcW, archMax / srcH);
                  const cx = (minX + maxX) / 2;
                  layers.forEach(({ geo, mat }) => {
                    geo.translate(-cx, -minY, 0);
                    geo.scale(scale, scale, 1);
                    geo.translate(0, 0.02, 0);
                    const mesh = new THREE.Mesh(helpers.geo(geo), mat);
                    mesh.castShadow = true;
                    mesh.receiveShadow = true;
                    content.add(mesh);
                  });
                  built = true;
                }
              }
            } catch {
              /* SVG invalide : repli sur une arche standard */
            }
          }
        }
      }

      if (!built && style === 'portique') {
        const beamH = Math.max(0.16, colT * 0.85);
        const colH = Math.max(h * 0.3, archMax - beamH);
        addColumns(colH);
        box(content, w, beamH, d * 0.55, 0, colH + beamH / 2, 0, main);
        box(content, w * 0.92, 0.06, d * 0.62, 0, colH + beamH + 0.02, 0, acc);
        built = true;
      } else if (!built && style === 'romane') {
        const outerR = innerHalf + rim;
        const colH = Math.max(h * 0.22, archMax - outerR);
        addColumns(colH);
        const pts: Array<{ x: number; y: number }> = [];
        const segs = 24;
        for (let i = 0; i <= segs; i += 1) {
          const a = Math.PI - (Math.PI * i) / segs;
          pts.push({ x: outerR * Math.cos(a), y: outerR * Math.sin(a) });
        }
        for (let i = 0; i <= segs; i += 1) {
          const a = (Math.PI * i) / segs;
          pts.push({ x: innerHalf * Math.cos(a), y: innerHalf * Math.sin(a) });
        }
        addBand(pts, colH);
        add(content, new THREE.SphereGeometry(colT * 0.32, 14, 10), acc, 0, colH + outerR + 0.02, 0);
        built = true;
      } else if (!built && style === 'gothique') {
        const colH = Math.max(h * 0.25, archMax - Math.min(archMax * 0.55, h * 0.52));
        const outerH = Math.max(0.35, archMax - colH);
        const innerH = Math.max(0.2, outerH - Math.max(0.14, rim * 1.2));
        const outerW = innerHalf + rim;
        addColumns(colH);
        const left = quad(
          { x: -outerW, y: 0 },
          { x: -outerW * 0.3, y: outerH * 0.82 },
          { x: 0, y: outerH }
        );
        const right = quad(
          { x: 0, y: outerH },
          { x: outerW * 0.3, y: outerH * 0.82 },
          { x: outerW, y: 0 }
        );
        const innerRight = quad(
          { x: innerHalf, y: 0 },
          { x: innerHalf * 0.28, y: innerH * 0.82 },
          { x: 0, y: innerH },
          10
        );
        const innerLeft = quad(
          { x: 0, y: innerH },
          { x: -innerHalf * 0.28, y: innerH * 0.82 },
          { x: -innerHalf, y: 0 },
          10
        );
        addBand(
          [...left, ...right.slice(1), ...innerRight.slice(1), ...innerLeft.slice(1)],
          colH
        );
        built = true;
      } else if (!built) {
        // Orientale : arche brisée en pointe, la référence historique.
        const colH = Math.max(
          h * 0.28,
          Math.min(h * 0.52, archMax - Math.max(0.55, h * 0.3))
        );
        const rise = Math.max(0.3, archMax - colH);
        const outerW = innerHalf + rim;
        const innerApex = Math.max(0.18, rise - Math.max(0.14, rim * 1.1));
        addColumns(colH);
        addBand(
          [
            { x: -outerW, y: 0 },
            { x: 0, y: rise },
            { x: outerW, y: 0 },
            { x: innerHalf, y: 0 },
            { x: 0, y: innerApex },
            { x: -innerHalf, y: 0 }
          ],
          colH
        );
        add(content, new THREE.SphereGeometry(colT * 0.36, 14, 10), acc, 0, archMax + colT * 0.1, 0);
      }

      const zTop = d * 0.42;
      if (topMode === 'text') {
        const txt = item.brandText ?? 'MARQUE';
        if (txt.trim()) {
          const letterY = h - letterH / 2 - 0.02;
          addLuminousText(
            content,
            txt,
            item.accent,
            w * 0.72,
            letterH,
            letterY,
            zTop,
            item.verso !== false
          );
        }
      } else if (topMode === 'logo' && item.decorAssetId) {
        const topY = h - letterH / 2 - 0.02;
        const lw = Math.min(w * 0.56, Math.max(0.8, letterH * 3.4));
        const lh = letterH * 1.05;
        box(content, lw * 1.04, lh * 1.08, 0.028, 0, topY, zTop, dark);
        addFabricImage(
          content,
          item.decorAssetId,
          lw * 0.92,
          lh * 0.9,
          topY,
          item.color,
          zTop,
          item.verso !== false
        );
      }
      break;
    }

    case 'star': {
      const w = Math.max(0.4, item.width);
      const h = Math.max(0.5, item.height);
      const depth = Math.max(0.06, Math.min(0.6, item.depth));
      const glowColor = safeColor(item.color, '#ffc300');
      const glow = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: glowColor,
          emissive: glowColor.clone(),
          emissiveIntensity: 1.05,
          roughness: 0.32,
          metalness: 0.16
        })
      );
      const support = item.support !== false;
      const baseR = Math.min(0.5, Math.max(0.16, w * 0.18));
      if (support) {
        cyl(content, baseR, baseR * 1.08, 0.04, 0, 0.02, 0, acc, 28);
      }

      const dataUrl =
        item.decorAssetId && helpers.assetData ? helpers.assetData[item.decorAssetId] : undefined;
      let placedGraphic = false;

      // SVG : découpe réelle des formes puis extrusion en volume lumineux.
      const isSvgData =
        !!dataUrl && (dataUrl.startsWith('data:image/svg') || /<svg[\s>]/i.test(dataUrl));
      if (dataUrl && isSvgData) {
        const svgText = decodeSvgDataUrl(dataUrl);
        if (svgText) {
          try {
            const extrusion = getSvgExtrusion(svgText);
            const shapes: THREE.Shape[] = extrusion
              ? extrusion.layers.flatMap((layer) => layer.shapes)
              : [];
            if (shapes.length > 0) {
              const geo = new THREE.ExtrudeGeometry(shapes, {
                depth,
                bevelEnabled: false,
                curveSegments: 5
              });
              // Redresse le repère SVG (Y vers le bas) sans retourner les faces.
              geo.rotateX(Math.PI);
              geo.computeBoundingBox();
              const bb = geo.boundingBox;
              if (bb) {
                const srcW = Math.max(0.001, bb.max.x - bb.min.x);
                const srcH = Math.max(0.001, bb.max.y - bb.min.y);
                const scale = Math.min((w * 0.92) / srcW, (h * 0.84) / srcH);
                geo.scale(scale, scale, 1);
                geo.computeBoundingBox();
                const b2 = geo.boundingBox;
                if (b2) {
                  geo.translate(
                    -(b2.min.x + b2.max.x) / 2,
                    -(b2.min.y + b2.max.y) / 2,
                    -(b2.min.z + b2.max.z) / 2
                  );
                }
                const graphicH = srcH * scale;
                const centerY = support ? Math.max(h / 2, h * 0.52) : graphicH / 2 + 0.012;
                const mesh = new THREE.Mesh(helpers.geo(geo), glow);
                mesh.position.set(0, centerY, 0);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                content.add(mesh);
                const graphicBottom = centerY - graphicH / 2;
                if (support && graphicBottom > 0.1) {
                  cyl(content, 0.035, 0.05, graphicBottom, 0, graphicBottom / 2, 0, acc, 12);
                }
                placedGraphic = true;
              }
            }
          } catch {
            /* SVG invalide : repli ci-dessous */
          }
        }
      }

      // Image PNG/JPG : plaque lumineuse avec le visuel sur les deux faces.
      if (!placedGraphic && dataUrl) {
        const plaqueH = Math.max(0.4, Math.min(h * 0.72, w / 1.4));
        const plaqueW = Math.max(0.5, Math.min(w, plaqueH * 2.2));
        const boxD = Math.max(0.06, depth * 0.7);
        const centerY = support
          ? Math.max(plaqueH / 2 + 0.06, h / 2)
          : (plaqueH + 0.08) / 2 + 0.008;
        box(content, plaqueW + 0.08, plaqueH + 0.08, boxD, 0, centerY, 0, glow);
        const tex = item.decorAssetId
          ? getLogoSignTexture(item.decorAssetId, '#17130c')
          : null;
        if (tex) {
          const mat = helpers.mat(
            new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
          );
          add(
            content,
            new THREE.PlaneGeometry(plaqueW, plaqueH),
            mat,
            0,
            centerY,
            boxD / 2 + 0.004,
            0,
            0,
            0,
            false
          );
          add(
            content,
            new THREE.PlaneGeometry(plaqueW, plaqueH),
            mat,
            0,
            centerY,
            -(boxD / 2 + 0.004),
            0,
            Math.PI,
            0,
            false
          );
        }
        const graphicBottom = centerY - plaqueH / 2;
        if (support && graphicBottom > 0.1) {
          cyl(content, 0.035, 0.05, graphicBottom, 0, graphicBottom / 2, 0, acc, 12);
        }
        placedGraphic = true;
      }

      // Sans visuel : cadre lumineux vide, prêt à recevoir un SVG.
      if (!placedGraphic) {
        const frameW = Math.max(0.6, w);
        const frameH = Math.max(0.6, h * 0.7);
        const t = 0.055;
        const centerY = support
          ? Math.max(frameH / 2 + 0.06, h / 2)
          : frameH / 2 + t / 2 + 0.008;
        box(content, frameW + t, t, 0.08, 0, centerY + frameH / 2, 0, glow);
        box(content, frameW + t, t, 0.08, 0, centerY - frameH / 2, 0, glow);
        box(content, t, frameH + t, 0.08, -frameW / 2, centerY, 0, glow);
        box(content, t, frameH + t, 0.08, frameW / 2, centerY, 0, glow);
        const graphicBottom = centerY - frameH / 2;
        if (support && graphicBottom > 0.1) {
          cyl(content, 0.035, 0.05, graphicBottom, 0, graphicBottom / 2, 0, acc, 12);
        }
      }
      break;
    }

    case 'plant': {
      const w = Math.max(0.3, item.width);
      const d = Math.max(0.3, item.depth);
      const h = Math.max(0.4, item.height);
      const r = Math.min(w, d) * 0.5;
      const potH = Math.min(0.5, Math.max(0.2, h * 0.3));
      const leaf = acc;
      const leafLight = getMat('#5da35a', { rough: 0.84, metal: 0 });
      const stemMat = getMat('#4a7a4b', { rough: 0.86, metal: 0 });
      // Pot haut, rebord et terre
      cyl(content, r * 0.8, r * 0.95, potH, 0, potH / 2, 0, main, 20);
      add(content, new THREE.TorusGeometry(r * 0.82, 0.024, 8, 26), main, 0, potH - 0.01, 0, Math.PI / 2, 0, 0);
      cyl(content, r * 0.76, r * 0.76, 0.02, 0, potH + 0.005, 0, dark, 18);
      // Tiges et grandes feuilles retombantes
      const stemTop = potH + (h - potH) * 0.72;
      const leafLen = Math.min(w, d) * 0.62;
      for (let i = 0; i < 5; i += 1) {
        const a = (i / 5) * Math.PI * 2 + 0.5;
        const ex = Math.cos(a) * r * 0.42;
        const ez = Math.sin(a) * r * 0.42;
        rod(content, new THREE.Vector3(0, potH, 0), new THREE.Vector3(ex, stemTop, ez), 0.018, stemMat, 8);
        const leafMesh = add(
          content,
          new THREE.SphereGeometry(1, 10, 8),
          i % 2 ? leaf : leafLight,
          ex + Math.cos(a) * leafLen * 0.3,
          stemTop + 0.02,
          ez + Math.sin(a) * leafLen * 0.3,
          0,
          -a,
          0.42
        );
        leafMesh.scale.set(leafLen * 0.46, 0.035, leafLen * 0.2);
      }
      // Feuilles dressées au centre
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * Math.PI * 2;
        const leafMesh = add(
          content,
          new THREE.SphereGeometry(1, 10, 8),
          i % 2 ? leafLight : leaf,
          Math.cos(a) * r * 0.16,
          potH + (h - potH) * 0.66 + 0.06,
          Math.sin(a) * r * 0.16,
          0,
          -a,
          0.85
        );
        leafMesh.scale.set(leafLen * 0.42, 0.04, leafLen * 0.18);
      }
      break;
    }

    case 'bouquet': {
      const w = Math.max(0.2, item.width);
      const d = Math.max(0.2, item.depth);
      const h = Math.max(0.3, item.height);
      const r = Math.min(w, d) * 0.5;
      const vaseH = Math.min(h * 0.5, Math.max(0.18, h * 0.34));
      const stemMat = getMat('#4a7a4b', { rough: 0.86, metal: 0 });
      const flowerGold = getMat('#ffc95c', { rough: 0.6, metal: 0.04 });
      // Vase : pied, panse, col et rebord
      cyl(content, r * 0.52, r * 0.62, 0.05, 0, 0.025, 0, main, 18);
      cyl(content, r * 0.7, r * 0.55, vaseH * 0.55, 0, 0.05 + vaseH * 0.275, 0, main, 18);
      cyl(content, r * 0.42, r * 0.7, vaseH * 0.35, 0, 0.05 + vaseH * 0.725, 0, main, 18);
      add(content, new THREE.TorusGeometry(r * 0.42, 0.02, 8, 22), main, 0, 0.05 + vaseH * 0.9, 0, Math.PI / 2, 0, 0);
      // Tiges en éventail et fleurs de trois teintes
      const top = h;
      const bloomR = Math.max(0.045, Math.min(0.085, r * 0.34));
      const count = Math.max(5, Math.min(11, Math.round(r * 14)));
      for (let i = 0; i < count; i += 1) {
        const a = (i / count) * Math.PI * 2 + 0.35;
        const spread = r * (0.55 + (i % 2) * 0.4);
        const bx = Math.cos(a) * spread;
        const bz = Math.sin(a) * spread;
        const by = vaseH + (top - vaseH) * (0.62 + (i % 3) * 0.1);
        rod(content, new THREE.Vector3(0, vaseH * 0.92, 0), new THREE.Vector3(bx, by, bz), 0.011, stemMat, 6);
        const mat = i % 3 === 0 ? cream : i % 3 === 1 ? acc : flowerGold;
        add(content, new THREE.SphereGeometry(bloomR, 10, 8), mat, bx, by + bloomR * 0.3, bz).scale.set(1, 0.82, 1);
      }
      // Bouquet central et feuillage
      add(content, new THREE.SphereGeometry(bloomR * 1.15, 10, 8), acc, 0, top - bloomR * 0.6, 0);
      add(content, new THREE.SphereGeometry(bloomR * 0.9, 10, 8), flowerGold, bloomR * 0.3, top - bloomR * 1.3, 0.1);
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 1.1;
        add(
          content,
          new THREE.SphereGeometry(1, 8, 6),
          stemMat,
          Math.cos(a) * r * 0.7,
          vaseH + (top - vaseH) * 0.4,
          Math.sin(a) * r * 0.7,
          0,
          -a,
          0.5
        ).scale.set(r * 0.5, 0.02, r * 0.22);
      }
      break;
    }

    case 'tree': {
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.8, item.depth);
      const h = Math.max(1.2, item.height);
      const base = Math.min(w, d);
      const trunkH = h * 0.5;
      const trunkR = Math.max(0.06, Math.min(0.2, base * 0.06));
      const leaf = acc;
      const leafLight = getMat('#5da35a', { rough: 0.85, metal: 0 });
      // Souche et tronc
      cyl(content, trunkR * 1.3, trunkR * 1.65, 0.14, 0, 0.07, 0, main, 12);
      cyl(content, trunkR * 0.7, trunkR * 1.1, trunkH, 0, trunkH / 2 + 0.04, 0, main, 12);
      // Branches
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        rod(
          content,
          new THREE.Vector3(0, trunkH * 0.86, 0),
          new THREE.Vector3(Math.cos(a) * base * 0.18, trunkH * 1.2, Math.sin(a) * base * 0.18),
          trunkR * 0.38,
          main,
          8
        );
      }
      // Houppier : masses arrondies
      const masses: Array<[number, number, number, number]> = [
        [0, h * 0.74, 0, base * 0.3],
        [base * 0.2, h * 0.68, base * 0.07, base * 0.22],
        [-base * 0.19, h * 0.7, -base * 0.07, base * 0.21],
        [base * 0.02, h * 0.86, -base * 0.02, base * 0.2],
        [base * 0.16, h * 0.76, -base * 0.19, base * 0.17],
        [-base * 0.17, h * 0.78, base * 0.18, base * 0.17]
      ];
      masses.forEach(([x, y, z, radius], i) => {
        add(content, new THREE.SphereGeometry(Math.max(0.2, radius), 12, 9), i % 2 ? leafLight : leaf, x, y, z).scale.set(1, 0.86, 1);
      });
      break;
    }

    case 'palm': {
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.8, item.depth);
      const h = Math.max(1.5, item.height);
      const base = Math.min(w, d);
      const baseR = Math.max(0.06, Math.min(0.15, base * 0.045));
      const leaf = acc;
      const leafLight = getMat('#5da35a', { rough: 0.82, metal: 0 });
      // Tronc segmenté, légèrement courbé
      const segs = 6;
      const trunkH = h * 0.78;
      const driftX = base * 0.07;
      for (let i = 0; i < segs; i += 1) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const t = (t0 + t1) / 2;
        cyl(
          content,
          baseR * (1 - t1 * 0.38),
          baseR * (1 - t0 * 0.38),
          trunkH / segs,
          driftX * Math.pow(t, 1.7),
          t * trunkH,
          0,
          main,
          10
        );
      }
      // Couronne de palmes retombantes
      const crownX = driftX;
      const crownY = trunkH;
      const fronds = 8;
      const len = base * 0.44;
      for (let i = 0; i < fronds; i += 1) {
        const a = (i / fronds) * Math.PI * 2;
        const g = new THREE.Group();
        g.position.set(crownX, crownY, 0);
        g.rotation.y = a;
        content.add(g);
        const frond = add(
          g,
          new THREE.SphereGeometry(1, 8, 6),
          i % 2 ? leaf : leafLight,
          len * 0.5,
          0.1,
          0,
          0,
          0,
          -0.5
        );
        frond.scale.set(len * 0.5, 0.04, len * 0.14);
      }
      add(content, new THREE.SphereGeometry(baseR * 1.15, 10, 8), main, crownX, crownY + 0.02, 0);
      break;
    }

    case 'bench': {
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.4, item.depth);
      const h = Math.max(0.45, item.height);
      const seatY = Math.min(h * 0.58, 0.5);
      // Lattes d'assise
      for (let i = 0; i < 4; i += 1) {
        const z = -d * 0.3 + (i / 3) * d * 0.6;
        box(content, w, 0.035, d * 0.17, 0, seatY, z, main);
      }
      // Piètement
      for (const sx of [-1, 1]) {
        const px = sx * (w / 2 - 0.09);
        box(content, 0.055, seatY, 0.055, px, seatY / 2, d * 0.34, acc);
        box(content, 0.055, seatY, 0.055, px, seatY / 2, -d * 0.34, acc);
        box(content, 0.055, 0.05, d * 0.78, px, 0.1, 0, acc);
      }
      // Dossier incliné
      const backH = Math.max(0.22, h - seatY);
      const back = new THREE.Group();
      back.position.set(0, seatY + backH / 2, -d * 0.42);
      back.rotation.x = -0.14;
      content.add(back);
      for (let i = 0; i < 3; i += 1) {
        box(back, w, backH / 4, 0.03, 0, -backH / 2 + ((i + 0.5) * backH) / 3, 0, main);
      }
      for (const sx of [-1, 1]) {
        box(back, 0.05, backH, 0.05, sx * (w / 2 - 0.09), 0, 0, acc);
      }
      break;
    }

    case 'stage': {
      const w = Math.max(1.4, item.width);
      const d = Math.max(1, item.depth);
      const h = Math.max(0.1, item.height);
      if (item.stageShape === 'round') {
        const r = Math.min(w, d) / 2;
        cyl(content, r, r, Math.max(0.06, h - 0.04), 0, (h - 0.04) / 2, 0, main, 36);
        add(content, new THREE.TorusGeometry(r - 0.025, 0.028, 8, 44), acc, 0, h - 0.02, 0, Math.PI / 2);
        cyl(content, r * 0.98, r * 0.98, 0.03, 0, h - 0.03, 0, main, 36);
        box(content, Math.min(r * 1.2, 1.6), h * 0.5, 0.32, 0, h * 0.25, r + 0.14, main);
        box(content, Math.min(r * 1.2, 1.6) + 0.02, 0.03, 0.04, 0, h * 0.5, r + 0.3, acc);
        break;
      }
      const stepD = Math.min(0.5, d * 0.22);
      const stepH = Math.max(0.06, h * 0.5);
      const stepW = Math.min(w * 0.55, 2.6);
      // Corps, plateau et nez de marche
      box(content, w, h - 0.04, d, 0, (h - 0.04) / 2, 0, main);
      box(content, w + 0.05, 0.04, d + 0.05, 0, h - 0.02, 0, main);
      box(content, w + 0.05, 0.045, 0.045, 0, h - 0.03, d / 2 + 0.045, acc);
      // Marche avant
      box(content, stepW, stepH, stepD, 0, stepH / 2, d / 2 + stepD / 2 - 0.01, main);
      box(content, stepW + 0.02, 0.03, 0.04, 0, stepH + 0.005, d / 2 + stepD - 0.02, acc);
      break;
    }

    case 'screen': {
      const w = Math.max(0.8, item.width);
      const d = Math.max(0.15, item.depth);
      const h = Math.max(0.8, item.height);
      const panelH = h * 0.82;
      const panelY = h - panelH / 2;
      const bezel = Math.max(0.035, Math.min(0.07, w * 0.025));
      const bodyD = Math.max(0.06, Math.min(0.14, d * 0.5));
      const screenMat = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: safeColor(item.color, '#11161c'),
          emissive: new THREE.Color('#2f4f72'),
          emissiveIntensity: 0.5,
          roughness: 0.34,
          metalness: 0.2
        })
      );
      // Dalle et cadre, dalles lumineuses recto/verso
      box(content, w, panelH, bodyD, 0, panelY, 0, acc);
      box(content, w - bezel * 2, panelH - bezel * 2, 0.016, 0, panelY, bodyD / 2 + 0.004, screenMat);
      box(content, w - bezel * 2, panelH - bezel * 2, 0.016, 0, panelY, -(bodyD / 2 + 0.004), screenMat);
      // Pieds et traverse
      const footH = h - panelH;
      for (const sx of [-1, 1]) {
        box(content, 0.07, footH, 0.07, sx * w * 0.3, footH / 2, 0, acc);
        box(content, 0.1, 0.045, Math.max(d, 0.45), sx * w * 0.3, 0.0225, 0, acc);
      }
      box(content, w * 0.62, 0.05, 0.05, 0, footH * 0.55, 0, acc);
      break;
    }

    case 'speaker': {
      const w = Math.max(0.3, item.width);
      const d = Math.max(0.3, item.depth);
      const h = Math.max(0.5, item.height);
      const subH = h * 0.42;
      const topH = h * 0.52;
      const cone = getMat('#0f0e0c', { rough: 0.5, metal: 0.2 });
      // Caisson bas (sub) et satellite
      box(content, w, subH, d, 0, subH / 2, 0, main);
      box(content, w * 0.86, topH, d * 0.84, 0, subH + topH / 2, 0, main);
      // Boomers et grilles de face
      cyl(content, w * 0.3, w * 0.34, 0.02, 0, subH * 0.52, d / 2 + 0.006, cone, 20, Math.PI / 2);
      add(content, new THREE.TorusGeometry(w * 0.31, 0.015, 8, 24), acc, 0, subH * 0.52, d / 2 + 0.02);
      cyl(content, w * 0.22, w * 0.25, 0.02, 0, subH + topH * 0.62, d * 0.42 + 0.006, cone, 18, Math.PI / 2);
      cyl(content, w * 0.11, w * 0.13, 0.02, 0, subH + topH * 0.32, d * 0.42 + 0.006, acc, 14, Math.PI / 2);
      box(content, w * 0.86 + 0.02, 0.03, d * 0.84 + 0.02, 0, subH + topH + 0.015, 0, acc);
      break;
    }

    case 'parasol': {
      const w = Math.max(1.2, item.width);
      const d = Math.max(1.2, item.depth);
      const h = Math.max(1.6, item.height);
      const r = Math.min(w, d) * 0.47;
      const poleH = h * 0.88;
      const canopyH = Math.max(0.28, h * 0.17);
      const canopyY = h - canopyH / 2;
      const canopyMat = helpers.mat(
        new THREE.MeshStandardMaterial({
          color: safeColor(item.color, '#e9e0cd'),
          roughness: 0.85,
          metalness: 0.02,
          side: THREE.DoubleSide
        })
      );
      // Socle, mât et toile conique
      cyl(content, 0.24, 0.28, 0.07, 0, 0.035, 0, dark, 20);
      cyl(content, 0.028, 0.036, poleH, 0, 0.07 + poleH / 2, 0, acc, 12);
      add(content, new THREE.ConeGeometry(r, canopyH, 12, 1, true), canopyMat, 0, canopyY, 0);
      add(content, new THREE.SphereGeometry(0.055, 12, 10), acc, 0, h + 0.02, 0);
      // Baleines sous la toile
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        rod(
          content,
          new THREE.Vector3(0, h - canopyH * 0.9, 0),
          new THREE.Vector3(Math.cos(a) * r * 0.95, canopyY - canopyH * 0.34, Math.sin(a) * r * 0.95),
          0.012,
          acc,
          6
        );
      }
      break;
    }

    case 'road': {
      const w = Math.max(1.4, item.width);
      const d = Math.max(1.4, item.depth);
      const h = Math.max(0.01, Math.min(0.08, item.height));
      // Chaussée
      const slab = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(w, h, d)), main);
      slab.position.y = h / 2;
      slab.castShadow = false;
      slab.receiveShadow = true;
      content.add(slab);
      const mark = Math.max(0.05, Math.min(0.13, w * 0.035));
      const markY = h + 0.002;
      // Rives continues
      for (const sx of [-1, 1]) {
        const edge = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(mark * 0.8, 0.004, d * 0.98)), acc);
        edge.position.set(sx * (w / 2 - mark * 1.2), markY, 0);
        edge.castShadow = false;
        edge.receiveShadow = true;
        content.add(edge);
      }
      // Axe pointillé
      const dash = Math.max(0.32, d * 0.055);
      const gap = dash * 0.9;
      const count = Math.max(2, Math.min(36, Math.floor(d / (dash + gap))));
      const total = count * dash + (count - 1) * gap;
      const start = -total / 2 + dash / 2;
      const dashGeo = helpers.geo(new THREE.BoxGeometry(mark * 0.85, 0.004, dash));
      for (let i = 0; i < count; i += 1) {
        const m = new THREE.Mesh(dashGeo, acc);
        m.position.set(0, markY, start + i * (dash + gap));
        m.castShadow = false;
        m.receiveShadow = true;
        content.add(m);
      }
      break;
    }

    case 'pavement': {
      const w = Math.max(0.6, item.width);
      const d = Math.max(0.6, item.depth);
      const h = Math.max(0.01, Math.min(0.1, item.height));
      // Lit de pose
      box(content, w, h * 0.45, d, 0, h * 0.225, 0, acc);
      // Pavés : grille de blocs, deux teintes alternées, joints visibles
      const tile = Math.max(0.26, Math.min(0.6, Math.sqrt((w * d) / 110)));
      const cols = Math.max(1, Math.round(w / tile));
      const rows = Math.max(1, Math.round(d / tile));
      const tw = w / cols;
      const td = d / rows;
      const gap = Math.min(0.03, tw * 0.07);
      const tone = new THREE.Color(safeColor(item.color, '#8d8578'));
      tone.offsetHSL(0, 0, 0.07);
      const stoneB = getMat(`#${tone.getHexString()}`, { rough: 0.8, metal: 0.02 });
      const tileGeo = helpers.geo(
        new THREE.BoxGeometry(Math.max(0.05, tw - gap), h * 0.55, Math.max(0.05, td - gap))
      );
      // Instancing : deux lots (une teinte chacun) au lieu d'un maillage par pavé.
      const evenTiles: InstanceTransform[] = [];
      const oddTiles: InstanceTransform[] = [];
      for (let ix = 0; ix < cols; ix += 1) {
        for (let iz = 0; iz < rows; iz += 1) {
          const tr: InstanceTransform = {
            x: -w / 2 + (ix + 0.5) * tw,
            y: h * 0.725,
            z: -d / 2 + (iz + 0.5) * td
          };
          if ((ix + iz) % 2) evenTiles.push(tr);
          else oddTiles.push(tr);
        }
      }
      const pavA = makeInstanced(tileGeo, main, evenTiles);
      const pavB = makeInstanced(tileGeo, stoneB, oddTiles);
      if (pavA) content.add(pavA);
      if (pavB) content.add(pavB);
      break;
    }

    case 'grass': {
      const w = Math.max(0.6, item.width);
      const d = Math.max(0.6, item.depth);
      const h = Math.max(0.01, Math.min(0.08, item.height));
      // Dalle de gazon
      const base = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(w, h, d)), main);
      base.position.y = h / 2;
      base.castShadow = false;
      base.receiveShadow = true;
      content.add(base);
      // Bandes de tonte alternées
      const bands = Math.max(2, Math.min(12, Math.round(d / 0.85)));
      const bandD = d / bands;
      const bandGeo = helpers.geo(new THREE.BoxGeometry(w * 0.98, 0.004, bandD * 0.86));
      for (let i = 0; i < bands; i += 2) {
        const m = new THREE.Mesh(bandGeo, acc);
        m.position.set(0, h + 0.001, -d / 2 + (i + 0.5) * bandD);
        m.castShadow = false;
        m.receiveShadow = true;
        content.add(m);
      }
      if (item.grassBorder) {
        const edge = Math.min(0.09, Math.min(w, d) * 0.06);
        const strip = (sw: number, sd: number, px: number, pz: number) => {
          const mesh = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(sw, 0.012, sd)), acc);
          mesh.position.set(px, h + 0.008, pz);
          mesh.castShadow = false;
          mesh.receiveShadow = true;
          content.add(mesh);
        };
        strip(w, edge, 0, d / 2 - edge / 2);
        strip(w, edge, 0, -d / 2 + edge / 2);
        strip(edge, d - edge * 2, w / 2 - edge / 2, 0);
        strip(edge, d - edge * 2, -w / 2 + edge / 2, 0);
      }
      break;
    }

    default:
      buildCatalogFurniture(catalogCtx());
      break;
  }

  // Visuels imprimés sur les supports (borne d'arcade, photobooth, écran, cadres, fond de scène).
  if (item.decorAssetId && ['backdrop', 'projectionScreen', 'photobooth', 'arcade', 'frames'].includes(item.kind)) {
    const w = Math.max(0.1, item.width);
    const d = Math.max(0.1, item.depth);
    const h = Math.max(0.1, item.height);
    if (item.kind === 'backdrop') {
      const panelH = h - 0.16;
      addFabricImage(content, item.decorAssetId, w * 0.94, panelH * 0.86, 0.12 + panelH / 2, item.color, 0.032, false);
    } else if (item.kind === 'projectionScreen') {
      const scrH = h * 0.9 - 0.16;
      addFabricImage(content, item.decorAssetId, w * 0.88, Math.max(0.1, scrH * 0.88), 0.14 + scrH / 2, '#f8f5ee', 0.042, false);
    } else if (item.kind === 'photobooth') {
      addFabricImage(content, item.decorAssetId, w * 0.86, h * 0.78, h * 0.52, item.accent, -d / 2 + d * 0.12, false);
    } else if (item.kind === 'arcade') {
      addFabricImage(content, item.decorAssetId, w * 0.68, Math.max(0.1, h * 0.22), h * 0.8, item.accent, d * 0.16, false);
    } else if (item.kind === 'frames') {
      addFabricImage(content, item.decorAssetId, w * 0.74, Math.max(0.1, h * 0.52), h * 0.56, item.accent, 0.04, false);
    }
  }

  // Éclairage réglable : intensité des matériaux émissifs, lumière ponctuelle et halo au sol.
  if (isLightKind(item.kind)) {
    const intensity = normalizeLightIntensity(item.lightIntensity);
    const factor = Math.max(0.12, intensity);
    content.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mat && typeof mat.emissiveIntensity === 'number') {
        mat.emissiveIntensity = mat.emissiveIntensity * factor;
      }
    });
    if (intensity > 0) {
      const light = new THREE.PointLight(
        new THREE.Color(safeColor(item.accent, '#ffc300')),
        lightPower(intensity),
        Math.max(6, Math.max(item.width, item.depth) * 7),
        1.6
      );
      light.position.set(0, Math.min(item.height * 0.85, 3.2), 0);
      content.add(light);
    }
    if (item.lightHalo) {
      const r = Math.max(item.width, item.depth) * 0.85 + 0.4;
      const haloMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(safeColor(item.accent, '#ffc300')),
        transparent: true,
        opacity: lightHaloOpacity(intensity),
        depthWrite: false
      });
      helpers.mat(haloMat);
      const halo = new THREE.Mesh(helpers.geo(new THREE.CircleGeometry(r, 32)), haloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.025;
      content.add(halo);
    }
  }

  return root;
}
