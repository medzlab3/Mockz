import type { CSSProperties } from 'react';
import { WallId } from '../types';

export const WALL_LABELS: Record<WallId, string> = {
  n: 'Fond',
  s: 'Façade',
  w: 'Gauche',
  e: 'Droite',
  circle: 'Mur circulaire'
};

export const WALL_ORDER_RECT: WallId[] = ['n', 's', 'w', 'e'];

/** Damier de transparence pour les vignettes de visuels. */
export const CHECKER_STYLE: CSSProperties = {
  backgroundColor: '#17120a',
  backgroundImage:
    'linear-gradient(45deg, rgba(255,255,255,0.07) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.07) 75%), linear-gradient(45deg, rgba(255,255,255,0.07) 25%, transparent 25%, transparent 75%, rgba(255,255,255,0.07) 75%)',
  backgroundSize: '12px 12px',
  backgroundPosition: '0 0, 6px 6px'
};
