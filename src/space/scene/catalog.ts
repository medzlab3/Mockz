// ─────────────────────────────────────────────────────────────
//  Catalogue étendu (phase 5) : construction procédurale des
//  nouveaux éléments (mobilier, restauration, scène, extérieur,
//  végétal, déco murale, jeux) et des silhouettes de rôles.
// ─────────────────────────────────────────────────────────────

import * as THREE from 'three';
import { FigureVariant, FurnitureItem } from '../types';
import { accentColorFor, primaryColorFor } from '../partColors';
import { cachedGeometry } from './geoCache';
import { getExtrudedTextAssets } from './extrudedText';
import { makeInstanced, InstanceTransform } from './instancing';
import type { SceneBuildHelpers } from './furniture';

export interface CatalogCtx {
  item: FurnitureItem;
  content: THREE.Group;
  helpers: SceneBuildHelpers;
  getMat: (
    color: string,
    opts?: { rough?: number; metal?: number; transparent?: boolean; opacity?: number; physical?: boolean }
  ) => THREE.Material;
  add: (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x?: number,
    y?: number,
    z?: number,
    rx?: number,
    ry?: number,
    rz?: number,
    castShadow?: boolean
  ) => THREE.Mesh;
  box: (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    ry?: number
  ) => THREE.Mesh;
  cyl: (
    parent: THREE.Object3D,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    seg?: number,
    rx?: number
  ) => THREE.Mesh;
  rod: (
    parent: THREE.Object3D,
    a: THREE.Vector3,
    b: THREE.Vector3,
    r: number,
    mat: THREE.Material,
    seg?: number
  ) => THREE.Mesh;
  main: THREE.Material;
  acc: THREE.Material;
  dark: THREE.Material;
  metal: THREE.Material;
  skin: THREE.Material;
  cream: THREE.Material;
}

const TAU = Math.PI * 2;

