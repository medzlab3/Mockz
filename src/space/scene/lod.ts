// ─────────────────────────────────────────────────────────────
//  LOD des foules : un figurant complet de près, une silhouette
//  simplifiée à distance, masqué au-delà. Réduit fortement le coût
//  d'une foule de 50 à 100 figurants.
// ─────────────────────────────────────────────────────────────

import * as THREE from 'three';

export const FIGURE_LOD_FULL_DISTANCE = 0;
export const FIGURE_LOD_LITE_DISTANCE = 9;
export const FIGURE_LOD_HIDDEN_DISTANCE = 42;

export type FigureLodLevel = 'full' | 'lite' | 'hidden';

export function figureLodLevelFor(distance: number): FigureLodLevel {
  if (distance < FIGURE_LOD_LITE_DISTANCE) return 'full';
  if (distance < FIGURE_LOD_HIDDEN_DISTANCE) return 'lite';
  return 'hidden';
}

/**
 * Enveloppe un figurant complet et sa silhouette simplifiée dans un THREE.LOD.
 * Le moteur bascule automatiquement selon la distance caméra.
 */
export function makeFigureLod(full: THREE.Object3D, lite: THREE.Object3D): THREE.LOD {
  const lod = new THREE.LOD();
  const hidden = new THREE.Group();
  lod.addLevel(full, FIGURE_LOD_FULL_DISTANCE);
  lod.addLevel(lite, FIGURE_LOD_LITE_DISTANCE);
  lod.addLevel(hidden, FIGURE_LOD_HIDDEN_DISTANCE);
  lod.userData.entity = full.userData.entity;
  return lod;
}

/** Silhouette simplifiée d'un figurant : tronc, jambes, tête (4 maillages). */
export function buildLiteFigure(opts: {
  mat: (color: string, rough?: number) => THREE.Material;
  width: number;
  height: number;
  color: string;
  accent: string;
}): THREE.Group {
  const { mat, width, height, color, accent } = opts;
  const g = new THREE.Group();
  const w = Math.max(0.25, width);
  const h = Math.max(0.8, height);
  const mainMat = mat(color, 0.78);
  const legMat = mat(accent, 0.8);
  const skinMat = mat('#5d3a24', 0.8);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.3, w * 0.36, h * 0.36, 8), mainMat);
  torso.position.y = h * 0.58;
  torso.castShadow = true;
  g.add(torso);

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.22, w * 0.26, h * 0.42, 6), legMat);
  legs.position.y = h * 0.21;
  legs.castShadow = true;
  g.add(legs);

  const head = new THREE.Mesh(new THREE.SphereGeometry(w * 0.19, 8, 6), skinMat);
  head.position.y = h * 0.89;
  head.castShadow = true;
  g.add(head);

  const base = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, h * 0.02, w * 0.44), legMat);
  base.position.y = h * 0.01;
  g.add(base);

  return g;
}
