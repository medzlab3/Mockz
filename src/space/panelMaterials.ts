import { Panel } from './types';

// ─────────────────────────────────────────────────────────────
//  Métadonnées des matériaux de panneaux (partagées UI / 3D)
// ─────────────────────────────────────────────────────────────

export interface PanelMaterialSpec {
  label: string;
  baseColor: string;
  roughness: number;
  metalness: number;
}

export const PANEL_MATERIALS: Record<Panel['material'], PanelMaterialSpec> = {
  pvc: { label: 'PVC', baseColor: '#f2eee6', roughness: 0.82, metalness: 0.02 },
  forex: { label: 'Forex', baseColor: '#d9d6ce', roughness: 0.7, metalness: 0.03 },
  wood: { label: 'Bois', baseColor: '#a87a4b', roughness: 0.68, metalness: 0.02 },
  acrylic: { label: 'Acrylique', baseColor: '#e9eef1', roughness: 0.16, metalness: 0.06 },
  backlit: { label: 'Rétroéclairé', baseColor: '#3a3226', roughness: 0.6, metalness: 0.02 }
};

export const PANEL_MATERIAL_ORDER: Array<Panel['material']> = [
  'pvc',
  'forex',
  'wood',
  'acrylic',
  'backlit'
];

export const PANEL_TRIMS: Record<Panel['trim'], { label: string; color: string; metalness: number; roughness: number }> = {
  none: { label: 'Aucun', color: '#000000', metalness: 0, roughness: 1 },
  alu: { label: 'Alu', color: '#b9b6ae', metalness: 0.8, roughness: 0.3 },
  wood: { label: 'Bois', color: '#7a5a36', metalness: 0.05, roughness: 0.6 }
};

export const PANEL_TRIM_ORDER: Array<Panel['trim']> = ['none', 'alu', 'wood'];

export const DOOR_DESIGNS: Array<{ id: 'frame' | 'portal' | 'arch' | 'tower' | 'svg'; label: string }> = [
  { id: 'frame', label: 'Cadre' },
  { id: 'portal', label: 'Portique' },
  { id: 'arch', label: 'Arche' },
  { id: 'tower', label: 'Tours' },
  { id: 'svg', label: 'SVG' }
];

export const DOOR_COLORS = [
  '#ffc300',
  '#c8102e',
  '#1a1612',
  '#f4f1ea',
  '#1d4ed8',
  '#15803d'
];