export function buildCatalogFurniture(ctx: CatalogCtx): void {
  const { item, content, helpers, getMat, add, box, cyl, rod, main, acc, dark, metal, skin, cream } = ctx;
  const w = Math.max(0.05, item.width);
  const d = Math.max(0.05, item.depth);
  const h = Math.max(0.05, item.height);
  const hw = w / 2;
  const hd = d / 2;
  const glass = getMat('#dff2ff', { rough: 0.06, metal: 0, transparent: true, opacity: 0.24, physical: true });
  const soft = getMat('#cfe8f5', { rough: 0.2, metal: 0.05, transparent: true, opacity: 0.55 });
  const glow = getMat('#ffe08a', { rough: 0.4, metal: 0, transparent: false });

  /** Petit générateur déterministe (mêmes positions à chaque rendu). */
  const seeded = (seed: number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };

  switch (item.kind) {
    // ── Mobilier & accueil ────────────────────────────────
    case 'armchair': {
      const seatY = h * 0.42;
      box(content, w * 0.84, seatY, d * 0.84, 0, seatY / 2, d * 0.04, main);
      box(content, w * 0.78, h * 0.16, d * 0.74, 0, seatY + h * 0.08, d * 0.06, acc);
      add(content, new THREE.BoxGeometry(w * 0.84, h * 0.58, d * 0.18), main, 0, h * 0.7, -d * 0.4, -0.12);
      box(content, w * 0.6, h * 0.14, d * 0.12, 0, h * 0.66, -d * 0.3, acc);
      for (const sx of [-1, 1]) {
        box(content, w * 0.12, h * 0.52, d * 0.84, sx * hw * 0.82, h * 0.52, d * 0.02, main);
        box(content, w * 0.13, h * 0.06, d * 0.8, sx * hw * 0.82, h * 0.79, d * 0.02, acc);
        for (const sz of [-1, 1]) {
          cyl(content, 0.028, 0.022, seatY * 0.55, sx * hw * 0.72, seatY * 0.27, sz * hd * 0.7, dark, 8);
        }
      }
      break;
    }
    case 'sofa': {
      const seatY = h * 0.44;
      box(content, w, seatY, d * 0.86, 0, seatY / 2, d * 0.03, main);
      add(content, new THREE.BoxGeometry(w * 0.98, h * 0.52, d * 0.2), main, 0, h * 0.72, -d * 0.4, -0.1);
      const cushions = w > 1.7 ? 3 : 2;
      for (let i = 0; i < cushions; i += 1) {
        const cx = -w / 2 + (w / cushions) * (i + 0.5);
        box(content, (w / cushions) * 0.9, h * 0.14, d * 0.66, cx, seatY + h * 0.07, d * 0.1, acc);
        add(content, new THREE.BoxGeometry((w / cushions) * 0.86, h * 0.38, d * 0.13), acc, cx, h * 0.7, -d * 0.26, -0.1);
      }
      for (const sx of [-1, 1]) {
        box(content, w * 0.075, h * 0.6, d * 0.86, sx * (hw - w * 0.04), h * 0.54, d * 0.02, main);
        box(content, w * 0.08, h * 0.07, d * 0.8, sx * (hw - w * 0.04), h * 0.86, d * 0.02, acc);
        for (const sz of [-1, 1]) {
          cyl(content, 0.03, 0.024, seatY * 0.5, sx * hw * 0.88, seatY * 0.25, sz * hd * 0.72, dark, 8);
        }
      }
      break;
    }
    case 'pouf': {
      const r = Math.min(w, d) * 0.48;
      cyl(content, r * 0.92, r, h * 0.86, 0, h * 0.43, 0, main, 24);
      cyl(content, r * 0.88, r * 0.9, h * 0.1, 0, h * 0.9, 0, acc, 24);
      add(content, new THREE.TorusGeometry(r * 0.97, 0.012, 8, 32), acc, 0, h * 0.5, 0, Math.PI / 2);
      break;
    }
    case 'stool': {
      const r = Math.min(w, d) * 0.46;
      const seatY = h * 0.94;
      cyl(content, r, r * 0.96, h * 0.1, 0, seatY - h * 0.05, 0, acc, 22);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * TAU + Math.PI / 4;
        rod(
          content,
          new THREE.Vector3(Math.cos(a) * r * 0.62, seatY - h * 0.1, Math.sin(a) * r * 0.62),
          new THREE.Vector3(Math.cos(a) * r * 1.05, 0, Math.sin(a) * r * 1.05),
          0.022,
          dark,
          8
        );
      }
      add(content, new THREE.TorusGeometry(r * 0.82, 0.014, 8, 26), acc, 0, h * 0.32, 0, Math.PI / 2);
      break;
    }
    case 'highTable': {
      box(content, w, 0.055, d, 0, h - 0.028, 0, acc);
      box(content, w * 0.92, 0.04, d * 0.86, 0, h - 0.075, 0, main);
      cyl(content, Math.min(0.06, d * 0.1), Math.min(0.075, d * 0.12), h - 0.08, 0, (h - 0.08) / 2, 0, dark, 14);
      box(content, w * 0.62, 0.035, d * 0.1, 0, 0.02, 0, dark);
      box(content, d * 0.1, 0.035, d * 0.62, 0, 0.02, 0, dark);
      cyl(content, Math.min(w, d) * 0.2, Math.min(w, d) * 0.22, 0.025, 0, 0.012, 0, metal, 18);
      break;
    }
    case 'lowTable': {
      box(content, w, 0.05, d, 0, h - 0.025, 0, main);
      box(content, w * 0.84, 0.03, d * 0.78, 0, h * 0.4, 0, acc);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cyl(content, 0.028, 0.024, h - 0.05, sx * (hw - 0.06), (h - 0.05) / 2, sz * (hd - 0.06), dark, 8);
        }
      }
      break;
    }
    case 'sideTable': {
      const r = Math.min(w, d) * 0.48;
      cyl(content, r, r, 0.045, 0, h - 0.022, 0, main, 24);
      cyl(content, r * 0.94, r * 0.94, 0.02, 0, h - 0.052, 0, acc, 24);
      cyl(content, 0.026, 0.032, h - 0.06, 0, (h - 0.06) / 2, 0, dark, 12);
      cyl(content, r * 0.55, r * 0.62, 0.03, 0, 0.015, 0, dark, 22);
      break;
    }
    case 'cornerCounter': {
      const bodyH = h - 0.045;
      box(content, w, bodyH - 0.06, d * 0.4, 0, 0.06 + (bodyH - 0.06) / 2, -d * 0.3, main);
      box(content, w * 0.4, bodyH - 0.06, d * 0.6, -w * 0.3, 0.06 + (bodyH - 0.06) / 2, d * 0.2, main);
      box(content, w + 0.04, 0.045, d * 0.42, 0, h - 0.022, -d * 0.28, acc);
      box(content, w * 0.42, 0.045, d * 0.62, -w * 0.29, h - 0.022, d * 0.2, acc);
      box(content, w * 0.94, 0.06, d * 0.03, 0, 0.03, d * 0.08, dark);
      box(content, w * 0.03, 0.06, d * 0.78, -w * 0.47, 0.03, -d * 0.1, dark);
      box(content, w * 0.055, bodyH * 0.55, 0.02, w * 0.36, 0.6 + bodyH * 0.26, d * 0.09, acc);
      break;
    }
    case 'brochureRack': {
      cyl(content, hw * 0.85, hw * 0.95, 0.04, 0, 0.02, 0, dark, 18);
      cyl(content, 0.022, 0.026, h * 0.94, 0, h * 0.47, 0, dark, 10);
      for (let i = 0; i < 3; i += 1) {
        const y = h * (0.42 + i * 0.24);
        add(content, new THREE.BoxGeometry(w * 0.82, h * 0.17, 0.05), main, 0, y, d * 0.28, -0.14);
        box(content, w * 0.78, 0.025, 0.06, 0, y - h * 0.065, d * 0.31, acc);
        box(content, w * 0.6, h * 0.1, 0.015, 0, y + h * 0.025, d * 0.33, cream);
      }
      break;
    }
    case 'rack': {
      for (const sx of [-1, 1]) {
        cyl(content, 0.022, 0.022, h, sx * (hw - 0.05), h / 2, 0, metal, 10);
        box(content, 0.05, 0.04, d * 0.9, sx * (hw - 0.05), 0.02, 0, dark);
      }
      add(content, new THREE.CylinderGeometry(0.02, 0.02, w, 10), metal, 0, h - 0.06, 0, 0, 0, Math.PI / 2);
      const garments: Array<[number, number, THREE.Material]> = [
        [-0.28, 0.62, main],
        [-0.02, 0.75, acc],
        [0.26, 0.55, cream]
      ];
      for (const [fx, gh, gm] of garments) {
        cyl(content, 0.008, 0.008, 0.07, fx * w, h - 0.1, 0, dark, 6);
        box(content, w * 0.22, h * gh * 0.5, d * 0.34, fx * w, h - 0.16 - h * gh * 0.25, 0, gm);
        box(content, w * 0.16, h * gh * 0.16, d * 0.3, fx * w, h - 0.16 - h * gh * 0.5, 0, gm);
      }
      break;
    }
    case 'mannequin': {
      const baseR = Math.min(w, d) * 0.46;
      cyl(content, baseR, baseR * 1.08, 0.04, 0, 0.02, 0, dark, 22);
      cyl(content, 0.024, 0.03, h * 0.42, 0, h * 0.23, 0, metal, 12);
      // Buste : hanches, taille, poitrine, épaules
      cyl(content, w * 0.34, w * 0.24, h * 0.16, 0, h * 0.5, 0, main, 20);
      cyl(content, w * 0.4, w * 0.34, h * 0.26, 0, h * 0.7, 0, main, 20);
      add(content, new THREE.SphereGeometry(w * 0.38, 18, 10), main, 0, h * 0.82, 0).scale.set(1.16, 0.42, 0.72);
      cyl(content, 0.05, 0.058, 0.09, 0, h * 0.87, 0, skin, 12);
      add(content, new THREE.SphereGeometry(w * 0.19, 16, 12), cream, 0, h * 0.93, 0);
      break;
    }
    case 'posTerminal': {
      const counterH = h * 0.78;
      box(content, w, counterH - 0.05, d, 0, 0.05 + (counterH - 0.05) / 2, 0, main);
      box(content, w + 0.04, 0.05, d + 0.04, 0, counterH, 0, acc);
      box(content, w * 0.92, 0.05, d * 0.9, 0, 0.025, 0, dark);
      // Écran de caisse incliné
      add(content, new THREE.BoxGeometry(w * 0.42, h * 0.22, 0.035), dark, -w * 0.18, counterH + h * 0.15, -d * 0.2, -0.22);
      add(content, new THREE.BoxGeometry(w * 0.36, h * 0.17, 0.01), glow, -w * 0.18, counterH + h * 0.155, -d * 0.17, -0.22);
      box(content, w * 0.04, h * 0.1, 0.04, -w * 0.18, counterH + h * 0.06, -d * 0.22, metal);
      // Clavier et terminal de paiement
      box(content, w * 0.3, 0.025, d * 0.24, 0.1, counterH + 0.04, d * 0.18, dark);
      add(content, new THREE.BoxGeometry(w * 0.16, h * 0.06, d * 0.2), acc, w * 0.3, counterH + h * 0.09, d * 0.14, -0.4);
      break;
    }
    case 'fridge': {
      box(content, w, h, d, 0, h / 2, 0, main);
      box(content, w * 0.94, 0.012, 0.01, 0, h * 0.72, hd + 0.006, dark);
      halfHandle: {
        rod(
          content,
          new THREE.Vector3(-w * 0.34, h * 0.56, hd + 0.035),
          new THREE.Vector3(-w * 0.34, h * 0.86, hd + 0.035),
          0.018,
          metal,
          8
        );
      }
      box(content, w * 0.9, h * 0.06, 0.01, 0, 0.08, hd + 0.006, acc);
      box(content, w * 0.86, h * 0.04, d * 0.86, 0, h + 0.02, 0, dark);
      break;
    }
    case 'displayFridge': {
      const baseH = h * 0.32;
      box(content, w, baseH, d, 0, baseH / 2, 0, main);
      box(content, w * 0.9, h * 0.04, 0.01, 0, baseH * 0.45, hd + 0.006, acc);
      const cabH = h - baseH - 0.08;
      add(content, new THREE.BoxGeometry(w * 0.94, cabH, d * 0.92), glass, 0, baseH + cabH / 2 + 0.04, 0, 0, 0, 0, false);
      for (const sx of [-1, 1]) {
        box(content, 0.03, cabH, d * 0.96, sx * (hw - 0.015), baseH + cabH / 2 + 0.04, 0, main);
      }
      for (let i = 1; i <= 3; i += 1) {
        box(content, w * 0.88, 0.02, d * 0.8, 0, baseH + (cabH * i) / 4 + 0.04, 0, metal);
        for (let j = 0; j < 4; j += 1) {
          cyl(content, 0.04, 0.04, h * 0.11, -w * 0.3 + j * w * 0.2, baseH + (cabH * (i - 0.4)) / 4 + 0.04, d * 0.32, acc, 10);
        }
      }
      box(content, w, 0.06, d, 0, h - 0.03, 0, main);
      box(content, w * 0.86, 0.02, 0.02, 0, h - 0.07, d * 0.44, glow);
      break;
    }
    case 'coffeeMachine': {
      const bodyH = h * 0.78;
      box(content, w, bodyH, d * 0.72, 0, bodyH / 2, -d * 0.1, main);
      box(content, w * 0.94, h * 0.08, d * 0.74, 0, bodyH + h * 0.04, -d * 0.1, acc);
      box(content, w * 0.9, 0.03, d * 0.32, 0, 0.02, d * 0.3, metal);
      cyl(content, w * 0.22, w * 0.22, h * 0.1, 0, h * 0.48, d * 0.25, metal, 18);
      cyl(content, 0.022, 0.022, h * 0.26, w * 0.3, h * 0.54, d * 0.3, metal, 8);
      for (let i = 0; i < 3; i += 1) {
        cyl(content, 0.03, 0.024, 0.055, -w * 0.24 + i * w * 0.16, h * 0.87, d * 0.28, cream, 10);
      }
      add(content, new THREE.TorusGeometry(0.035, 0.012, 8, 16), acc, w * 0.3, h * 0.56, d * 0.18, Math.PI / 2);
      break;
    }
    case 'waterFountain': {
      const bodyH = h * 0.62;
      box(content, w * 0.7, bodyH, d * 0.56, 0, bodyH / 2, 0, main);
      box(content, w * 0.76, 0.05, d * 0.62, 0, bodyH + 0.025, 0, acc);
      cyl(content, w * 0.34, w * 0.34, h * 0.26, 0, bodyH + h * 0.13, 0, soft, 20);
      cyl(content, w * 0.12, w * 0.15, h * 0.05, 0, bodyH + h * 0.29, 0, acc, 14);
      for (const sx of [-1, 1]) {
        box(content, w * 0.05, h * 0.05, d * 0.12, sx * w * 0.2, bodyH * 0.74, d * 0.34, acc);
        cyl(content, 0.012, 0.012, 0.08, sx * w * 0.2, bodyH * 0.7, d * 0.38, metal, 8);
      }
      box(content, w * 0.62, 0.035, d * 0.1, 0, bodyH * 0.32, d * 0.31, metal);
      break;
    }
    case 'bin': {
      const r = Math.min(w, d) * 0.46;
      cyl(content, r * 0.86, r * 0.72, h * 0.88, 0, h * 0.44, 0, main, 20);
      add(content, new THREE.TorusGeometry(r * 0.86, 0.018, 8, 26), acc, 0, h * 0.9, 0, Math.PI / 2);
      cyl(content, r * 0.8, r * 0.8, 0.015, 0, h * 0.88, 0, dark, 20);
      break;
    }
    case 'extinguisher': {
      const r = Math.min(w, d) * 0.36;
      cyl(content, r, r, h * 0.62, 0, h * 0.4, 0, main, 18);
      cyl(content, r * 0.94, r * 0.94, h * 0.05, 0, h * 0.08, 0, dark, 18);
      cyl(content, 0.03, 0.028, h * 0.1, 0, h * 0.76, 0, dark, 10);
      box(content, 0.05, h * 0.1, 0.025, 0, h * 0.83, 0, metal);
      box(content, 0.09, 0.02, 0.03, 0.035, h * 0.86, 0, dark);
      rod(content, new THREE.Vector3(0.04, h * 0.78, 0), new THREE.Vector3(0.12, h * 0.5, 0.03), 0.012, dark, 8);
      box(content, r * 1.3, h * 0.06, 0.01, 0, h * 0.5, r + 0.002, cream);
      break;
    }
    case 'stepStool': {
      box(content, w, 0.045, d * 0.48, 0, h * 0.94, -d * 0.2, main);
      box(content, w, 0.04, d * 0.5, 0, h * 0.5, d * 0.18, main);
      box(content, w * 0.94, 0.025, 0.02, 0, h * 0.48, d * 0.44, acc);
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * (hw - 0.03), 0, d * 0.34), new THREE.Vector3(sx * (hw - 0.03), h * 0.9, -d * 0.38), 0.02, dark, 8);
        rod(content, new THREE.Vector3(sx * (hw - 0.03), 0, -d * 0.38), new THREE.Vector3(sx * (hw - 0.03), h * 0.9, -d * 0.38), 0.02, dark, 8);
      }
      break;
    }
    case 'screenWall': {
      for (const sz of [-1, 1]) {
        box(content, w, 0.06, d * 0.7, 0, sz > 0 ? h - 0.03 : 0.03, 0, acc);
      }
      for (const sx of [-1, 1]) {
        box(content, 0.05, h, d * 0.8, sx * (hw - 0.025), h / 2, 0, dark);
      }
      const slats = Math.max(4, Math.min(26, Math.round(w / 0.1)));
      for (let i = 0; i < slats; i += 1) {
        const x = -hw + 0.06 + ((w - 0.12) * i) / (slats - 1);
        box(content, 0.035, h * 0.94, d * 0.55, x, h / 2, (i % 2 ? 1 : -1) * d * 0.12, main);
      }
      break;
    }
    case 'pictureRail': {
      for (const sx of [-1, 1]) {
        cyl(content, 0.018, 0.018, h, sx * (hw - 0.04), h / 2, 0, metal, 8);
        box(content, 0.04, 0.03, d, sx * (hw - 0.04), 0.015, 0, dark);
      }
      box(content, w, 0.035, 0.03, 0, h * 0.82, 0, acc);
      for (let i = 0; i < 2; i += 1) {
        const fx = i === 0 ? -w * 0.2 : w * 0.18;
        const fw = i === 0 ? w * 0.3 : w * 0.24;
        const fh = i === 0 ? h * 0.28 : h * 0.22;
        const top = h * 0.8 - i * h * 0.04;
        for (const sx of [-1, 1]) {
          rod(content, new THREE.Vector3(fx + sx * fw * 0.3, top, 0.01), new THREE.Vector3(fx + sx * fw * 0.3, top - h * 0.08, 0.01), 0.004, dark, 4);
        }
        box(content, fw, fh, 0.03, fx, top - h * 0.08 - fh / 2, 0.02, main);
        box(content, fw * 0.82, fh * 0.8, 0.012, fx, top - h * 0.08 - fh / 2, 0.038, cream);
        box(content, fw * 0.56, fh * 0.5, 0.008, fx, top - h * 0.08 - fh / 2, 0.046, acc);
      }
      break;
    }

    // ── Restauration & bar ────────────────────────────────
    case 'barCounter': {
      const bodyH = h - 0.07;
      box(content, w, bodyH, d * 0.78, 0, bodyH / 2 + 0.02, -d * 0.06, main);
      box(content, w + 0.08, 0.07, d * 0.9, 0, h - 0.035, 0, acc);
      box(content, w * 0.96, 0.05, d * 0.1, 0, 0.025, d * 0.3, dark);
      const ribs = Math.max(3, Math.min(8, Math.round(w / 0.42)));
      for (let i = 0; i < ribs; i += 1) {
        box(content, 0.035, bodyH * 0.8, 0.03, -hw + (w * (i + 0.5)) / ribs, bodyH / 2 + 0.04, d * 0.34, acc);
      }
      rod(content, new THREE.Vector3(-hw, h * 0.18, d * 0.44), new THREE.Vector3(hw, h * 0.18, d * 0.44), 0.022, metal, 10);
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * hw * 0.94, h * 0.18, d * 0.44), new THREE.Vector3(sx * hw * 0.94, 0.02, d * 0.36), 0.016, metal, 8);
      }
      break;
    }
    case 'beerTower': {
      box(content, w, h * 0.16, d * 0.8, 0, h * 0.08, 0, dark);
      box(content, w * 0.82, 0.02, d * 0.56, 0, h * 0.17, d * 0.08, metal);
      cyl(content, w * 0.13, w * 0.16, h * 0.62, 0, h * 0.5, -d * 0.1, metal, 16);
      cyl(content, w * 0.1, w * 0.1, h * 0.08, 0, h * 0.85, -d * 0.1, acc, 16);
      rod(content, new THREE.Vector3(0, h * 0.7, 0), new THREE.Vector3(w * 0.3, h * 0.98, 0), 0.02, dark, 8);
      add(content, new THREE.SphereGeometry(w * 0.07, 12, 10), acc, w * 0.3, h * 0.99, 0);
      box(content, w * 0.1, h * 0.16, d * 0.08, 0, h * 0.38, d * 0.26, acc);
      break;
    }
    case 'chafingDish': {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          rod(content, new THREE.Vector3(sx * (hw - 0.05), 0, sz * (hd - 0.05)), new THREE.Vector3(sx * (hw - 0.05), h * 0.62, sz * (hd - 0.05)), 0.014, dark, 6);
        }
      }
      box(content, w * 0.94, h * 0.2, d * 0.84, 0, h * 0.68, 0, metal);
      box(content, w * 0.8, h * 0.06, d * 0.68, 0, h * 0.82, 0, main);
      add(content, new THREE.BoxGeometry(w * 0.96, 0.018, d * 0.86), acc, 0, h * 0.95, -d * 0.12, -0.9);
      add(content, new THREE.SphereGeometry(0.028, 10, 8), dark, 0, h * 0.99, -d * 0.42);
      box(content, w * 0.2, h * 0.08, 0.03, 0, h * 0.3, d * 0.36, dark);
      add(content, new THREE.SphereGeometry(0.06, 12, 8), glow, 0, h * 0.3, d * 0.4).scale.set(1.4, 0.7, 0.6);
      break;
    }
    case 'iceBin': {
      box(content, w, h * 0.72, d, 0, h * 0.36, 0, metal);
      box(content, w + 0.03, 0.03, d + 0.03, 0, h * 0.73, 0, acc);
      box(content, w * 0.86, 0.01, d * 0.84, 0, h * 0.7, 0, soft);
      const rnd = seeded(41);
      for (let i = 0; i < 10; i += 1) {
        const ix = Math.floor(rnd() * 3);
        const iz = Math.floor(rnd() * 4);
        box(
          content,
          0.06 + rnd() * 0.02,
          0.05,
          0.06 + rnd() * 0.02,
          -w * 0.28 + ix * w * 0.28,
          h * 0.74 + rnd() * 0.02,
          -d * 0.3 + iz * d * 0.2,
          i % 2 ? glass : cream
        );
      }
      add(content, new THREE.CylinderGeometry(0.01, 0.01, w * 0.8, 6), metal, 0, h * 0.8, d * 0.2, 0, 0, Math.PI / 2);
      break;
    }
    case 'cakeStand': {
      const r = Math.min(w, d) * 0.46;
      cyl(content, r * 0.55, r * 0.62, 0.03, 0, 0.015, 0, acc, 22);
      cyl(content, 0.03, 0.036, h * 0.6, 0, h * 0.32, 0, metal, 12);
      cyl(content, r, r, 0.025, 0, h * 0.64, 0, metal, 26);
      cyl(content, r * 0.7, r * 0.7, h * 0.16, 0, h * 0.64 + h * 0.09, 0, main, 24);
      cyl(content, r * 0.46, r * 0.46, h * 0.11, 0, h * 0.64 + h * 0.22, 0, main, 24);
      add(content, new THREE.TorusGeometry(r * 0.71, 0.012, 8, 26), acc, 0, h * 0.64 + h * 0.02, 0, Math.PI / 2);
      add(content, new THREE.SphereGeometry(r * 0.12, 12, 10), acc, 0, h * 0.64 + h * 0.3, 0);
      add(content, new THREE.SphereGeometry(r * 0.95, 20, 12, 0, TAU, 0, Math.PI / 2), glass, 0, h * 0.64, 0, 0, 0, 0, false);
      break;
    }
    case 'menuBoard': {
      const boardH = h * 0.78;
      add(content, new THREE.BoxGeometry(w * 0.9, boardH, 0.04), main, 0, h * 0.55, 0, -0.12);
      box(content, w, 0.05, 0.06, 0, h * 0.12, 0.02, acc);
      box(content, w * 0.86, 0.04, 0.05, 0, h * 0.15, 0.04, acc);
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * w * 0.4, h * 0.06, -d * 0.28), new THREE.Vector3(sx * w * 0.3, h * 0.95, 0), 0.022, acc, 8);
        rod(content, new THREE.Vector3(sx * w * 0.36, h * 0.9, 0.03), new THREE.Vector3(sx * w * 0.3, h * 0.95, 0), 0.014, acc, 6);
      }
      box(content, w * 0.52, 0.028, 0.01, 0, h * 0.78, 0.075, acc);
      for (let i = 0; i < 4; i += 1) {
        box(content, w * (0.5 - i * 0.08), 0.018, 0.008, -w * 0.04, h * 0.68 - i * h * 0.12, 0.07, cream);
      }
      break;
    }
    case 'candyFloss': {
      const baseH = h * 0.5;
      box(content, w * 0.8, baseH, d * 0.72, 0, baseH / 2 + 0.08, 0, main);
      box(content, w * 0.84, 0.05, d * 0.76, 0, baseH + 0.1, 0, acc);
      for (const sx of [-1, 1]) {
        add(content, new THREE.CylinderGeometry(w * 0.16, w * 0.16, 0.05, 18), dark, sx * w * 0.34, w * 0.16, d * 0.08, 0, 0, Math.PI / 2);
      }
      rod(content, new THREE.Vector3(w * 0.4, baseH * 0.7, -d * 0.28), new THREE.Vector3(w * 0.46, baseH + h * 0.22, -d * 0.32), 0.02, metal, 8);
      cyl(content, w * 0.34, w * 0.26, h * 0.08, 0, baseH + h * 0.15, 0, metal, 22);
      const fluffY = baseH + h * 0.34;
      add(content, new THREE.SphereGeometry(w * 0.3, 16, 12), acc, 0, fluffY, 0).scale.set(1, 0.86, 1);
      add(content, new THREE.SphereGeometry(w * 0.2, 14, 10), cream, w * 0.16, fluffY + h * 0.06, d * 0.06);
      add(content, new THREE.SphereGeometry(w * 0.18, 14, 10), acc, -w * 0.18, fluffY + h * 0.05, -d * 0.08);
      for (let i = 0; i < 3; i += 1) {
        rod(content, new THREE.Vector3(-w * 0.2 + i * w * 0.2, baseH + h * 0.1, d * 0.32), new THREE.Vector3(-w * 0.24 + i * w * 0.24, h * 0.95, d * 0.36), 0.008, cream, 5);
      }
      break;
    }

    // ── Scène & spectacle ─────────────────────────────────
    case 'platform': {
      const deckH = 0.08;
      box(content, w, deckH, d, 0, h - deckH / 2, 0, main);
      box(content, w + 0.02, 0.025, 0.03, 0, h - 0.02, hd + 0.005, acc);
      for (const sx of [-1, 1]) {
        box(content, 0.03, 0.025, d, sx * (hw - 0.01), h - 0.02, 0, acc);
      }
      const legY = Math.max(0.05, h - deckH);
      const legsX = w > 1.4 ? 3 : 2;
      for (let i = 0; i < legsX; i += 1) {
        for (const sz of [-1, 1]) {
          const lx = -hw + 0.1 + ((w - 0.2) * i) / (legsX - 1);
          box(content, 0.05, legY, 0.05, lx, legY / 2, sz * (hd - 0.08), metal);
        }
      }
      box(content, w * 0.9, legY * 0.3, 0.02, 0, legY * 0.5, hd - 0.08, dark);
      break;
    }
    case 'stairs': {
      const steps = 3;
      const sw = w * 0.96;
      const stepD = d / steps;
      const stepH = h / steps;
      for (let i = 0; i < steps; i += 1) {
        const top = stepH * (i + 1);
        const z = hd - stepD * (i + 0.5);
        box(content, sw, top, stepD, 0, top / 2, z, main);
        box(content, sw + 0.02, 0.025, 0.03, 0, top - 0.012, z + stepD / 2 - 0.01, acc);
      }
      for (const sx of [-1, 1]) {
        box(content, 0.03, h, d * 0.9, sx * (hw - 0.015), h / 2, -d * 0.02, dark);
      }
      break;
    }
    case 'truss': {
      const beamY = h - 0.16;
      for (const sx of [-1, 1]) {
        const x = sx * (hw - 0.09);
        box(content, 0.12, h, 0.12, x, h / 2, 0, metal);
        for (let i = 0; i < Math.max(2, Math.round(h / 0.45)); i += 1) {
          const y0 = (h * i) / 4;
          const y1 = (h * (i + 1)) / 4;
          rod(content, new THREE.Vector3(x, y0 + 0.06, 0.09), new THREE.Vector3(x, y1 - 0.06, -0.09), 0.014, dark, 6);
          rod(content, new THREE.Vector3(x, y0 + 0.06, -0.09), new THREE.Vector3(x, y1 - 0.06, 0.09), 0.014, dark, 6);
        }
        box(content, 0.32, 0.05, d * 0.9, x, 0.025, 0, dark);
      }
      box(content, w, 0.12, 0.12, 0, beamY, 0, metal);
      const bays = Math.max(3, Math.round(w / 0.5));
      for (let i = 0; i < bays; i += 1) {
        const x0 = -hw + (w * i) / bays;
        const x1 = -hw + (w * (i + 1)) / bays;
        rod(content, new THREE.Vector3(x0 + 0.05, beamY + 0.07, 0.07), new THREE.Vector3(x1 - 0.05, beamY - 0.07, 0.07), 0.012, dark, 6);
        rod(content, new THREE.Vector3(x0 + 0.05, beamY + 0.07, -0.07), new THREE.Vector3(x1 - 0.05, beamY - 0.07, -0.07), 0.012, dark, 6);
      }
      for (let i = 0; i < 3; i += 1) {
        const fx = -w * 0.3 + i * w * 0.3;
        rod(content, new THREE.Vector3(fx, beamY - 0.04, 0), new THREE.Vector3(fx, beamY - 0.14, 0), 0.018, dark, 6);
        box(content, 0.18, 0.16, 0.18, fx, beamY - 0.26, 0, dark);
        cyl(content, 0.065, 0.07, 0.06, fx, beamY - 0.36, 0, acc, 14);
      }
      break;
    }
    case 'micStand': {
      const baseR = Math.min(w, d) * 0.44;
      cyl(content, baseR, baseR * 1.05, 0.03, 0, 0.015, 0, dark, 22);
      cyl(content, 0.016, 0.022, h * 0.86, 0, h * 0.44, 0, metal, 10);
      rod(content, new THREE.Vector3(0, h * 0.86, 0), new THREE.Vector3(w * 0.16, h * 0.99, d * 0.14), 0.016, dark, 8);
      add(content, new THREE.SphereGeometry(Math.min(0.045, w * 0.16), 14, 10), metal, w * 0.17, h, d * 0.15);
      cyl(content, 0.024, 0.024, 0.05, 0, h * 0.82, 0, acc, 10);
      break;
    }
    case 'mixer': {
      const consoleG = new THREE.Group();
      consoleG.position.set(0, h * 0.86, 0);
      consoleG.rotation.x = 0.16;
      content.add(consoleG);
      box(consoleG, w, 0.07, d * 0.8, 0, 0, 0, dark);
      box(consoleG, w * 0.96, 0.012, d * 0.74, 0, 0.04, 0, main);
      for (let r = 0; r < 2; r += 1) {
        for (let c = 0; c < 5; c += 1) {
          cyl(consoleG, 0.02, 0.02, 0.03, -w * 0.36 + c * w * 0.18, 0.06, -d * 0.14 + r * d * 0.16, r === 0 ? acc : metal, 10);
        }
      }
      box(consoleG, w * 0.86, 0.02, 0.03, 0, 0.05, d * 0.2, metal);
      for (const sx of [-1, 1]) {
        box(content, 0.05, h * 0.86, 0.05, sx * (hw - 0.08), h * 0.43, 0, dark);
        box(content, 0.07, 0.03, d * 0.8, sx * (hw - 0.08), 0.015, 0, dark);
      }
      box(content, w * 0.9, 0.05, 0.05, 0, h * 0.43, 0, dark);
      break;
    }
    case 'curtain': {
      const rodY = h - 0.04;
      add(content, new THREE.CylinderGeometry(0.024, 0.024, w + 0.12, 10), acc, 0, rodY, 0, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) {
        add(content, new THREE.SphereGeometry(0.05, 12, 10), acc, sx * (hw + 0.07), rodY, 0);
      }
      const folds = Math.max(5, Math.min(16, Math.round(w / 0.16)));
      const fw = w / folds;
      const fabricH = h - 0.12;
      for (let i = 0; i < folds; i += 1) {
        const x = -hw + fw * (i + 0.5);
        const depth = (i % 2 === 0 ? 1 : -1) * d * 0.28;
        box(content, fw * 0.9, fabricH, d * 0.42, x, fabricH / 2 + 0.02, depth, i % 3 === 0 ? main : i % 3 === 1 ? acc : main);
      }
      add(content, new THREE.TorusGeometry(w * 0.14, 0.025, 8, 20), acc, w * 0.3, h * 0.42, d * 0.16, 0, Math.PI / 2, 0);
      break;
    }
    case 'backdrop': {
      const panelH = h - 0.16;
      box(content, w, panelH, 0.05, 0, 0.12 + panelH / 2, 0, main);
      box(content, w + 0.06, 0.05, 0.07, 0, h - 0.015, 0, acc);
      for (const sx of [-1, 1]) {
        box(content, 0.05, panelH, 0.07, sx * (hw - 0.025), 0.12 + panelH / 2, 0, acc);
        rod(content, new THREE.Vector3(sx * (hw - 0.08), 0.14, -d * 0.4), new THREE.Vector3(sx * (hw - 0.08), 0.02, -d * 0.42), 0.018, dark, 6);
        box(content, 0.05, 0.04, d * 0.9, sx * (hw - 0.08), 0.02, -d * 0.12, dark);
      }
      for (let i = 1; i < 3; i += 1) {
        box(content, 0.012, panelH * 0.96, 0.055, -hw + (w * i) / 3, 0.12 + panelH / 2, 0, acc);
      }
      break;
    }
    case 'discoBall': {
      const baseR = Math.min(w, d) * 0.4;
      cyl(content, baseR, baseR * 1.08, 0.05, 0, 0.025, 0, dark, 20);
      cyl(content, 0.022, 0.026, h * 0.86, 0, h * 0.43, 0, dark, 10);
      rod(content, new THREE.Vector3(0, h * 0.84, 0), new THREE.Vector3(w * 0.3, h * 0.94, 0), 0.018, dark, 8);
      const r = Math.min(w, d) * 0.34;
      const ball = new THREE.Mesh(helpers.geo(new THREE.IcosahedronGeometry(r, 1)), metal);
      ball.position.set(w * 0.3, h * 0.94 - r * 0.86, 0);
      ball.castShadow = true;
      content.add(ball);
      cyl(content, 0.025, 0.02, 0.05, w * 0.3, h * 0.94 - 0.02, 0, dark, 8);
      break;
    }
    case 'smokeMachine': {
      const bodyH = h * 0.76;
      box(content, w, bodyH, d, 0, bodyH / 2, 0, main);
      box(content, w * 0.96, 0.05, d * 0.96, 0, bodyH + 0.025, 0, acc);
      cyl(content, 0.045, 0.055, d * 0.28, 0, h * 0.46, hd + d * 0.08, metal, 14, Math.PI / 2);
      box(content, w * 0.26, bodyH * 0.42, d * 0.3, w * 0.3, bodyH * 1.06, -d * 0.14, cream);
      add(content, new THREE.SphereGeometry(0.022, 8, 8), glow, -w * 0.32, h * 0.5, hd + 0.005);
      rod(content, new THREE.Vector3(-w * 0.28, bodyH + 0.06, 0), new THREE.Vector3(w * 0.28, bodyH + 0.06, 0), 0.012, dark, 6);
      break;
    }
    case 'logoProjector': {
      const topY = h * 0.84;
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * TAU + Math.PI / 6;
        rod(content, new THREE.Vector3(0, h * 0.34, 0), new THREE.Vector3(Math.cos(a) * w * 0.36, 0, Math.sin(a) * w * 0.36), 0.016, dark, 6);
      }
      cyl(content, 0.02, 0.026, h * 0.52, 0, h * 0.34, 0, metal, 10);
      box(content, w * 0.5, h * 0.1, w * 0.5, 0, topY, 0, dark);
      add(content, new THREE.CylinderGeometry(w * 0.16, w * 0.2, d * 0.34, 18), dark, 0, h * 0.97, d * 0.1, 1.05);
      add(content, new THREE.CylinderGeometry(w * 0.13, w * 0.13, 0.02, 18), glow, 0, h * 0.97 + 0.1, d * 0.22, 1.05);
      rod(content, new THREE.Vector3(-w * 0.24, topY, 0), new THREE.Vector3(w * 0.24, topY, 0), 0.014, metal, 6);
      break;
    }
    case 'projectionScreen': {
      const caseY = h * 0.9;
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * TAU + Math.PI / 6;
        rod(content, new THREE.Vector3(0, caseY * 0.8, 0), new THREE.Vector3(Math.cos(a) * w * 0.24, 0, Math.sin(a) * d * 0.5), 0.016, dark, 6);
      }
      add(content, new THREE.CylinderGeometry(0.055, 0.055, w * 0.98, 12), metal, 0, caseY, 0, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) {
        add(content, new THREE.SphereGeometry(0.06, 12, 8), dark, sx * w * 0.5, caseY, 0);
      }
      const scrH = caseY - 0.16;
      box(content, w * 0.92, scrH, 0.012, 0, 0.14 + scrH / 2, 0.03, cream);
      box(content, w * 0.94, 0.04, 0.04, 0, 0.12, 0.03, dark);
      box(content, w * 0.92, 0.02, 0.02, 0, 0.14 + scrH, 0.03, dark);
      break;
    }
    case 'gazebo': {
      const postT = Math.min(0.09, w * 0.045);
      const eaveY = h * 0.78;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          box(content, postT, eaveY, postT, sx * (hw - postT), eaveY / 2, sz * (hd - postT), acc);
          box(content, postT * 1.8, 0.05, postT * 1.8, sx * (hw - postT), 0.025, sz * (hd - postT), dark);
        }
      }
      for (const sz of [-1, 1]) {
        box(content, w, postT * 0.9, postT * 0.7, 0, eaveY - postT * 0.4, sz * (hd - postT), acc);
      }
      for (const sx of [-1, 1]) {
        box(content, postT * 0.7, postT * 0.9, d, sx * (hw - postT), eaveY - postT * 0.4, 0, acc);
      }
      const roofR = Math.hypot(w, d) / 2;
      const roofH = Math.max(0.3, h - eaveY);
      const roofMat = helpers.mat(new THREE.MeshStandardMaterial({ color: new THREE.Color(primaryColorFor(item)), roughness: 0.82, metalness: 0.02, side: THREE.DoubleSide }));
      add(content, new THREE.ConeGeometry(roofR, roofH, 4, 1), roofMat, 0, eaveY + roofH / 2, 0, 0, Math.PI / 4, 0);
      add(content, new THREE.SphereGeometry(postT * 0.55, 10, 8), acc, 0, h + postT * 0.3, 0);
      break;
    }
    case 'marquee': {
      const r = Math.hypot(w, d) / 2;
      const eaveY = h * 0.68;
      const roofH = h - eaveY;
      const postT = Math.max(0.07, Math.min(0.14, w * 0.025));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          cyl(content, postT * 0.6, postT * 0.7, eaveY, sx * (hw - postT * 1.2), eaveY / 2, sz * (hd - postT * 1.2), acc, 10);
        }
      }
      box(content, postT * 2.4, 0.08, postT * 2.4, 0, 0.04, 0, dark);
      cyl(content, postT * 0.45, postT * 0.55, h - 0.2, 0, (h - 0.2) / 2, 0, acc, 10);
      const canvas = helpers.mat(new THREE.MeshStandardMaterial({ color: new THREE.Color(primaryColorFor(item)), roughness: 0.88, metalness: 0.01, side: THREE.DoubleSide }));
      add(content, new THREE.ConeGeometry(r * 1.02, roofH, 14, 1, true), canvas, 0, eaveY + roofH / 2, 0);
      const valance = helpers.mat(new THREE.MeshStandardMaterial({ color: new THREE.Color(accentColorFor(item)), roughness: 0.8, metalness: 0.02, side: THREE.DoubleSide }));
      add(content, new THREE.CylinderGeometry(r * 0.97, r * 0.97, h * 0.09, 14, 1, true), valance, 0, eaveY - h * 0.03, 0);
      add(content, new THREE.ConeGeometry(postT * 1.4, postT * 2.2, 8), valance, 0, h + postT * 1.1, 0);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        rod(content, new THREE.Vector3(0, h * 0.84, 0), new THREE.Vector3(Math.cos(a) * r * 0.92, eaveY, Math.sin(a) * r * 0.92), 0.02, acc, 6);
      }
      break;
    }
    case 'cornhole': {
      const boardG = new THREE.Group();
      boardG.position.set(0, h * 0.72, 0);
      boardG.rotation.x = -0.26;
      content.add(boardG);
      box(boardG, w, 0.05, d, 0, 0, 0, main);
      box(boardG, w * 0.94, 0.02, d * 0.14, 0, 0.035, -d * 0.42, acc);
      add(boardG, new THREE.CylinderGeometry(w * 0.17, w * 0.17, 0.025, 24), dark, 0, -0.001, -d * 0.16, Math.PI / 2);
      add(boardG, new THREE.TorusGeometry(w * 0.17, 0.012, 8, 26), acc, 0, 0.02, -d * 0.16, Math.PI / 2);
      for (const sx of [-1, 1]) {
        box(content, 0.045, h * 0.72, 0.045, sx * (hw - 0.05), h * 0.36, -hd + 0.16, dark);
        box(content, 0.045, h * 0.95, 0.045, sx * (hw - 0.05), h * 0.47, hd - 0.12, acc);
      }
      box(content, w * 0.86, 0.05, 0.05, 0, h * 0.72, -hd * 0.36, dark);
      break;
    }
    case 'jenga': {
      const layers = Math.max(6, Math.round(h / 0.09));
      const blockH = (h / layers) * 0.92;
      const len = Math.min(w, d) * 0.92;
      const bw = len / 3;
      const rnd = seeded(17);
      for (let l = 0; l < layers; l += 1) {
        const y = blockH * (l + 0.5) + l * blockH * 0.06;
        const along = l % 2 === 0;
        for (let i = 0; i < 3; i += 1) {
          const off = (i - 1) * (bw * 1.02);
          const jitter = (rnd() - 0.5) * 0.02;
          const mat = (l + i) % 3 === 0 ? acc : main;
          if (along) {
            const geo = cachedGeometry(`jenga-a-${len.toFixed(2)}-${blockH.toFixed(3)}-${bw.toFixed(2)}`, () => new THREE.BoxGeometry(len, blockH, bw * 0.94));
            add(content, geo, mat, jitter, y, off);
          } else {
            const geo = cachedGeometry(`jenga-b-${len.toFixed(2)}-${blockH.toFixed(3)}-${bw.toFixed(2)}`, () => new THREE.BoxGeometry(bw * 0.94, blockH, len));
            add(content, geo, mat, off, y, jitter);
          }
        }
      }
      break;
    }
    case 'photobooth': {
      box(content, w, 0.06, d, 0, 0.03, 0, dark);
      box(content, w, h * 0.92, d * 0.07, 0, h * 0.5, -hd + d * 0.05, main);
      box(content, w * 0.94, h * 0.86, d * 0.04, 0, h * 0.5, -hd + d * 0.1, acc);
      for (const sx of [-1, 1]) {
        box(content, w * 0.06, h * 0.86, d * 0.55, sx * (hw - w * 0.04), h * 0.5, -hd + d * 0.28, acc);
        cyl(content, 0.016, 0.016, h * 0.84, sx * (hw - w * 0.04), h * 0.5, hd - d * 0.12, metal, 8);
      }
      box(content, w * 0.72, 0.05, 0.05, 0, h * 0.94, hd - d * 0.12, acc);
      rod(content, new THREE.Vector3(0, 0, hd - d * 0.2), new THREE.Vector3(0, h * 0.56, hd - d * 0.2), 0.018, dark, 8);
      box(content, w * 0.22, h * 0.1, d * 0.12, 0, h * 0.62, hd - d * 0.2, dark);
      add(content, new THREE.CylinderGeometry(w * 0.07, w * 0.08, 0.05, 18), dark, 0, h * 0.63, hd - d * 0.14, Math.PI / 2);
      add(content, new THREE.TorusGeometry(w * 0.16, 0.025, 10, 28), glow, 0, h * 0.65, hd - d * 0.26);
      break;
    }
    case 'arcade': {
      const baseH = h * 0.46;
      box(content, w, baseH, d, 0, baseH / 2, 0, main);
      box(content, w * 0.14, baseH * 0.7, 0.015, -hw + w * 0.08, baseH * 0.5, hd + 0.008, acc);
      box(content, w * 0.14, baseH * 0.7, 0.015, hw - w * 0.08, baseH * 0.5, hd + 0.008, acc);
      add(content, new THREE.BoxGeometry(w, h * 0.08, d * 0.5), main, 0, baseH + h * 0.06, d * 0.2, -0.42);
      box(content, w * 0.9, 0.03, d * 0.12, 0, baseH + h * 0.1, d * 0.46, acc);
      rod(content, new THREE.Vector3(-w * 0.18, baseH + h * 0.11, d * 0.44), new THREE.Vector3(-w * 0.18, baseH + h * 0.2, d * 0.4), 0.014, dark, 6);
      add(content, new THREE.SphereGeometry(w * 0.05, 10, 8), acc, -w * 0.18, baseH + h * 0.21, d * 0.4);
      for (let i = 0; i < 3; i += 1) {
        cyl(content, w * 0.035, w * 0.035, 0.02, w * 0.04 + i * w * 0.12, baseH + h * 0.115, d * 0.43, i % 2 ? glow : acc, 10);
      }
      const topH = h - baseH - h * 0.12;
      box(content, w, topH, d * 0.62, 0, baseH + h * 0.12 + topH / 2, -d * 0.16, main);
      box(content, w * 0.78, topH * 0.62, 0.02, 0, baseH + h * 0.14 + topH * 0.54, -d * 0.16 + d * 0.32, dark);
      box(content, w * 0.66, topH * 0.46, 0.012, 0, baseH + h * 0.14 + topH * 0.56, -d * 0.16 + d * 0.33, glow);
      box(content, w * 1.02, h * 0.07, d * 0.36, 0, h - h * 0.04, -d * 0.1, acc);
      break;
    }
    case 'pingPong': {
      const topY = h;
      const topH = Math.min(0.06, h * 0.09);
      box(content, w, topH, d, 0, topY - topH / 2, 0, main);
      const lineT = 0.025;
      box(content, w, 0.004, lineT, 0, topY + 0.002, hd - lineT, cream);
      box(content, w, 0.004, lineT, 0, topY + 0.002, -hd + lineT, cream);
      box(content, lineT, 0.004, d, 0, topY + 0.002, 0, cream);
      const netMat = getMat('#f4f4f0', { rough: 0.9, metal: 0, transparent: true, opacity: 0.82 });
      box(content, 0.012, 0.16, d * 0.98, 0, topY + 0.08, 0, netMat);
      for (const sz of [-1, 1]) {
        cyl(content, 0.014, 0.014, 0.19, 0, topY + 0.095, sz * (hd - 0.02), dark, 8);
      }
      const legH = Math.max(0.2, topY - topH);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          rod(content, new THREE.Vector3(sx * w * 0.4, topY - topH, sz * d * 0.3), new THREE.Vector3(sx * w * 0.44, 0, sz * d * 0.36), 0.022, dark, 8);
        }
        box(content, w * 0.06, 0.035, d * 0.6, sx * w * 0.42, legH * 0.42, 0, dark);
      }
      box(content, 0.035, 0.035, d * 0.66, 0, legH * 0.5, 0, dark);
      break;
    }
    case 'prizeWheel': {
      const wheelR = Math.min(w, h * 0.72) * 0.46;
      const cy = Math.max(wheelR + 0.12, h * 0.62);
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * w * 0.26, 0, hd * 0.5), new THREE.Vector3(sx * w * 0.12, cy, 0), 0.026, dark, 8);
        rod(content, new THREE.Vector3(sx * w * 0.26, 0, -hd * 0.5), new THREE.Vector3(sx * w * 0.12, cy, 0), 0.026, dark, 8);
        box(content, w * 0.06, 0.05, d * 0.95, sx * w * 0.26, 0.025, 0, dark);
      }
      const hubMat = acc;
      add(content, new THREE.TorusGeometry(wheelR, 0.035, 10, 40), main, 0, cy, 0.02);
      const wedges = 8;
      for (let i = 0; i < wedges; i += 1) {
        const a = (i / wedges) * TAU;
        const wm = i % 3 === 0 ? acc : i % 3 === 1 ? cream : i % 3 === 2 ? main : glow;
        const blade = new THREE.Mesh(
          helpers.geo(new THREE.BoxGeometry(wheelR * 0.86, 0.16, 0.03)),
          wm
        );
        blade.position.set(Math.cos(a) * wheelR * 0.45, cy + Math.sin(a) * wheelR * 0.45, 0.02);
        blade.rotation.z = a;
        blade.castShadow = true;
        content.add(blade);
      }
      add(content, new THREE.CylinderGeometry(wheelR * 0.16, wheelR * 0.16, 0.08, 20), hubMat, 0, cy, 0.06, Math.PI / 2);
      add(content, new THREE.ConeGeometry(wheelR * 0.12, wheelR * 0.3, 4), acc, 0, cy + wheelR + 0.05, 0.04, Math.PI);
      break;
    }

    // ── Extérieur & circulation ───────────────────────────
    case 'vauban': {
      const bar = 0.045;
      for (const sx of [-1, 1]) {
        box(content, 0.05, h, 0.05, sx * (hw - 0.03), h / 2, 0, metal);
        for (const sz of [-1, 1]) {
          box(content, 0.07, 0.035, d * 0.44, sx * (hw - 0.03), 0.018, sz * d * 0.22, dark);
        }
      }
      box(content, w, bar, bar, 0, h - bar / 2, 0, main);
      box(content, w, bar, bar, 0, h * 0.18, 0, main);
      rod(content, new THREE.Vector3(-hw + 0.05, h * 0.2, 0), new THREE.Vector3(hw - 0.05, h - bar, 0), bar * 0.42, acc, 8);
      rod(content, new THREE.Vector3(-hw + 0.05, h - bar, 0), new THREE.Vector3(hw - 0.05, h * 0.2, 0), bar * 0.42, acc, 8);
      break;
    }
    case 'bollard': {
      const r = Math.min(w, d) * 0.42;
      cyl(content, r * 1.15, r * 1.25, h * 0.08, 0, h * 0.04, 0, dark, 18);
      cyl(content, r * 0.86, r, h * 0.86, 0, h * 0.5, 0, main, 18);
      cyl(content, r * 0.9, r * 0.9, h * 0.09, 0, h * 0.78, 0, acc, 18);
      add(content, new THREE.SphereGeometry(r * 0.86, 16, 10), main, 0, h * 0.93, 0).scale.set(1, 0.5, 1);
      break;
    }
    case 'streetLamp': {
      const baseR = Math.min(w, d) * 0.3;
      cyl(content, baseR, baseR * 1.15, 0.12, 0, 0.06, 0, dark, 16);
      cyl(content, Math.min(0.06, w * 0.1), Math.min(0.075, w * 0.12), h * 0.86, 0, h * 0.43, 0, main, 12);
      rod(content, new THREE.Vector3(0, h * 0.86, 0), new THREE.Vector3(0, h * 0.95, d * 0.28), 0.03, main, 10);
      rod(content, new THREE.Vector3(0, h * 0.95, d * 0.28), new THREE.Vector3(0, h * 0.93, d * 0.46), 0.028, main, 10);
      box(content, 0.16, 0.07, d * 0.26, 0, h * 0.92, d * 0.38, dark);
      box(content, 0.12, 0.03, d * 0.2, 0, h * 0.88, d * 0.38, glow);
      add(content, new THREE.SphereGeometry(0.09, 12, 10), glow, 0, h * 0.86, d * 0.38).scale.set(1.2, 0.5, 1.6);
      break;
    }
    case 'decking': {
      const baseH = Math.max(0.01, h * 0.35);
      box(content, w, baseH, d, 0, baseH / 2, 0, dark);
      const alongX = item.deckDirection === 'x';
      const span = alongX ? w : d;
      const planks = Math.max(4, Math.min(30, Math.round(span / 0.14)));
      const pd = span / planks;
      for (let i = 0; i < planks; i += 1) {
        if (alongX) {
          box(content, pd * 0.86, h - baseH, d, -hw + pd * (i + 0.5), baseH + (h - baseH) / 2, 0, i % 4 === 0 ? acc : main);
        } else {
          box(content, w, h - baseH, pd * 0.86, 0, baseH + (h - baseH) / 2, -hd + pd * (i + 0.5), i % 4 === 0 ? acc : main);
        }
      }
      for (const sz of [-1, 1]) {
        box(content, w, h * 0.2, 0.03, 0, h + h * 0.05, sz * (hd - 0.015), acc);
      }
      break;
    }
    case 'gravel': {
      box(content, w, h, d, 0, h / 2, 0, acc);
      const rnd = seeded(97);
      const density = item.gravelDensity === 'low' ? 0.55 : item.gravelDensity === 'high' ? 1.55 : 1;
      const pebbles = Math.max(12, Math.min(150, Math.round(((w * d) / 0.035) * density)));
      const lots = new Map<THREE.Material, InstanceTransform[]>();
      for (let i = 0; i < pebbles; i += 1) {
        const px = (rnd() - 0.5) * w * 0.96;
        const pz = (rnd() - 0.5) * d * 0.96;
        const r = 0.02 + rnd() * 0.035;
        const mat = i % 5 === 0 ? cream : i % 7 === 0 ? main : metal;
        const list = lots.get(mat) ?? [];
        list.push({ x: px, y: h + r * 0.25, z: pz, ry: rnd() * TAU, sx: r * 1.2, sy: r * 0.5, sz: r });
        lots.set(mat, list);
      }
      const pebbleGeo = cachedGeometry('gravel-pebble', () => new THREE.SphereGeometry(1, 6, 4));
      lots.forEach((list, mat) => {
        const im = makeInstanced(pebbleGeo, mat, list);
        if (im) content.add(im);
      });
      break;
    }
    case 'slabs': {
      const gap = 0.04;
      box(content, w, h * 0.4, d, 0, h * 0.2, 0, acc);
      const sw = Math.max(0.3, Math.min(0.8, w / Math.max(1, Math.round(w / 0.6))));
      const sd = sw;
      const cols = Math.max(1, Math.round(w / sw));
      const rows = Math.max(1, Math.round(d / sd));
      for (let r = 0; r < rows; r += 1) {
        const stagger = Math.max(0, Math.min(1, item.slabOffset ?? 0.5));
        const offset = r % 2 ? sw * stagger : 0;
        for (let c = -1; c <= cols; c += 1) {
          const x0 = -hw + c * sw + offset;
          const x = Math.min(hw - sw / 2, Math.max(-hw + sw / 2, x0 + sw / 2));
          if (x0 + sw > hw + 0.001 || x0 < -hw - 0.001) continue;
          box(content, sw - gap, h * 0.62, sd - gap, x, h * 0.6, -hd + sd * (r + 0.5), main);
        }
      }
      break;
    }
    case 'curb': {
      box(content, w, h * 0.86, d, 0, h * 0.43, 0, main);
      box(content, w, h * 0.18, d * 1.05, 0, h * 0.94, 0, acc);
      const joints = Math.max(2, Math.round(w / 1.0));
      for (let i = 1; i < joints; i += 1) {
        box(content, 0.025, h * 0.84, d * 1.01, -hw + (w * i) / joints, h * 0.43, 0, dark);
      }
      if (item.curbRound) {
        const r = d / 2;
        for (const sx of [-1, 1]) {
          cyl(content, r, r, h * 0.86, sx * hw, h * 0.43, 0, main, 18);
          cyl(content, r * 1.05, r * 1.05, h * 0.18, sx * hw, h * 0.94, 0, acc, 18);
        }
      }
      break;
    }
    case 'fountain': {
      const r = Math.min(w, d) * 0.48;
      cyl(content, r, r * 1.04, h * 0.24, 0, h * 0.12, 0, main, 34);
      add(content, new THREE.TorusGeometry(r * 0.98, 0.045, 10, 40), acc, 0, h * 0.24, 0, Math.PI / 2);
      cyl(content, r * 0.86, r * 0.86, 0.02, 0, h * 0.22, 0, getMat(item.accent, { rough: 0.16, metal: 0.4 }), 34);
      cyl(content, r * 0.16, r * 0.22, h * 0.4, 0, h * 0.42, 0, main, 18);
      cyl(content, r * 0.42, r * 0.2, h * 0.09, 0, h * 0.65, 0, main, 26);
      cyl(content, r * 0.36, r * 0.36, 0.015, 0, h * 0.7, 0, getMat(item.accent, { rough: 0.16, metal: 0.4 }), 26);
      cyl(content, 0.03, 0.05, h * 0.22, 0, h * 0.8, 0, getMat('#e8f6ff', { rough: 0.2, metal: 0.05, transparent: true, opacity: 0.7 }), 12);
      add(content, new THREE.SphereGeometry(0.06, 10, 8), getMat('#e8f6ff', { rough: 0.2, metal: 0.05, transparent: true, opacity: 0.75 }), 0, h * 0.93, 0);
      break;
    }
    case 'roadSign': {
      const poleH = h * 0.86;
      cyl(content, 0.115, 0.135, 0.035, 0, 0.0175, 0, dark, 18);
      cyl(content, 0.025, 0.032, poleH, 0, poleH / 2, 0, metal, 12);
      const r = Math.min(w * 0.46, h * 0.22);
      const faceZ = d * 0.12;
      add(content, new THREE.CylinderGeometry(r, r, 0.03, 28), main, 0, h * 0.8, faceZ, Math.PI / 2);
      add(content, new THREE.TorusGeometry(r * 0.98, 0.03, 8, 32), acc, 0, h * 0.8, faceZ + 0.012);
      box(content, r * 0.9, r * 0.12, 0.02, 0, h * 0.8, faceZ + 0.03, acc);
      box(content, r * 1.24, 0.028, 0.02, 0, h * 0.8, faceZ + 0.03, acc);
      box(content, w * 0.82, h * 0.14, 0.025, 0, h * 0.56, faceZ, main);
      box(content, w * 0.64, 0.03, 0.01, 0, h * 0.585, faceZ + 0.016, dark);
      box(content, w * 0.5, 0.025, 0.01, 0, h * 0.54, faceZ + 0.016, dark);
      break;
    }

    // ── Végétal ───────────────────────────────────────────
    case 'bananaTree': {
      const potH = h * 0.16;
      cyl(content, hw * 0.56, hw * 0.44, potH, 0, potH / 2, 0, main, 22);
      cyl(content, hw * 0.5, hw * 0.5, 0.03, 0, potH - 0.015, 0, dark, 22);
      cyl(content, 0.055, 0.09, h * 0.62, 0, potH + (h * 0.62) / 2, 0, dark, 12);
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * TAU;
        const len = h * (i % 2 === 0 ? 0.4 : 0.32);
        const geo = helpers.geo(new THREE.BoxGeometry(w * 0.16, 0.02, len));
        geo.translate(0, 0, len / 2);
        const leaf = new THREE.Mesh(geo, acc);
        leaf.position.set(0, potH + h * 0.6, 0);
        leaf.rotation.order = 'YXZ';
        leaf.rotation.y = a;
        leaf.rotation.x = 0.5 + (i % 3) * 0.1;
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        content.add(leaf);
        const stem = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(w * 0.03, 0.03, len * 0.55)), main);
        stem.position.copy(leaf.position);
        stem.rotation.order = 'YXZ';
        stem.rotation.y = a;
        stem.rotation.x = 0.15;
        stem.castShadow = true;
        content.add(stem);
      }
      break;
    }
    case 'bamboo': {
      const potH = h * 0.14;
      box(content, w * 0.86, potH, d * 0.86, 0, potH / 2, 0, main);
      box(content, w * 0.78, 0.03, d * 0.78, 0, potH - 0.01, 0, dark);
      const rnd = seeded(33);
      const canes = 7;
      for (let i = 0; i < canes; i += 1) {
        const px = (rnd() - 0.5) * w * 0.56;
        const pz = (rnd() - 0.5) * d * 0.56;
        const ch = h * (0.68 + rnd() * 0.26);
        cyl(content, w * 0.02, w * 0.026, ch, px, potH + ch / 2, pz, acc, 8);
        for (let k = 1; k <= 3; k += 1) {
          add(content, new THREE.TorusGeometry(w * 0.024, 0.007, 6, 12), main, px, potH + (ch * k) / 4, pz, Math.PI / 2);
        }
        for (let l = 0; l < 3; l += 1) {
          box(content, w * 0.16, 0.015, 0.035, px + (l - 1) * w * 0.08, potH + ch * (0.72 + l * 0.08), pz, acc, (l - 1) * 0.7);
        }
      }
      break;
    }
    case 'oliveTree': {
      const potH = h * 0.16;
      cyl(content, hw * 0.52, hw * 0.42, potH, 0, potH / 2, 0, main, 20);
      cyl(content, hw * 0.46, hw * 0.46, 0.025, 0, potH - 0.012, 0, dark, 20);
      add(content, new THREE.CylinderGeometry(hw * 0.08, hw * 0.13, h * 0.5, 10), dark, 0, potH + h * 0.24, 0, 0.08, 0, 0.1);
      rod(content, new THREE.Vector3(0, potH + h * 0.4, 0), new THREE.Vector3(-hw * 0.34, potH + h * 0.56, d * 0.06), 0.035, dark, 8);
      rod(content, new THREE.Vector3(0, potH + h * 0.42, 0), new THREE.Vector3(hw * 0.3, potH + h * 0.58, -d * 0.08), 0.03, dark, 8);
      const foliage: Array<[number, number, number, number]> = [
        [0, 0.68, 0, 0.34],
        [-0.26, 0.62, 0.08, 0.24],
        [0.26, 0.64, -0.06, 0.26],
        [0.04, 0.8, 0.02, 0.22]
      ];
      for (const [fx, fy, fz, fr] of foliage) {
        add(content, new THREE.SphereGeometry(Math.min(w, d) * fr * 0.6, 14, 10), acc, fx * w, potH + h * fy, fz * d).scale.set(1.15, 0.72, 1.1);
      }
      break;
    }
    case 'ficus': {
      const potH = h * 0.18;
      cyl(content, hw * 0.5, hw * 0.4, potH, 0, potH / 2, 0, main, 22);
      cyl(content, 0.045, 0.07, h * 0.5, 0, potH + h * 0.25, 0, dark, 10);
      const clumps: Array<[number, number, number, number]> = [
        [0, 0.66, 0, 0.4],
        [-0.24, 0.56, 0.1, 0.28],
        [0.22, 0.58, -0.12, 0.3],
        [0.02, 0.82, 0.04, 0.26],
        [-0.08, 0.72, -0.2, 0.24]
      ];
      for (const [fx, fy, fz, fr] of clumps) {
        add(content, new THREE.SphereGeometry(Math.min(w, d) * fr * 0.62, 14, 10), acc, fx * w, potH + h * fy, fz * d).scale.set(1, 0.82, 1);
      }
      break;
    }
    case 'cactus': {
      const potH = h * 0.26;
      cyl(content, hw * 0.56, hw * 0.44, potH, 0, potH / 2, 0, main, 20);
      cyl(content, hw * 0.48, hw * 0.48, 0.03, 0, potH - 0.015, 0, dark, 20);
      const colH = h * 0.66;
      cyl(content, hw * 0.24, hw * 0.28, colH, 0, potH + colH / 2 - 0.02, 0, acc, 14);
      add(content, new THREE.SphereGeometry(hw * 0.24, 14, 8), acc, 0, potH + colH - 0.02, 0).scale.set(1, 0.5, 1);
      for (const sx of [-1, 1]) {
        const armH = h * 0.24;
        const ay = potH + colH * (sx < 0 ? 0.5 : 0.62);
        rod(content, new THREE.Vector3(0, ay, 0), new THREE.Vector3(sx * hw * 0.6, ay, 0), 0.06, acc, 10);
        cyl(content, hw * 0.17, hw * 0.19, armH, sx * hw * 0.6, ay + armH / 2, 0, acc, 12);
        add(content, new THREE.SphereGeometry(hw * 0.17, 12, 8), acc, sx * hw * 0.6, ay + armH, 0).scale.set(1, 0.5, 1);
      }
      add(content, new THREE.SphereGeometry(hw * 0.12, 10, 8), cream, 0, potH + colH + 0.02, 0);
      add(content, new THREE.SphereGeometry(hw * 0.06, 8, 6), main, 0, potH + colH + 0.03, 0);
      break;
    }
    case 'grasses': {
      const potH = h * 0.2;
      box(content, w, potH, d, 0, potH / 2, 0, main);
      box(content, w * 0.92, 0.025, d * 0.86, 0, potH - 0.01, 0, dark);
      const rnd = seeded(53);
      const blades = 16;
      for (let i = 0; i < blades; i += 1) {
        const px = (rnd() - 0.5) * w * 0.8;
        const pz = (rnd() - 0.5) * d * 0.7;
        const bh = h * (0.55 + rnd() * 0.26);
        const lean = (rnd() - 0.5) * 0.5;
        const blade = new THREE.Mesh(helpers.geo(new THREE.ConeGeometry(0.022, bh, 5)), i % 3 === 0 ? main : acc);
        blade.position.set(px, potH + bh / 2, pz);
        blade.rotation.z = lean;
        blade.rotation.x = (rnd() - 0.5) * 0.4;
        blade.castShadow = true;
        content.add(blade);
        add(content, new THREE.SphereGeometry(0.035, 6, 5), i % 4 === 0 ? acc : main, px + lean * bh * 0.4, potH + bh, pz).scale.set(1, 2, 1);
      }
      break;
    }
    case 'greenWall': {
      const frameT = 0.05;
      box(content, w, h, d * 0.5, 0, h / 2, 0, main);
      box(content, w - frameT * 2, h - frameT * 2, 0.03, 0, h / 2, d * 0.26, dark);
      const cols = Math.max(3, Math.min(12, Math.round(w / 0.28)));
      const rows = Math.max(3, Math.min(12, Math.round(h / 0.3)));
      const rnd = seeded(71);
      const leafA = acc;
      const leafB = getMat(item.accent, { rough: 0.8, metal: 0.02 });
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cx = -hw + frameT + ((w - frameT * 2) * (c + 0.5)) / cols + (rnd() - 0.5) * 0.06;
          const cy = frameT + ((h - frameT * 2) * (r + 0.5)) / rows + (rnd() - 0.5) * 0.06;
          const rad = Math.min(w / cols, h / rows) * (0.48 + rnd() * 0.2);
          const leafGeo = cachedGeometry(`greenleaf-${rad.toFixed(2)}`, () => new THREE.SphereGeometry(rad, 8, 6));
          add(content, leafGeo, (r + c) % 2 ? leafA : leafB, cx, cy, d * 0.3 + rnd() * 0.05).scale.set(1, 0.9, 0.62);
        }
      }
      box(content, w * 0.96, 0.05, d * 0.7, 0, 0.025, 0, metal);
      break;
    }
    case 'trailingPlant': {
      const topY = h * 0.62;
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * TAU + Math.PI / 6;
        rod(content, new THREE.Vector3(Math.cos(a) * w * 0.22, 0, Math.sin(a) * w * 0.22), new THREE.Vector3(0, topY, 0), 0.02, dark, 6);
      }
      cyl(content, hw * 0.5, hw * 0.36, h * 0.2, 0, topY + h * 0.1, 0, main, 20);
      add(content, new THREE.TorusGeometry(hw * 0.48, 0.02, 8, 22), acc, 0, topY + h * 0.02, 0, Math.PI / 2);
      add(content, new THREE.SphereGeometry(Math.min(w, d) * 0.34, 14, 10), acc, 0, topY + h * 0.24, 0).scale.set(1, 0.8, 1);
      const rnd = seeded(87);
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * TAU;
        const len = h * (0.3 + rnd() * 0.22);
        const vx = Math.cos(a) * hw * 0.46;
        const vz = Math.sin(a) * hd * 0.46;
        rod(content, new THREE.Vector3(vx, topY, vz), new THREE.Vector3(vx * 1.12, topY - len, vz * 1.12), 0.012, acc, 6);
        for (let k = 1; k <= 3; k += 1) {
          add(content, new THREE.SphereGeometry(0.045, 7, 5), acc, vx * (1 + 0.04 * k), topY - (len * k) / 3.4, vz * (1 + 0.04 * k)).scale.set(1, 0.55, 1);
        }
      }
      break;
    }
    case 'hedge': {
      const rnd = seeded(29);
      box(content, w * 0.94, h * 0.28, d * 0.7, 0, h * 0.14, 0, dark);
      const cols = Math.max(2, Math.round(w / 0.3));
      const rows = Math.max(2, Math.round(h / 0.3));
      for (let c = 0; c < cols; c += 1) {
        for (let r = 0; r < rows; r += 1) {
          const cx = -hw + (w * (c + 0.5)) / cols + (rnd() - 0.5) * 0.06;
          const cy = (h * (r + 0.55)) / rows;
          const rad = Math.min(w / cols, h / rows) * (0.62 + rnd() * 0.22);
          const mat = (r + c) % 4 === 0 ? acc : r % 2 ? main : acc;
          add(content, new THREE.SphereGeometry(rad, 9, 7), mat, cx, cy, (rnd() - 0.5) * d * 0.24).scale.set(1, 0.92, d / Math.max(0.2, h) * 0.62);
        }
      }
      break;
    }
    case 'bush': {
      const rnd = seeded(61);
      cyl(content, 0.04, 0.055, h * 0.3, 0, h * 0.15, 0, acc, 8);
      const blobs: Array<[number, number, number, number]> = [
        [0, 0.55, 0, 0.44],
        [-0.24, 0.46, 0.12, 0.3],
        [0.24, 0.48, -0.1, 0.32],
        [-0.06, 0.72, -0.12, 0.28],
        [0.12, 0.7, 0.16, 0.26]
      ];
      for (const [bx, by, bz, br] of blobs) {
        add(content, new THREE.SphereGeometry(Math.min(w, d) * br * 0.62, 12, 9), rnd() > 0.55 ? acc : main, bx * w, h * by, bz * d).scale.set(1, 0.86, 1);
      }
      break;
    }
    case 'hangingPlanter': {
      const poleX = -hw + 0.05;
      cyl(content, Math.min(w, d) * 0.3, Math.min(w, d) * 0.34, 0.05, poleX, 0.025, 0, dark, 18);
      cyl(content, 0.025, 0.032, h * 0.94, poleX, h * 0.47, 0, dark, 10);
      rod(content, new THREE.Vector3(poleX, h * 0.9, 0), new THREE.Vector3(w * 0.16, h * 0.96, 0), 0.022, dark, 8);
      const px = w * 0.16;
      for (let i = 0; i < 3; i += 1) {
        const a = (i / 3) * TAU;
        rod(content, new THREE.Vector3(px, h * 0.95, 0), new THREE.Vector3(px + Math.cos(a) * (w * 0.26), h * 0.62, Math.sin(a) * w * 0.26), 0.008, metal, 5);
      }
      cyl(content, w * 0.3, w * 0.22, h * 0.16, px, h * 0.55, 0, main, 18);
      add(content, new THREE.SphereGeometry(w * 0.34, 14, 10), acc, px, h * 0.68, 0).scale.set(1, 0.7, 1);
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * TAU + 0.4;
        rod(content, new THREE.Vector3(px + Math.cos(a) * w * 0.26, h * 0.5, Math.sin(a) * w * 0.26), new THREE.Vector3(px + Math.cos(a) * w * 0.34, h * 0.3, Math.sin(a) * w * 0.34), 0.01, acc, 5);
      }
      break;
    }

    // ── Déco murale & signalétique ────────────────────────
    case 'frames': {
      box(content, w * 0.94, 0.05, d * 0.66, 0, 0.025, 0, dark);
      const items: Array<[number, number, number, number, number]> = [
        [-w * 0.3, h * 0.62, w * 0.3, h * 0.44, 0],
        [0, h * 0.56, w * 0.38, h * 0.56, 0.02],
        [w * 0.32, h * 0.52, w * 0.22, h * 0.34, 0]
      ];
      for (const [fx, fy, fw, fh, fz] of items) {
        box(content, fw, fh, 0.035, fx, fy, fz, main);
        box(content, fw * 0.8, fh * 0.82, 0.012, fx, fy, fz + 0.026, cream);
        box(content, fw * 0.52, fh * 0.46, 0.008, fx, fy + fh * 0.04, fz + 0.034, acc);
        box(content, fw * 0.3, fh * 0.12, 0.008, fx - fw * 0.12, fy - fh * 0.24, fz + 0.034, dark);
        box(content, 0.02, h * 0.1, 0.02, fx, fy - fh / 2 - h * 0.04, fz, dark);
      }
      break;
    }
    case 'neon': {
      const raw = (item.brandText || 'OUVERT').trim().toUpperCase();
      const textW = w * 0.88;
      const textH = h * 0.62;
      const assets = getExtrudedTextAssets(raw, {
        width: textW,
        height: textH,
        color: item.color,
        luminous: true
      });
      const baseY = Math.max(0.06, h * 0.08);
      box(content, w * 0.9, baseY, d * 0.5, 0, baseY / 2, 0, acc);
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * w * 0.36, baseY, 0), new THREE.Vector3(sx * w * 0.36, h * 0.42, 0), 0.014, metal, 6);
      }
      if (assets) {
        const bb = assets.geometry.boundingBox;
        const realH = bb ? bb.max.y - bb.min.y : textH;
        const mesh = new THREE.Mesh(assets.geometry, assets.material);
        mesh.position.set(0, baseY + realH / 2 + h * 0.1, 0);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        content.add(mesh);
      } else {
        box(content, textW, textH * 0.6, 0.06, 0, baseY + h * 0.36, 0, main);
      }
      break;
    }
    case 'clock': {
      const r = Math.min(w * 0.46, h * 0.28);
      const cy = h - r - 0.12;
      cyl(content, r * 0.5, r * 0.62, 0.05, 0, 0.025, 0, dark, 20);
      cyl(content, 0.03, 0.036, cy, 0, cy / 2, 0, dark, 10);
      add(content, new THREE.CylinderGeometry(r, r, d * 0.42, 36), main, 0, cy, 0, Math.PI / 2);
      add(content, new THREE.CylinderGeometry(r * 0.86, r * 0.86, 0.02, 36), cream, 0, cy, d * 0.22 + 0.006, Math.PI / 2);
      const faceZ = d * 0.22 + 0.022;
      for (let i = 0; i < 12; i += 1) {
        const a = (i / 12) * TAU;
        const big = i % 3 === 0;
        box(content, big ? 0.035 : 0.02, big ? r * 0.16 : r * 0.09, 0.012, Math.sin(a) * r * 0.72, cy + Math.cos(a) * r * 0.72, faceZ, dark);
      }
      const hand = (angle: number, len: number, wid: number) => {
        const m = new THREE.Mesh(helpers.geo(new THREE.BoxGeometry(wid, len, 0.012)), dark);
        m.position.set(Math.sin(angle) * len * 0.42, cy + Math.cos(angle) * len * 0.42, faceZ + 0.01);
        m.rotation.z = -angle;
        m.castShadow = true;
        content.add(m);
      };
      hand(-Math.PI * 0.33, r * 0.44, 0.045);
      hand(Math.PI * 0.42, r * 0.62, 0.03);
      add(content, new THREE.SphereGeometry(0.045, 12, 8), acc, 0, cy, faceZ + 0.02);
      break;
    }
    case 'mirror': {
      const frameR = hw;
      const frameBoxH = h - frameR;
      box(content, w, frameBoxH, d * 0.42, 0, 0.1 + frameBoxH / 2, 0, main);
      const arch = new THREE.Mesh(
        helpers.geo(new THREE.CylinderGeometry(frameR, frameR, d * 0.42, 28, 1, false, 0, Math.PI)),
        main
      );
      arch.position.set(0, 0.1 + frameBoxH, 0);
      arch.rotation.x = Math.PI / 2;
      arch.rotation.z = Math.PI;
      arch.castShadow = true;
      content.add(arch);
      // Glace : panneau + demi-disque
      box(content, w * 0.82, frameBoxH * 0.92, 0.012, 0, 0.1 + frameBoxH * 0.52, d * 0.21 + 0.004, getMat(item.accent, { rough: 0.12, metal: 0.85 }));
      const glassArc = new THREE.Mesh(
        helpers.geo(new THREE.CylinderGeometry(frameR * 0.82, frameR * 0.82, 0.012, 26, 1, false, 0, Math.PI)),
        getMat(item.accent, { rough: 0.12, metal: 0.85 })
      );
      glassArc.position.set(0, 0.1 + frameBoxH, d * 0.21 + 0.004);
      glassArc.rotation.x = Math.PI / 2;
      glassArc.rotation.z = Math.PI;
      content.add(glassArc);
      for (const sx of [-1, 1]) {
        box(content, 0.06, 0.1, d * 0.6, sx * w * 0.3, 0.05, 0, dark);
      }
      break;
    }
    case 'wallSticker': {
      box(content, w, h * 0.92, 0.025, 0, h * 0.5, 0, main);
      for (const sx of [-1, 1]) {
        box(content, 0.06, 0.08, d, sx * w * 0.38, 0.04, 0, dark);
      }
      add(content, new THREE.CylinderGeometry(h * 0.14, h * 0.14, 0.014, 32), acc, -w * 0.26, h * 0.66, 0.02, Math.PI / 2);
      add(content, new THREE.TorusGeometry(h * 0.14, 0.025, 8, 32), acc, -w * 0.26, h * 0.66, 0.024);
      add(content, new THREE.CylinderGeometry(h * 0.08, h * 0.08, 0.014, 28), dark, w * 0.26, h * 0.56, 0.02, Math.PI / 2);
      for (let i = 0; i < 3; i += 1) {
        box(content, w * (0.44 - i * 0.1), h * 0.035, 0.012, w * 0.2 - i * w * 0.02, h * (0.76 - i * 0.08), 0.02, i === 0 ? dark : acc);
      }
      box(content, w * 0.34, h * 0.03, 0.012, -w * 0.24, h * 0.36, 0.02, dark);
      add(content, new THREE.TorusGeometry(h * 0.06, 0.018, 8, 24), glow, w * 0.28, h * 0.3, 0.022);
      break;
    }
    case 'easel': {
      const topY = h * 0.94;
      for (const sx of [-1, 1]) {
        rod(content, new THREE.Vector3(sx * hw * 0.72, 0, hd * 0.7), new THREE.Vector3(sx * w * 0.08, topY, -hd * 0.1), 0.026, main, 8);
      }
      rod(content, new THREE.Vector3(0, 0, -hd * 0.85), new THREE.Vector3(0, topY, -hd * 0.1), 0.026, main, 8);
      box(content, w * 0.47, 0.045, 0.05, 0, topY - 0.05, -hd * 0.08, main);
      add(content, new THREE.BoxGeometry(w * 0.74, h * 0.5, 0.035), cream, 0, h * 0.56, hd * 0.14, -0.1);
      box(content, w * 0.82, 0.05, d * 0.28, 0, h * 0.3, hd * 0.38, acc);
      box(content, w * 0.6, h * 0.3, 0.012, 0, h * 0.58, hd * 0.17, acc, 0);
      box(content, w * 0.4, h * 0.04, 0.012, 0, h * 0.68, hd * 0.17, main);
      break;
    }
    case 'urn': {
      const pedH = h * 0.34;
      box(content, w * 0.5, pedH, d * 0.5, 0, pedH / 2, 0, dark);
      box(content, w * 0.6, 0.035, d * 0.6, 0, pedH + 0.017, 0, acc);
      add(content, new THREE.SphereGeometry(w * 0.34, 18, 14), main, 0, pedH + h * 0.34, 0).scale.set(1, 1.1, 1);
      cyl(content, w * 0.18, w * 0.24, h * 0.1, 0, pedH + h * 0.48, 0, main, 18);
      cyl(content, w * 0.24, w * 0.2, h * 0.03, 0, pedH + h * 0.54, 0, acc, 18);
      add(content, new THREE.SphereGeometry(w * 0.07, 10, 8), acc, 0, pedH + h * 0.57, 0);
      for (const sx of [-1, 1]) {
        add(content, new THREE.TorusGeometry(w * 0.09, 0.016, 8, 14, Math.PI), acc, sx * w * 0.34, pedH + h * 0.38, 0, 0, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      }
      cyl(content, w * 0.16, w * 0.12, h * 0.05, 0, pedH + h * 0.2, 0, main, 14);
      break;
    }
    default:
      break;
  }

}

