import type { FurnitureItem, FurnitureKind } from './types';
import { FURNITURE_SPECS } from './furniture';

/** Libellés courts des éléments, partagés par le plan 2D, l'export et les légendes. */
export const FURNITURE_SHORT_LABELS: Partial<Record<FurnitureKind, string>> = {
  table: 'Table',
  shelf: 'Étagère',
  counter: 'Comptoir',
  vitrine: 'Vitrine',
  cube: 'Cube',
  pillar: 'Pilier',
  paillote: 'Paillote',
  figure: 'Figurant',
  flowerpot: 'Pot',
  lamp: 'Lumière',
  garland: 'Guirlande',
  kakemono: 'Kakémono',
  banner: 'Logo',
  carpet: 'Tapis',
  stanchion: 'Barrière',
  buffet: 'Buffet',
  barrier: 'Barrière',
  sign: 'Lettrage',
  arche: 'Arche',
  star: 'Logo',
  bench: 'Banc',
  stage: 'Estrade',
  screen: 'Écran',
  speaker: 'Enceinte',
  plant: 'Plante',
  bouquet: 'Bouquet',
  tree: 'Arbre',
  palm: 'Palmier',
  parasol: 'Parasol',
  road: 'Route',
  pavement: 'Pavés',
  grass: 'Gazon'
};

export function furnitureShortLabel(item: Pick<FurnitureItem, 'kind' | 'tableShape'>): string {
  if (item.kind === 'table' && item.tableShape === 'round') return 'Table ronde';
  if (item.kind === 'table' && item.tableShape === 'oval') return 'Table ovale';
  return FURNITURE_SHORT_LABELS[item.kind] ?? FURNITURE_SPECS[item.kind].label;
}
