// ─────────────────────────────────────────────────────────────
//  Construction procédurale des éléments (mobilier, paillote,
//  vélo, babyfoot, figurants). Aucun modèle externe, zéro asset.
// ─────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { FurnitureItem } from '../types';
import { pillarFaceBrands } from '../furniture';
import { getCubeBrandTexture } from './textures';

export interface SceneBuildHelpers {
  geo: <T extends THREE.BufferGeometry>(g: T) => T;
  mat: <T extends THREE.Material>(m: T) => T;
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
  root.rotation.y = item.rotation;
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

  const main = getMat(item.color, {
    rough: item.kind === 'paillote' ? 0.96 : 0.62,
    metal: item.kind === 'bike' ? 0.38 : 0.08
  });
  const acc = getMat(item.accent, { rough: 0.55, metal: 0.12 });
  const dark = getMat('#1b1814', { rough: 0.72, metal: 0.18 });
  const metal = getMat('#bdb7aa', { rough: 0.32, metal: 0.78 });
  const skin = getMat('#5d3a24', { rough: 0.78, metal: 0 });
  const cream = getMat('#f2ede2', { rough: 0.7, metal: 0.02 });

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
      const w = 2.6;
      const d = 2.6;
      const h = 2.9;
      const postH = 1.86;
      box(content, w - 0.04, 0.1, d - 0.04, 0, 0.05, 0, acc);
      // Poteaux
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cyl(content, 0.055, 0.07, postH, sx * (w / 2 - 0.16), 0.1 + postH / 2, sz * (d / 2 - 0.16), acc, 10);
        }
      }
      // Lien haut (ceinture)
      box(content, w - 0.2, 0.08, 0.08, 0, 0.1 + postH - 0.06, -(d / 2 - 0.16), acc);
      box(content, w - 0.2, 0.08, 0.08, 0, 0.1 + postH - 0.06, d / 2 - 0.16, acc);
      box(content, 0.08, 0.08, d - 0.2, -(w / 2 - 0.16), 0.1 + postH - 0.06, 0, acc);
      box(content, 0.08, 0.08, d - 0.2, w / 2 - 0.16, 0.1 + postH - 0.06, 0, acc);
      // Toit de paille : cone + frange + faîtière
      const roofR = Math.max(w, d) * 0.74;
      const roofH = 0.98;
      const roofBaseY = 0.1 + postH - 0.02;
      add(content, new THREE.ConeGeometry(roofR, roofH, 28), main, 0, roofBaseY + roofH / 2, 0);
      add(
        content,
        new THREE.CylinderGeometry(roofR * 0.985, roofR * 0.985, 0.16, 28, 1, true),
        main,
        0,
        roofBaseY - 0.02,
        0
      );
      add(content, new THREE.SphereGeometry(0.08, 10, 8), acc, 0, roofBaseY + roofH, 0);
      // Petit comptoir intérieur
      box(content, 1.4, 0.78, 0.42, 0, 0.1 + 0.39, -(d / 2 - 0.55), acc);
      box(content, 1.5, 0.05, 0.5, 0, 0.1 + 0.8, -(d / 2 - 0.55), main);
      content.scale.set(item.width / w, item.height / h, item.depth / d);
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
      const h = 1.75;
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
      if (variant === 'child') {
        content.scale.multiplyScalar(0.72);
      }
      const canonH = variant === 'child' ? h * 0.72 : h;
      content.scale.multiply(
        new THREE.Vector3(item.width / 0.55, item.height / canonH, item.depth / 0.5)
      );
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

    default:
      break;
  }

  return root;
}