/** Construit une silhouette de rôle (fille, serveur, fauteuil roulant…). */
export function buildRoleFigure(ctx: CatalogCtx, variant: FigureVariant): void {
  const { item, content, add, box, cyl, rod, main, acc, dark, metal, skin, cream } = ctx;
  const h = item.height;
  const w = item.width;
  const d = item.depth;

  /** Personne canonique (1,72 m) ajoutée dans un groupe positionné et mis à l'échelle. */
  const addPerson = (
    x: number,
    z: number,
    scale: number,
    opts: {
      legs: THREE.Material;
      torso: THREE.Material;
      hair: 'short' | 'cap' | 'bun' | 'scarf' | 'grey' | 'none';
      dress?: boolean;
      apron?: THREE.Material;
      vest?: THREE.Material;
      role?: 'waiter' | 'bartender' | 'host' | 'photographer' | 'security';
      lean?: number;
      cane?: boolean;
    }
  ) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);
    content.add(g);
    const bottom = 0.02;
    if (opts.dress) {
      cyl(g, 0.14, 0.26, 0.92, 0, bottom + 0.46, 0, opts.torso, 16);
    } else {
      for (const sx of [-1, 1]) {
        cyl(g, 0.055, 0.065, 0.8, sx * 0.085, bottom + 0.4, 0, opts.legs, 10);
        box(g, 0.1, 0.05, 0.18, sx * 0.085, bottom + 0.025, 0.02, dark);
      }
    }
    const torsoBottom = opts.dress ? bottom + 0.86 : bottom + 0.8;
    cyl(g, 0.165, 0.2, 0.5, 0, torsoBottom + 0.25, 0, opts.torso, 16);
    if (opts.apron) {
      box(g, 0.26, 0.42, 0.02, 0, torsoBottom + 0.18, 0.17, opts.apron);
    }
    if (opts.vest) {
      box(g, 0.34, 0.38, 0.03, 0, torsoBottom + 0.3, 0.165, opts.vest);
      box(g, 0.36, 0.06, 0.03, 0, torsoBottom + 0.3, 0.18, cream);
    }
    const shoulderY = torsoBottom + 0.46;
    // Bras
    const armTo: Array<[number, number, number]> = [];
    if (opts.role === 'waiter') armTo.push([0.3, shoulderY + 0.02, 0.26]);
    if (opts.role === 'bartender') armTo.push([0.26, shoulderY - 0.1, 0.3]);
    if (opts.role === 'host') armTo.push([0.24, shoulderY - 0.24, 0.26]);
    if (opts.role === 'photographer') armTo.push([0.14, shoulderY + 0.08, 0.3]);
    if (opts.role === 'security') armTo.push([0.16, shoulderY - 0.42, 0.08]);
    for (const sx of [-1, 1]) {
      const target = armTo.find((a) => Math.sign(a[0]) === sx) || [sx * 0.25, shoulderY - 0.44, 0.06];
      rod(g, new THREE.Vector3(sx * 0.2, shoulderY, 0), new THREE.Vector3(target[0], target[1], target[2]), 0.05, opts.torso, 8);
      add(g, new THREE.SphereGeometry(0.045, 10, 8), skin, target[0], target[1], target[2]);
      if (armTo.length > 0 && Math.sign(target[0]) === sx) {
        add(g, new THREE.SphereGeometry(0.045, 10, 8), skin, sx * 0.26, shoulderY - 0.46, 0.06);
        rod(g, new THREE.Vector3(sx * 0.2, shoulderY, 0), new THREE.Vector3(sx * 0.26, shoulderY - 0.44, 0.06), 0.045, opts.torso, 8);
      }
    }
    cyl(g, 0.05, 0.056, 0.08, 0, shoulderY + 0.11, 0, skin, 10);
    const lean = opts.lean ?? 0;
    add(g, new THREE.SphereGeometry(0.105, 14, 12), skin, 0, shoulderY + 0.23, lean);
    // Cheveux / couvre-chef
    if (opts.hair === 'short' || opts.hair === 'grey') {
      const mat = opts.hair === 'grey' ? cream : dark;
      add(g, new THREE.SphereGeometry(0.108, 14, 10), mat, 0, shoulderY + 0.265, lean - 0.012).scale.set(1, 0.72, 1);
    } else if (opts.hair === 'cap') {
      add(g, new THREE.SphereGeometry(0.11, 14, 10), dark, 0, shoulderY + 0.29, lean).scale.set(1, 0.55, 1);
      box(g, 0.17, 0.02, 0.13, 0, shoulderY + 0.265, lean + 0.13, dark);
    } else if (opts.hair === 'bun') {
      add(g, new THREE.SphereGeometry(0.11, 14, 10), dark, 0, shoulderY + 0.26, lean - 0.01).scale.set(1, 0.72, 1);
      add(g, new THREE.SphereGeometry(0.05, 10, 8), dark, 0, shoulderY + 0.34, lean - 0.06);
      add(g, new THREE.SphereGeometry(0.06, 10, 8), acc, 0.1, shoulderY + 0.28, lean);
    } else if (opts.hair === 'scarf') {
      cyl(g, 0.112, 0.126, 0.11, 0, shoulderY + 0.31, lean, acc, 16);
      add(g, new THREE.SphereGeometry(0.095, 12, 10), acc, 0, shoulderY + 0.37, lean).scale.set(1, 0.7, 1);
    }
    // Accessoires de rôle
    if (opts.role === 'waiter') {
      cyl(g, 0.24, 0.24, 0.02, 0.32, shoulderY + 0.06, 0.26, cream, 20);
      for (let i = 0; i < 3; i += 1) {
        cyl(g, 0.025, 0.02, 0.09, 0.24 + i * 0.09, shoulderY + 0.115, 0.26 - (i % 2) * 0.06, dark, 8);
      }
    }
    if (opts.role === 'bartender') {
      cyl(g, 0.035, 0.05, 0.16, 0.28, shoulderY - 0.06, 0.32, acc, 12);
      cyl(g, 0.045, 0.035, 0.03, 0.28, shoulderY + 0.04, 0.32, acc, 12);
    }
    if (opts.role === 'host') {
      box(g, 0.2, 0.28, 0.02, 0.26, shoulderY - 0.28, 0.28, cream);
      box(g, 0.2, 0.04, 0.022, 0.26, shoulderY - 0.17, 0.292, acc);
    }
    if (opts.role === 'photographer') {
      box(g, 0.16, 0.12, 0.1, 0, shoulderY + 0.24, 0.2, dark);
      cyl(g, 0.04, 0.045, 0.06, 0, shoulderY + 0.24, 0.27, metal, 12, Math.PI / 2);
      add(g, new THREE.SphereGeometry(0.035, 10, 8), acc, 0.02, shoulderY + 0.27, 0.27);
    }
    if (opts.role === 'security') {
      add(g, new THREE.SphereGeometry(0.012, 6, 6), acc, 0.085, shoulderY + 0.29, lean + 0.05);
      box(g, 0.014, 0.09, 0.016, 0.105, shoulderY + 0.2, lean + 0.03, dark);
    }
    if (opts.cane) {
      rod(g, new THREE.Vector3(0.3, shoulderY - 0.18, 0.12), new THREE.Vector3(0.32, 0.02, 0.16), 0.018, dark, 6);
    }
  };

  const pants = dark;
  const shoes = dark;

  switch (variant) {
    case 'girl': {
      const s = h / 1.12;
      addPerson(0, 0, s * 0.66, { legs: skin, torso: main, hair: 'bun', dress: true });
      break;
    }
    case 'boy': {
      const s = h / 1.16;
      addPerson(0, 0, s * 0.68, { legs: cream, torso: main, hair: 'cap' });
      break;
    }
    case 'senior': {
      const s = h / 1.62;
      addPerson(0, 0, s, { legs: pants, torso: main, hair: 'grey', lean: 0.09, cane: true });
      break;
    }
    case 'waiter': {
      const s = h / 1.76;
      addPerson(0, 0, s, { legs: pants, torso: cream, hair: 'short', apron: acc, role: 'waiter' });
      break;
    }
    case 'bartender': {
      const s = h / 1.78;
      addPerson(0, 0, s, { legs: pants, torso: cream, hair: 'short', apron: acc, vest: dark, role: 'bartender' });
      break;
    }
    case 'security': {
      const s = h / 1.82;
      addPerson(0, 0, s, { legs: pants, torso: dark, hair: 'cap', vest: acc, role: 'security' });
      break;
    }
    case 'host': {
      const s = h / 1.7;
      addPerson(0, 0, s, { legs: pants, torso: dark, hair: 'bun', dress: true, role: 'host' });
      break;
    }
    case 'photographer': {
      const s = h / 1.74;
      addPerson(0, 0, s, { legs: pants, torso: dark, hair: 'short', role: 'photographer' });
      break;
    }
    case 'stroller': {
      const wheelR = 0.11;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const r = sz > 0 ? wheelR * 0.8 : wheelR;
          add(content, new THREE.CylinderGeometry(r, r, 0.04, 16), dark, sx * w * 0.34, r, sz * d * 0.34, 0, 0, Math.PI / 2);
        }
        rod(content, new THREE.Vector3(sx * w * 0.34, 0.08, d * 0.3), new THREE.Vector3(sx * w * 0.32, h * 0.62, d * 0.06), 0.016, metal, 8);
        rod(content, new THREE.Vector3(sx * w * 0.34, 0.1, -d * 0.34), new THREE.Vector3(sx * w * 0.32, h * 0.95, -d * 0.24), 0.016, metal, 8);
      }
      box(content, w * 0.62, h * 0.22, d * 0.5, 0, h * 0.6, 0, main);
      box(content, w * 0.56, h * 0.1, d * 0.3, 0, h * 0.72, -d * 0.1, acc);
      add(content, new THREE.CylinderGeometry(w * 0.3, w * 0.3, d * 0.42, 16, 1, true, 0, Math.PI), acc, 0, h * 0.86, -d * 0.14, 0, 0, Math.PI / 2).scale.set(1, 1, 0.9);
      rod(content, new THREE.Vector3(-w * 0.34, h * 0.95, -d * 0.24), new THREE.Vector3(w * 0.34, h * 0.95, -d * 0.24), 0.02, dark, 8);
      box(content, w * 0.5, h * 0.16, 0.03, 0, h * 0.5, d * 0.27, cream);
      break;
    }
    case 'wheelchair': {
      const wheelR = Math.min(h * 0.34, d * 0.32);
      for (const sx of [-1, 1]) {
        add(content, new THREE.CylinderGeometry(wheelR, wheelR, 0.035, 26), dark, sx * w * 0.42, wheelR, -d * 0.08, 0, 0, Math.PI / 2);
        add(content, new THREE.TorusGeometry(wheelR * 0.96, 0.018, 8, 28), acc, sx * w * 0.46, wheelR, -d * 0.08, 0, Math.PI / 2, 0);
        add(content, new THREE.CylinderGeometry(wheelR * 0.32, wheelR * 0.32, 0.02, 16), metal, sx * w * 0.45, wheelR, -d * 0.08, 0, 0, Math.PI / 2);
        const fw = wheelR * 0.38;
        add(content, new THREE.CylinderGeometry(fw, fw, 0.03, 14), dark, sx * w * 0.3, fw, d * 0.34, 0, 0, Math.PI / 2);
        rod(content, new THREE.Vector3(sx * w * 0.3, h * 0.62, -d * 0.4), new THREE.Vector3(sx * w * 0.3, h * 0.9, -d * 0.44), 0.018, metal, 8);
        rod(content, new THREE.Vector3(sx * w * 0.3, fw, d * 0.34), new THREE.Vector3(sx * w * 0.3, h * 0.62, d * 0.34), 0.02, metal, 8);
        box(content, 0.06, 0.04, d * 0.8, sx * w * 0.34, wheelR, -d * 0.06, dark);
      }
      box(content, w * 0.6, h * 0.08, d * 0.34, 0, h * 0.62, 0.02, main);
      box(content, w * 0.56, h * 0.42, 0.04, 0, h * 0.84, -d * 0.42, main);
      // Personne assise : jambes, torse, bras, tête
      const s = h / 1.08;
      const g = new THREE.Group();
      g.position.set(0, 0, 0);
      g.scale.setScalar(s * 0.82);
      content.add(g);
      box(g, 0.36, 0.16, 0.44, 0, 0.74, 0.12, acc);
      for (const sx of [-1, 1]) {
        rod(g, new THREE.Vector3(sx * 0.1, 0.76, 0.3), new THREE.Vector3(sx * 0.1, 0.36, 0.44), 0.06, pants, 8);
        box(g, 0.11, 0.07, 0.2, sx * 0.1, 0.3, 0.48, shoes);
        rod(g, new THREE.Vector3(sx * 0.19, 1.1, -0.04), new THREE.Vector3(sx * 0.25, 0.86, 0.2), 0.045, main, 8);
        add(g, new THREE.SphereGeometry(0.045, 10, 8), skin, sx * 0.25, 0.85, 0.22);
      }
      cyl(g, 0.17, 0.2, 0.52, 0, 1.1, -0.02, main, 16);
      cyl(g, 0.05, 0.056, 0.08, 0, 1.4, 0, skin, 10);
      add(g, new THREE.SphereGeometry(0.105, 14, 12), skin, 0, 1.52, 0);
      add(g, new THREE.SphereGeometry(0.108, 14, 10), dark, 0, 1.55, -0.012).scale.set(1, 0.72, 1);
      break;
    }
    case 'couple': {
      const s = h / 1.78;
      addPerson(-w * 0.24, 0, s, { legs: pants, torso: dark, hair: 'short' });
      addPerson(w * 0.24, 0, s, { legs: skin, torso: main, hair: 'scarf', dress: true });
      break;
    }
    case 'group': {
      const s = h / 1.78;
      addPerson(-w * 0.34, 0.04, s, { legs: pants, torso: dark, hair: 'short' });
      addPerson(0, -0.04, s, { legs: skin, torso: main, hair: 'scarf', dress: true });
      addPerson(w * 0.33, 0.06, s * 0.66, { legs: cream, torso: acc, hair: 'cap' });
      break;
    }
    default: {
      // Variante inconnue : femme par défaut
      addPerson(0, 0, h / 1.72, { legs: skin, torso: main, hair: 'scarf', dress: true });
      break;
    }
  }
}
