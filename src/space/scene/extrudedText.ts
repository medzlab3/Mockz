import * as THREE from 'three';
import { FontLoader, FontData } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import optimerBold from 'three/examples/fonts/optimer_bold.typeface.json';

// ─────────────────────────────────────────────────────────────
//  Texte 3D réellement extrudé (TextGeometry + police vectorielle
//  embarquée, zéro coût). Chaque lettrage est un volume : le recto
//  et le verso sont deux solides distincts, le verso étant pivoté
//  de 180° pour rester lisible (jamais de texte miroir).
// ─────────────────────────────────────────────────────────────

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

let fontCache: ReturnType<FontLoader['parse']> | null = null;

function getFont(): ReturnType<FontLoader['parse']> {
  if (!fontCache) {
    fontCache = new FontLoader().parse(optimerBold as unknown as FontData);
  }
  return fontCache;
}

function cleanText(text: string | undefined): string {
  const font = getFont();
  const glyphs = font.data.glyphs;
  const raw = (text?.trim() || 'MARQUE').toUpperCase().slice(0, 40);
  let out = '';
  for (const ch of raw) {
    if (ch === ' ' || glyphs[ch]) {
      out += ch;
      continue;
    }
    // Accent absent de la police : repli sur la lettre de base.
    const base = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (glyphs[base]) out += base;
  }
  return out.trim() || 'MARQUE';
}

interface CachedGeometry {
  geometry: THREE.BufferGeometry;
  depth: number;
}

const geometryCache = new Map<string, CachedGeometry | null>();
const materialCache = new Map<string, THREE.Material>();

export interface ExtrudedTextOptions {
  /** Largeur maximale allouée au bloc de lettres (mètres). */
  width: number;
  /** Hauteur maximale allouée au bloc de lettres (mètres). */
  height: number;
  color: string;
  /** Épaisseur du volume des lettres (défaut auto : ~13 % de la hauteur). */
  depth?: number;
  luminous?: boolean;
  roughness?: number;
  metalness?: number;
  emissiveIntensity?: number;
}

export interface ExtrudedTextAssets {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Épaisseur réelle du solide en Z (mètres). */
  depth: number;
}

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function getGeometry(
  clean: string,
  width: number,
  height: number,
  depth?: number
): CachedGeometry | null {
  const w = Math.max(0.04, width);
  const h = Math.max(0.04, height);
  const targetDepth =
    depth ??
    Math.min(0.09, Math.max(0.026, h * 0.13));
  const key = `${clean}|${round3(w)}|${round3(h)}|${round3(targetDepth)}`;
  if (geometryCache.has(key)) return geometryCache.get(key) ?? null;

  const font = getFont();
  let geo: TextGeometry;
  try {
    geo = new TextGeometry(clean, {
      font,
      size: 1,
      depth: 0.14,
      curveSegments: 5,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.006,
      bevelSegments: 2
    });
  } catch {
    geometryCache.set(key, null);
    return null;
  }

  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if (!bb) {
    geo.dispose();
    geometryCache.set(key, null);
    return null;
  }
  const rawW = bb.max.x - bb.min.x;
  const rawH = bb.max.y - bb.min.y;
  if (rawW < 1e-5 || rawH < 1e-5) {
    geo.dispose();
    geometryCache.set(key, null);
    return null;
  }

  // Ajuste le texte dans la largeur et la hauteur demandées, puis règle
  // l'épaisseur du volume indépendamment pour des lettres ni plates ni épaisses.
  const scale = Math.min(w / rawW, h / rawH);
  geo.scale(scale, scale, scale);
  geo.computeBoundingBox();
  const scaledBb = geo.boundingBox;
  const currentD = scaledBb ? Math.max(1e-5, scaledBb.max.z - scaledBb.min.z) : 1;
  geo.scale(1, 1, targetDepth / currentD);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  const finalBb = geo.boundingBox;
  if (finalBb) {
    geo.translate(
      -(finalBb.min.x + finalBb.max.x) / 2,
      -(finalBb.min.y + finalBb.max.y) / 2,
      -(finalBb.min.z + finalBb.max.z) / 2
    );
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const result = { geometry: geo, depth: targetDepth };
  if (geometryCache.size > 140) geometryCache.clear();
  geometryCache.set(key, result);
  return result;
}

function getMaterial(
  color: string,
  luminous: boolean,
  roughness?: number,
  metalness?: number,
  emissiveIntensity?: number
): THREE.Material {
  const safeColor = HEX_RE.test(color) ? color : luminous ? '#ffc300' : '#1a1612';
  const key = `${safeColor}|${luminous ? 'glow' : 'solid'}|${roughness ?? ''}|${
    metalness ?? ''
  }|${emissiveIntensity ?? ''}`;
  const cached = materialCache.get(key);
  if (cached) return cached;
  const col = new THREE.Color(safeColor);
  const mat = luminous
    ? new THREE.MeshStandardMaterial({
        color: col,
        emissive: col.clone(),
        emissiveIntensity: emissiveIntensity ?? 1.55,
        roughness: roughness ?? 0.32,
        metalness: metalness ?? 0.08
      })
    : new THREE.MeshStandardMaterial({
        color: col,
        roughness: roughness ?? 0.46,
        metalness: metalness ?? 0.12
      });
  materialCache.set(key, mat);
  return mat;
}

/**
 * Prépare la géométrie extrudée et le matériau d'un texte 3D.
 * La géométrie est centrée sur l'origine : le recto se place à +Z,
 * le verso (même géométrie, rotation Y = π) se place à −Z.
 */
export function getExtrudedTextAssets(
  text: string | undefined,
  opts: ExtrudedTextOptions
): ExtrudedTextAssets | null {
  const clean = cleanText(text);
  const built = getGeometry(clean, opts.width, opts.height, opts.depth);
  if (!built) return null;
  return {
    geometry: built.geometry,
    material: getMaterial(
      opts.color,
      !!opts.luminous,
      opts.roughness,
      opts.metalness,
      opts.emissiveIntensity
    ),
    depth: built.depth
  };
}
