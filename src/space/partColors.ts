// Couleurs par partie : pot / feuillage, plateau / piètement, toile / armature.
import type { FurnitureItem, FurnitureKind } from './types';

export type PartSlotKey = 'pot' | 'leaves' | 'top' | 'base' | 'fabric' | 'frame';

export const PART_COLORS: Record<PartSlotKey, string> = {
  pot: '#8a6a3a',
  leaves: '#4a8a4f',
  top: '#efd9b0',
  base: '#3b342b',
  fabric: '#f2e9d8',
  frame: '#3b342b'
};

const POT_PLANT_KINDS: FurnitureKind[] = [
  'flowerpot', 'bananaTree', 'bamboo', 'oliveTree', 'ficus', 'cactus', 'grasses',
  'greenWall', 'trailingPlant', 'hangingPlanter', 'hedge', 'bush'
];
const TOP_BASE_KINDS: FurnitureKind[] = ['table', 'highTable', 'lowTable', 'sideTable', 'barCounter', 'counter', 'cornerCounter'];
const FABRIC_KINDS: FurnitureKind[] = ['gazebo', 'marquee'];

export function partColorSlots(kind: FurnitureKind): Array<{ key: PartSlotKey; label: string }> {
  if (POT_PLANT_KINDS.includes(kind)) {
    return [
      { key: 'pot', label: 'Pot' },
      { key: 'leaves', label: 'Feuillage' }
    ];
  }
  if (TOP_BASE_KINDS.includes(kind)) {
    return [
      { key: 'top', label: 'Plateau' },
      { key: 'base', label: 'Piètement' }
    ];
  }
  if (FABRIC_KINDS.includes(kind)) {
    return [
      { key: 'fabric', label: 'Toile' },
      { key: 'frame', label: 'Armature' }
    ];
  }
  return [];
}

const HEX = /^#[0-9a-fA-F]{6}$/;
export function sanitizePartColors(
  raw: unknown
): Partial<Record<PartSlotKey, string>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Partial<Record<PartSlotKey, string>> = {};
  for (const key of Object.keys(PART_COLORS) as PartSlotKey[]) {
    const v = (raw as Record<string, unknown>)[key];
    if (typeof v === 'string' && HEX.test(v)) out[key] = v.toLowerCase();
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/** Couleur principale effective selon la partie (feuillage, plateau, toile). */
export function primaryColorFor(item: Pick<FurnitureItem, 'kind' | 'color' | 'partColors'>): string {
  const pc = item.partColors;
  if (!pc) return item.color;
  if (TOP_BASE_KINDS.includes(item.kind)) return pc.top ?? item.color;
  if (FABRIC_KINDS.includes(item.kind)) return pc.fabric ?? item.color;
  if (POT_PLANT_KINDS.includes(item.kind) && item.kind !== 'flowerpot') return pc.leaves ?? item.color;
  return item.color;
}

/** Couleur d'accent effective (pot, piètement, armature). */
export function accentColorFor(item: Pick<FurnitureItem, 'kind' | 'accent' | 'partColors'>): string {
  const pc = item.partColors;
  if (!pc) return item.accent;
  if (TOP_BASE_KINDS.includes(item.kind)) return pc.base ?? item.accent;
  if (FABRIC_KINDS.includes(item.kind)) return pc.frame ?? item.accent;
  if (POT_PLANT_KINDS.includes(item.kind)) return pc.pot ?? item.accent;
  return item.accent;
}
